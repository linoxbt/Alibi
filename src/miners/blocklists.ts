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
/** CERT Polska's warning list: domains that trick people into giving up data, credentials or money. Its data policy allows any use,
 *  commercial included. Read at boot and every 6 hours with the Block List Project; a failed download keeps the last good copy. */
export const cert: { domains: Set<string>; fetched: string | null } = { domains: new Set(), fetched: null };
export async function refreshCert(fetcher: typeof fetch = fetch): Promise<string[]> {
  try { const r = await fetcher("https://hole.cert.pl/domains/v2/domains.txt", { signal: AbortSignal.timeout(120_000), headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi" } }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const t = await r.text(), next = new Set(t.split("\n").map(l => l.trim().toLowerCase()).filter(l => l && !l.startsWith("#") && l.includes(".") && !/^\d+\.\d+\.\d+\.\d+$/.test(l)));
    if (next.size < 1000) throw new Error(`only ${next.size} domains`); cert.domains = next; cert.fetched = new Date().toISOString(); return [];
  } catch (e) { return [`CERT Polska warning list: ${(e as Error).message}`]; }
}
/** DNS4EU's protective resolver answers a name it blocks as malware or phishing with its block page, 51.15.69.11. Asked in DNS wire format (RFC 8484). */
export const DNS4EU_BLOCK = "51.15.69.11";
export async function dns4euBlocks(host: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const q = Buffer.from(wire(host)).toString("base64url"), r = await fetcher(`https://protective.joindns4.eu/dns-query?dns=${q}`, { headers: { accept: "application/dns-message" }, signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw new Error(`DNS4EU answered HTTP ${r.status}`); const a = new Uint8Array(await r.arrayBuffer()); if (a.length < 12) throw new Error("DNS4EU sent a short answer");
  return aRecords(a).includes(DNS4EU_BLOCK);
}
/** The IPv4 addresses in a DNS answer. */
function aRecords(a: Uint8Array): string[] { const an = (a[6] << 8) | a[7], ips: string[] = []; let o = 12; while (o < a.length && a[o]) o += a[o] + 1; o += 5;
  for (let i = 0; i < an && o + 10 <= a.length; i++) { if ((a[o] & 0xc0) === 0xc0) o += 2; else { while (o < a.length && a[o]) o += a[o] + 1; o++; }
    const type = (a[o] << 8) | a[o + 1], len = (a[o + 8] << 8) | a[o + 9]; o += 10; if (type === 1 && len === 4) ips.push([...a.slice(o, o + 4)].join(".")); o += len; }
  return ips; }
/** A list counts as up to date if it changed in the last 30 days. Older lists still count when they flag a domain, but their "no" is not trusted. */
export const FRESH_DAYS = 30;
export const isStale = (iso: string | null) => !iso || Date.now() - Date.parse(iso) > FRESH_DAYS * 86400_000;
export type Detection = { list: string; date: string; detail: string };
// The control pools are rebuilt only when a list is reloaded, not on every question.
let pool: { phishSet: Set<string> | null; blpMap: Map<string, string> | null; certSet: Set<string> | null; phish: string[]; fromBlp: string[]; fromCert: string[] } = { phishSet: null, blpMap: null, certSet: null, phish: [], fromBlp: [], fromCert: [] };
function pools() {
  if (pool.phishSet !== lists.phish || pool.blpMap !== blp.domains || pool.certSet !== cert.domains) {
    const phish: string[] = [], fromBlp: string[] = [], fromCert: string[] = [];
    for (const x of cert.domains) { if (fromCert.length >= 20000) break; if (!lists.phish.has(x) && !blp.domains.has(x)) fromCert.push(x); }
    for (const x of lists.phish) { if (phish.length >= 20000) break; if (!x.startsWith("www.") && !blp.domains.has(x)) phish.push(x); }
    for (const x of blp.domains.keys()) { if (fromBlp.length >= 20000) break; if (!lists.phish.has(x)) fromBlp.push(x); }
    pool = { phishSet: lists.phish, blpMap: blp.domains, certSet: cert.domains, phish, fromBlp, fromCert }; }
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
export type Asked = { quad9: string | null; dns4eu: string | null };
export function blocklistCheck(fetcher: typeof fetch = fetch, asked: Asked = { quad9: null, dns4eu: null }, ask: (h: string) => Promise<Uint8Array> = quad9Ask): Check<string, Detection> & { asked: Asked } {
  return { asked, source: "Phishing.Database active domains, Block List Project phishing and scam lists, CERT Polska warning list, Cloudflare security DNS (1.1.1.2), Quad9 (9.9.9.9), DNS4EU protective resolver",
    asOf: async () => [lists.fetched.phish ?? null, blp.modified].filter(Boolean).sort()[0] ?? null,
    async lookup(d) {
      if (!lists.phish.size) throw new Error("Phishing.Database is not loaded"); if (!blp.domains.size) throw new Error("Block List Project is not loaded");
      const out: Detection[] = [], ns = names(d);
      const p = ns.find(n => lists.phish.has(n) || lists.phish.has(`www.${n}`)); if (p) out.push({ list: "Phishing.Database", date: lists.fetched.phish!, detail: `lists ${p} as an active phishing domain` });
      const b = ns.find(n => blp.domains.has(n)); if (b) out.push({ list: "Block List Project", date: blp.modified ?? "unknown", detail: `lists ${b} on its ${blp.domains.get(b)} list` });
      const c = ns.find(n => cert.domains.has(n)); if (c) out.push({ list: "CERT Polska warning list", date: cert.fetched!, detail: `lists ${c} as a site that tricks people into giving up data or money` });
      const [cf, q9, eu] = await Promise.all([cloudflareBlocks(d, fetcher), quad9Blocks(d, fetcher, ask).then(x => x, (e: Error) => e), dns4euBlocks(d, fetcher).then(x => x, (e: Error) => e)]);
      if (cf) out.push({ list: "Cloudflare security DNS", date: new Date().toISOString(), detail: "blocks the name as malware or phishing" });
      // Quad9 and DNS4EU are two of six sources; when one cannot answer, the others still count and the answer says Quad9 was not read.
      if (q9 instanceof Error) asked.quad9 = q9.message; else if (q9) out.push({ list: "Quad9", date: new Date().toISOString(), detail: "blocks the name as malicious" });
      if (eu instanceof Error) asked.dns4eu = eu.message; else if (eu) out.push({ list: "DNS4EU", date: new Date().toISOString(), detail: "blocks the name as malware or phishing" });
      return out; },
    // Three of the sources each get a control taken from that source only, so each source's lookup is tried on its own entry.
    async plant(d, n, seed) { const r = rng(seed), one = (xs: string[]) => xs.filter(x => x !== d)[Math.floor(r() * Math.max(xs.length - 1, 1))], { phish, fromBlp, fromCert } = pools();
      const all = [one(phish), one(fromBlp), one(fromCert), one(["malware.testcategory.com", "phishing.testcategory.com"]), one(QUAD9_TEST.concat(QUAD9_TEST))].filter(Boolean);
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
