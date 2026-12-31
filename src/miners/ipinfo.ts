import { isIP } from "node:net"; import { gunzipSync } from "node:zlib";
import { toBig, fromBig } from "./ip.js";

/** Who runs an address: iptoasn.com's table of routed ranges, each with its AS number, country and network name.
 *  Public domain (PDDL 1.0), updated hourly upstream; read at boot and every 6 hours. A failed download keeps the last good copy.
 *  This is context for the reader. It never decides the verdict. */
type Owner = { asn: number; country: string | null; name: string; range: string };
const v4 = { lo: new Uint32Array(0), hi: new Uint32Array(0), asn: new Uint32Array(0), meta: new Uint32Array(0) };
let v6: { lo: bigint; hi: bigint; asn: number; meta: number }[] = [];
let names: string[] = [], countries: string[] = [];
export const owners = { fetched: null as string | null, v4count: 0, v6count: 0 };
const SRC = { v4: "https://iptoasn.com/data/ip2asn-v4.tsv.gz", v6: "https://iptoasn.com/data/ip2asn-v6.tsv.gz" };

/** Parses one iptoasn TSV file: range_start, range_end, AS number, country, AS description. */
export function parseOwners(text: string, six: boolean, nameIx: Map<string, number>, ctryIx: Map<string, number>) {
  const idx = (m: Map<string, number>, list: string[], s: string) => { let i = m.get(s); if (i === undefined) { i = list.length; list.push(s); m.set(s, i); } return i; };
  const rows: { lo: bigint; hi: bigint; asn: number; meta: number }[] = [];
  for (const l of text.split("\n")) { const [a, b, asn, ctry, ...rest] = l.split("\t"); if (!b || asn === undefined) continue;
    const lo = toBig(a), hi = toBig(b); if (lo === null || hi === null || (isIP(a) === 6) !== six) continue;
    const meta = (idx(ctryIx, countries, ctry && ctry !== "None" ? ctry : "") << 20) | idx(nameIx, names, rest.join("\t").trim());
    rows.push({ lo, hi, asn: Number(asn) || 0, meta }); }
  return rows.sort((x, y) => (x.lo < y.lo ? -1 : x.lo > y.lo ? 1 : 0));
}
export function loadOwners(t4: string, t6: string) {
  names = []; countries = []; const ni = new Map<string, number>(), ci = new Map<string, number>();
  const r4 = parseOwners(t4, false, ni, ci), r6 = parseOwners(t6, true, ni, ci);
  if (r4.length < 100_000 || r6.length < 20_000) throw new Error(`only ${r4.length} IPv4 and ${r6.length} IPv6 ranges`);
  v4.lo = Uint32Array.from(r4, r => Number(r.lo)); v4.hi = Uint32Array.from(r4, r => Number(r.hi)); v4.asn = Uint32Array.from(r4, r => r.asn); v4.meta = Uint32Array.from(r4, r => r.meta);
  v6 = r6; owners.v4count = r4.length; owners.v6count = r6.length;
}
export async function refreshOwners(fetcher: typeof fetch = fetch): Promise<string[]> {
  try { const get = async (u: string) => { const r = await fetcher(u, { signal: AbortSignal.timeout(120_000), headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi" } });
      if (!r.ok) throw new Error(`HTTP ${r.status} from ${u}`); return gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"); };
    const [a, b] = await Promise.all([get(SRC.v4), get(SRC.v6)]); loadOwners(a, b); owners.fetched = new Date().toISOString(); return []; }
  catch (e) { return [`iptoasn: ${(e as Error).message}`]; }
}
export function ownerOf(ip: string): Owner | null {
  const n = toBig(ip); if (n === null) return null; const six = isIP(ip) === 6;
  const meta = (m: number) => ({ country: countries[m >>> 20] || null, name: names[m & 0xfffff] ?? "" });
  if (!six) { const x = Number(n); let lo = 0, hi = v4.lo.length - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (v4.hi[m] < x) lo = m + 1; else if (v4.lo[m] > x) hi = m - 1;
      else { return { asn: v4.asn[m], ...meta(v4.meta[m]), range: `${fromBig(BigInt(v4.lo[m]), false)} to ${fromBig(BigInt(v4.hi[m]), false)}` }; } }
    return null; }
  let lo = 0, hi = v6.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (v6[m].hi < n) lo = m + 1; else if (v6[m].lo > n) hi = m - 1;
    else return { asn: v6[m].asn, ...meta(v6[m].meta), range: `${fromBig(v6[m].lo, true)} to ${fromBig(v6[m].hi, true)}` }; }
  return null;
}

/** blocklist.de: addresses that attacked servers (SSH, mail, web and other logins) in the last 48 hours, one list per service.
 *  The lists are rebuilt every 30 minutes upstream; read at boot and every 6 hours. A failed list keeps its last good copy. */
export const BLOCKLIST_DE = ["ssh", "mail", "apache", "imap", "ftp", "sip", "bots", "strongips", "bruteforcelogin"] as const;
const SERVICE: Record<string, string> = { ssh: "SSH attacks", mail: "mail server attacks", apache: "web server attacks", imap: "IMAP or POP3 login attacks", ftp: "FTP attacks",
  sip: "VoIP (SIP) attacks", bots: "spam bot posting and registration", strongips: "attacks for over two months", bruteforcelogin: "login brute force on web apps" };
export const attacks = { byIp: new Map<string, string[]>(), fetched: null as string | null };
export function loadAttacks(texts: Partial<Record<string, string>>) {
  const m = new Map<string, string[]>();
  for (const [k, t] of Object.entries(texts)) for (const l of (t ?? "").split("\n")) { const ip = l.trim().toLowerCase(); if (!isIP(ip)) continue; const a = m.get(ip); a ? a.push(k) : m.set(ip, [k]); }
  attacks.byIp = m;
}
export async function refreshAttacks(fetcher: typeof fetch = fetch): Promise<string[]> {
  const bad: string[] = [], got: Record<string, string> = {};
  await Promise.all(BLOCKLIST_DE.map(async k => { try { const r = await fetcher(`https://lists.blocklist.de/lists/${k}.txt`, { signal: AbortSignal.timeout(60_000), headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`); got[k] = await r.text(); } catch (e) { bad.push(`blocklist.de ${k}: ${(e as Error).message}`); } }));
  // Keep the last good copy of any list that failed, so one failed file does not empty its service.
  const old: Record<string, string> = {}; for (const [ip, ks] of attacks.byIp) for (const k of ks) if (!got[k]) old[k] = (old[k] ?? "") + ip + "\n";
  const all = { ...old, ...got }; if (Object.values(all).join("").split("\n").filter(Boolean).length < 5_000) { bad.push("blocklist.de: under 5,000 addresses in all, kept the last good copy"); return bad; }
  loadAttacks(all); if (Object.keys(got).length) attacks.fetched = new Date().toISOString(); return bad;
}
export const describeAttacks = (ks: string[]) => ks.map(k => SERVICE[k] ?? k);

/** The address to check: from a named parameter, or the first IPv4 or IPv6 address written in a question. */
export function ipFrom(vals: (string | undefined)[]): { ip: string | null; raw: string | null } {
  const raw = vals.map(v => v?.trim()).find(v => v) ?? null; if (!raw) return { ip: null, raw: null };
  const bare = raw.replace(/^\[|\]$/g, "").replace(/%.*$/, "").toLowerCase(); if (isIP(bare)) return { ip: bare, raw };
  for (const t of raw.split(/[\s,;()<>"'`]+/)) { const w = t.replace(/^\[|\][:\d]*$/g, "").replace(/[.?!]+$/, "").replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, "$1").toLowerCase();
    if (isIP(w)) return { ip: w, raw }; }
  return { ip: null, raw };
}
