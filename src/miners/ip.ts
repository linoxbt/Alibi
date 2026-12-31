import { isIP } from "node:net";
import { type Check, rng } from "../alibi.js"; import { lists } from "./threat.js"; import { attacks, describeAttacks } from "./ipinfo.js";

/** Spamhaus DROP: networks run by or hijacked for criminals. They are ranges, so an address is matched by range, not by string.
 *  Spamhaus asks for at most one download a day; a failed download keeps the last good copy. */
type Block = { lo: bigint; hi: bigint; cidr: string; sbl: string };
export const drop: { v4: Block[]; v6: Block[]; fetched: string | null } = { v4: [], v6: [], fetched: null };
export function toBig(ip: string): bigint | null {
  if (isIP(ip) === 4) return ip.split(".").reduce((a, o) => (a << 8n) + BigInt(Number(o)), 0n);
  if (isIP(ip) !== 6) return null;
  let s = ip.toLowerCase().split("%")[0];
  // An IPv4 tail ("::ffff:1.2.3.4") becomes two hex groups.
  if (s.includes(".")) { const i = s.lastIndexOf(":"), n = toBig(s.slice(i + 1)); if (n === null) return null; s = `${s.slice(0, i + 1)}${(n >> 16n).toString(16)}:${(n & 0xffffn).toString(16)}`; }
  const two = s.includes("::"), [h, t = ""] = s.split("::"), hp = h ? h.split(":") : [], tp = two && t ? t.split(":") : [];
  const parts = two ? [...hp, ...Array(8 - hp.length - tp.length).fill("0"), ...tp] : hp;
  return parts.length === 8 ? parts.reduce((a, p) => (a << 16n) + BigInt(parseInt(p || "0", 16)), 0n) : null;
}
export function fromBig(n: bigint, v6: boolean): string {
  if (!v6) return [24n, 16n, 8n, 0n].map(s => String((n >> s) & 255n)).join(".");
  return Array.from({ length: 8 }, (_, i) => ((n >> BigInt(112 - 16 * i)) & 0xffffn).toString(16)).join(":");
}
export function parseDrop(text: string): Block[] {
  const out: Block[] = [];
  for (const l of text.split("\n")) { if (!l.trim().startsWith("{")) continue; let j: { cidr?: string; sblid?: string };
    try { j = JSON.parse(l); } catch { continue; } if (!j.cidr) continue;
    const [base, bits] = j.cidr.split("/"), b = toBig(base), v6 = isIP(base) === 6, width = v6 ? 128 : 32; if (b === null) continue;
    const size = 1n << BigInt(width - Number(bits)); const lo = b & ~(size - 1n); out.push({ lo, hi: lo + size - 1n, cidr: j.cidr, sbl: j.sblid ?? "" }); }
  return out.sort((a, b) => (a.lo < b.lo ? -1 : 1));
}
export function inDrop(ip: string): Block | null {
  const n = toBig(ip); if (n === null) return null; const L = isIP(ip) === 6 ? drop.v6 : drop.v4;
  let lo = 0, hi = L.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (L[m].hi < n) lo = m + 1; else if (L[m].lo > n) hi = m - 1; else return L[m]; }
  return null;
}
export async function refreshDrop(fetcher: typeof fetch = fetch): Promise<string[]> {
  const bad: string[] = [];
  for (const [k, u, min] of [["v4", "https://www.spamhaus.org/drop/drop_v4.json", 500], ["v6", "https://www.spamhaus.org/drop/drop_v6.json", 20]] as const) {
    try { const r = await fetcher(u, { signal: AbortSignal.timeout(60_000), headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi https://github.com/linoxbt/Alibi" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`); const b = parseDrop(await r.text()); if (b.length < min) throw new Error(`only ${b.length} blocks`); drop[k] = b; }
    catch (e) { bad.push(`DROP ${k}: ${(e as Error).message}`); } }
  if (!bad.length || drop.v4.length) drop.fetched = drop.fetched && bad.length ? drop.fetched : new Date().toISOString();
  return bad;
}

export type IpListing = { source: string; detail: string; weight: "strong" | "weak" };
/** One lookup reads all three lists for an address. IPsum counts how many public blocklists hold the address; DROP is matched by range;
 *  Tor exits are listed but are not abuse by themselves. Controls: an address from IPsum, one inside a DROP block, and a Tor exit
 *  (for IPv6, three addresses inside DROP's IPv6 blocks). The dud is a public resolver's address. */
export function ipCheck(): Check<string, IpListing> {
  return { source: "IPsum (stamparm), Spamhaus DROP, blocklist.de, Tor Project exit list", asOf: async () => [lists.fetched.ipsum, drop.fetched, attacks.fetched, lists.fetched.tor].filter(Boolean).sort()[0] ?? null,
    async lookup(ip) {
      if (!lists.ipsum.size || !drop.v4.length || !lists.tor.size || !attacks.byIp.size) throw new Error(`a list is not loaded (${[!lists.ipsum.size && "IPsum", !drop.v4.length && "DROP", !lists.tor.size && "Tor", !attacks.byIp.size && "blocklist.de"].filter(Boolean).join(", ")})`);
      const out: IpListing[] = [], n = lists.ipsum.get(ip) ?? 0, d = inDrop(ip);
      if (d) out.push({ source: "Spamhaus DROP", detail: `inside ${d.cidr} (${d.sbl}), a network Spamhaus lists as run by or hijacked for criminals`, weight: "strong" });
      if (n) out.push({ source: "IPsum", detail: `on ${n} public blocklist${n === 1 ? "" : "s"}`, weight: n >= 3 ? "strong" : "weak" });
      const seen = attacks.byIp.get(ip);
      if (seen) out.push({ source: "blocklist.de", detail: `reported in the last 48 hours for ${describeAttacks(seen).join(", ")}`, weight: "strong" });
      if (lists.tor.has(ip)) out.push({ source: "Tor exit list", detail: "a Tor exit node, so traffic from it may come from anyone", weight: "weak" });
      return out; },
    async plant(ip, n, seed) { const r = rng(seed), v6 = isIP(ip) === 6, inside = (b: Block) => fromBig(b.lo + BigInt(Math.floor(r() * Number((b.hi - b.lo) > 1000000n ? 1000000n : b.hi - b.lo + 1n))), v6);
      const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
      if (v6) return Array.from({ length: n }, () => drop.v6.length ? inside(pick(drop.v6)) : null).filter((x): x is string => !!x && x !== ip);
      const ipsum = [...lists.ipsum].filter(([a, c]) => c >= 3 && a !== ip).slice(0, 5000).map(([a]) => a), tor = [...lists.tor].filter(a => isIP(a) === 4 && a !== ip);
      return [ipsum.length ? pick(ipsum) : null, drop.v4.length ? inside(pick(drop.v4)) : null, tor.length ? pick(tor) : null].slice(0, n).filter((x): x is string => !!x); },
    async dud(ip, seed) { const r = rng(seed ^ 0x1d), xs = isIP(ip) === 6 ? ["2001:4860:4860::8888", "2606:4700:4700::1111", "2620:fe::fe"] : ["8.8.8.8", "1.1.1.1", "9.9.9.9", "208.67.222.222"];
      const ok = xs.filter(x => x !== ip); return ok[Math.floor(r() * ok.length)]; } };
}
