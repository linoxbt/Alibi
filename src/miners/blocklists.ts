import http2 from "node:http2";
import { type Check, rng } from "../alibi.js"; import { cloudflareBlocks, lists } from "./threat.js";
/** Block List Project's phishing and scam lists (MIT). Each file states its own "Last modified" date, which is printed with every answer.
 *  Read at boot and every 6 hours; a failed download keeps the last good copy. */
const BLP = { phishing: "https://blocklistproject.github.io/Lists/phishing.txt", scam: "https://blocklistproject.github.io/Lists/scam.txt" };
export const blp: { domains: Map<string, string>; modified: string | null } = { domains: new Map(), modified: null };
export async function refreshBlp(fetcher: typeof fetch = fetch): Promise<string[]> {
  const bad: string[] = [], next = new Map<string, string>(); let modified: string | null = null;
  for (const [name, url] of Object.entries(BLP)) {
    try { const r = await fetcher(url, { signal: AbortSignal.timeout(120_000), headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi" } }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.text(); if (t.length < 1e5) throw new Error(`only ${t.length} bytes`);
      const m = t.match(/^# Last modified:\s*(.+)$/m)?.[1]?.trim(); if (m && (!modified || m < modified)) modified = m.replace(" UTC", "Z").replace(" ", "T");
      for (const l of t.split("\n")) { const d = l.trim().split(/\s+/)[1]?.toLowerCase(); if (d && !l.startsWith("#")) next.set(d, name); }
    } catch (e) { bad.push(`Block List Project ${name}: ${(e as Error).message}`); return bad; } }
  blp.domains = next; blp.modified = modified; return bad;
}
/** A list counts as up to date if it changed in the last 30 days. Older lists still count when they flag a domain, but their "no" is not trusted. */
export const FRESH_DAYS = 30;
export const isStale = (iso: string | null) => !iso || Date.now() - Date.parse(iso) > FRESH_DAYS * 86400_000;
export type Detection = { list: string; date: string; detail: string };
// The control pools are rebuilt only when a list is reloaded, not on every question.
let pool: { phishSet: Set<string> | null; blpMap: Map<string, string> | null; phish: string[]; fromBlp: string[] } = { phishSet: null, blpMap: null, phish: [], fromBlp: [] };
function pools() {
  if (pool.phishSet !== lists.phish || pool.blpMap !== blp.domains) {
    const phish: string[] = [], fromBlp: string[] = [];
    for (const x of lists.phish) { if (phish.length >= 20000) break; if (!x.startsWith("www.") && !blp.domains.has(x)) phish.push(x); }
    for (const x of blp.domains.keys()) { if (fromBlp.length >= 20000) break; if (!lists.phish.has(x)) fromBlp.push(x); }
    pool = { phishSet: lists.phish, blpMap: blp.domains, phish, fromBlp }; }
  return pool; }
/** Quad9 (9.9.9.9) answers a name it blocks as malicious with NXDOMAIN and no authority record; a name that really does not exist
 *  comes back with its zone's SOA. A blocked name is counted only if an unfiltered resolver (Google) resolves it. Asked in DNS wire format (RFC 8484). */
function wire(name: string): Uint8Array { const parts = name.split("."), b = new Uint8Array(12 + parts.reduce((a, p) => a + p.length + 1, 0) + 1 + 4);
  b.set([Math.floor(Math.random() * 256), 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]); let o = 12; for (const p of parts) { b[o++] = p.length; for (const ch of p) b[o++] = ch.charCodeAt(0) & 0x7f; } b[o++] = 0; b.set([0, 1, 0, 1], o); return b; }
/** One DNS question to Quad9 over HTTP/2: Quad9 refuses HTTP/1.1 from some networks with HTTP 505. Resolves to the raw DNS answer. */
export function quad9Ask(host: string, timeoutMs = 2500): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const c = http2.connect("https://dns.quad9.net"), done = (e: Error | null, v?: Uint8Array) => { clearTimeout(t); c.close(); e ? reject(e) : resolve(v!); };
    const t = setTimeout(() => { c.destroy(); reject(new Error("Quad9 did not answer in time")); }, timeoutMs);
    c.on("error", e => done(e));
    const body = wire(host), r = c.request({ ":method": "POST", ":path": "/dns-query", "content-type": "application/dns-message", accept: "application/dns-message", "content-length": body.length });
    const chunks: Buffer[] = []; let status = 0;
    r.on("response", h => { status = Number(h[":status"]); }); r.on("data", d => chunks.push(d)); r.on("error", e => done(e));
    r.on("end", () => status === 200 ? done(null, new Uint8Array(Buffer.concat(chunks))) : done(new Error(`Quad9 answered HTTP ${status}`)));
    r.end(Buffer.from(body)); });
}
export async function quad9Blocks(host: string, fetcher: typeof fetch = fetch, ask: (h: string) => Promise<Uint8Array> = quad9Ask): Promise<boolean> {
  const a = await ask(host); if (a.length < 12) throw new Error("Quad9 sent a short answer");
  const rcode = a[3] & 15, authority = (a[8] << 8) | a[9]; if (rcode !== 3 || authority !== 0) return false;
  const g = await fetcher(`https://dns.google/resolve?name=${encodeURIComponent(host)}&type=A`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(2500) });
  if (!g.ok) throw new Error(`dns.google answered HTTP ${g.status}`); const d = await g.json() as { Status: number; Answer?: unknown[] }; return d.Status === 0 && !!d.Answer?.length;
}
/** The name and each parent name down to two labels: login.bad.example.com is also checked as bad.example.com and example.com. */
const names = (d: string) => d.split(".").map((_, i, a) => a.slice(i).join(".")).filter(x => x.includes("."));
export const QUAD9_TEST = ["isitblocked.org"];
export function blocklistCheck(fetcher: typeof fetch = fetch, asked: { quad9: string | null } = { quad9: null }, ask: (h: string) => Promise<Uint8Array> = quad9Ask): Check<string, Detection> & { asked: { quad9: string | null } } {
  return { asked, source: "Phishing.Database active domains, Block List Project phishing and scam lists, Cloudflare security DNS (1.1.1.2), Quad9 (9.9.9.9)",
    asOf: async () => [lists.fetched.phish ?? null, blp.modified].filter(Boolean).sort()[0] ?? null,
    async lookup(d) {
      if (!lists.phish.size) throw new Error("Phishing.Database is not loaded"); if (!blp.domains.size) throw new Error("Block List Project is not loaded");
      const out: Detection[] = [], ns = names(d);
      const p = ns.find(n => lists.phish.has(n) || lists.phish.has(`www.${n}`)); if (p) out.push({ list: "Phishing.Database", date: lists.fetched.phish!, detail: `lists ${p} as an active phishing domain` });
      const b = ns.find(n => blp.domains.has(n)); if (b) out.push({ list: "Block List Project", date: blp.modified ?? "unknown", detail: `lists ${b} on its ${blp.domains.get(b)} list` });
      const [cf, q9] = await Promise.all([cloudflareBlocks(d, fetcher), quad9Blocks(d, fetcher, ask).then(x => x, (e: Error) => e)]);
      if (cf) out.push({ list: "Cloudflare security DNS", date: new Date().toISOString(), detail: "blocks the name as malware or phishing" });
      // Quad9 is one of four sources; when it cannot answer, the others still count and the answer says Quad9 was not read.
      if (q9 instanceof Error) asked.quad9 = q9.message; else if (q9) out.push({ list: "Quad9", date: new Date().toISOString(), detail: "blocks the name as malicious" });
      return out; },
    // Three of the four sources each get a control taken from that source only, so each source's lookup is tried on its own entry.
    async plant(d, n, seed) { const r = rng(seed), one = (xs: string[]) => xs.filter(x => x !== d)[Math.floor(r() * Math.max(xs.length - 1, 1))], { phish, fromBlp } = pools();
      const all = [one(phish), one(fromBlp), one(["malware.testcategory.com", "phishing.testcategory.com"]), one(QUAD9_TEST.concat(QUAD9_TEST))].filter(Boolean);
      return all.sort(() => r() - 0.5).slice(0, n); },
    async dud(d, seed) { const r = rng(seed), xs = ["example.com", "wikipedia.org", "iana.org", "gov.uk"].filter(x => x !== d); return xs[Math.floor(r() * xs.length)]; } };
}
/** A web address whose host is an IP address: IPsum gives how many public blocklists hold it, and the Tor Project lists its exit relays. */
export function ipUrlCheck(): Check<string, Detection & { count?: number }> {
  return { source: "IPsum (how many public blocklists hold the address) and the Tor Project's exit list",
    asOf: async () => [lists.fetched.ipsum ?? null, lists.fetched.tor ?? null].filter(Boolean).sort()[0] ?? null,
    async lookup(ip) { if (!lists.ipsum.size) throw new Error("IPsum is not loaded"); if (!lists.tor.size) throw new Error("the Tor exit list is not loaded");
      const out: (Detection & { count?: number })[] = [], n = lists.ipsum.get(ip);
      if (n) out.push({ list: "IPsum", date: lists.fetched.ipsum!, detail: `${ip} is on ${n} public blocklist${n === 1 ? "" : "s"}`, count: n });
      if (lists.tor.has(ip)) out.push({ list: "Tor exit list", date: lists.fetched.tor!, detail: `${ip} is a Tor exit relay` }); return out; },
    async plant(ip, n, seed) { const r = rng(seed), xs = [...lists.ipsum.entries()].filter(([x, c]) => c >= 3 && x !== ip).map(([x]) => x).slice(0, 5000);
      if (xs.length < n) throw new Error("IPsum holds too few addresses to plant controls"); return [...xs].sort(() => r() - 0.5).slice(0, n); },
    async dud(ip, seed) { const xs = ["192.0.2.1", "198.51.100.7", "203.0.113.9"].filter(x => x !== ip); return xs[Math.floor(rng(seed)() * xs.length)]; } };
}
