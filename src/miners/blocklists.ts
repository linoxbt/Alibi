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
/** The name and each parent name down to two labels: login.bad.example.com is also checked as bad.example.com and example.com. */
const names = (d: string) => d.split(".").map((_, i, a) => a.slice(i).join(".")).filter(x => x.includes("."));
export function blocklistCheck(fetcher: typeof fetch = fetch): Check<string, Detection> {
  return { source: "Phishing.Database active domains, Block List Project phishing and scam lists, Cloudflare security DNS (1.1.1.2)",
    asOf: async () => [lists.fetched.phish ?? null, blp.modified].filter(Boolean).sort()[0] ?? null,
    async lookup(d) {
      if (!lists.phish.size) throw new Error("Phishing.Database is not loaded"); if (!blp.domains.size) throw new Error("Block List Project is not loaded");
      const out: Detection[] = [], ns = names(d);
      const p = ns.find(n => lists.phish.has(n) || lists.phish.has(`www.${n}`)); if (p) out.push({ list: "Phishing.Database", date: lists.fetched.phish!, detail: `lists ${p} as an active phishing domain` });
      const b = ns.find(n => blp.domains.has(n)); if (b) out.push({ list: "Block List Project", date: blp.modified ?? "unknown", detail: `lists ${b} on its ${blp.domains.get(b)} list` });
      if (await cloudflareBlocks(d, fetcher)) out.push({ list: "Cloudflare security DNS", date: new Date().toISOString(), detail: "blocks the name as malware or phishing" });
      return out; },
    // One control per list, each taken from that list only, so each list's lookup is tried on its own entry.
    async plant(d, n, seed) { const r = rng(seed), one = (xs: string[]) => xs.filter(x => x !== d)[Math.floor(r() * (xs.length - 1))], { phish, fromBlp } = pools();
      return [one(phish), one(fromBlp), one(["malware.testcategory.com", "phishing.testcategory.com"])].filter(Boolean).slice(0, n); },
    async dud(d, seed) { const r = rng(seed), xs = ["example.com", "wikipedia.org", "iana.org", "gov.uk"].filter(x => x !== d); return xs[Math.floor(r() * xs.length)]; } };
}
