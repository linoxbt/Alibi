import { readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
import { isIP } from "node:net"; import { type Check, rng } from "../alibi.js";
/** Lists read into memory at boot and every 6 hours. A failed or short download keeps the last good copy. */
export type Lists = { ipsum: Map<string, number>; tor: Set<string>; phish: Set<string>; kev: Set<string>; fetched: Record<string, string> };
/** The dated copy of Phishing.Database kept in snapshots/, used only when the download fails. Its date is read from snapshots/README.md. */
export function snapshot(dir = join(dirname(fileURLToPath(import.meta.url)), "../../snapshots")) {
  const text = gunzipSync(readFileSync(join(dir, "phishing-domains-ACTIVE.txt.gz"))).toString("utf8"), date = readFileSync(join(dir, "README.md"), "utf8").match(/phishing-domains-ACTIVE\.txt\.gz \| \S+ \| (\S+) \|/)?.[1];
  if (!date) throw new Error("snapshots/README.md does not give the copy's date"); return { text, date }; }
const SRC = { ipsum: "https://raw.githubusercontent.com/stamparm/ipsum/master/ipsum.txt", tor: "https://check.torproject.org/torbulkexitlist",
  phish: "https://phish.co.za/latest/phishing-domains-ACTIVE.txt", kev: "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json" };
export const lists: Lists = { ipsum: new Map(), tor: new Set(), phish: new Set(), kev: new Set(), fetched: {} };
export async function refresh(fetcher: typeof fetch = fetch): Promise<string[]> {
  const bad: string[] = [], get = async (u: string) => { const r = await fetcher(u, { signal: AbortSignal.timeout(120_000), headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi" } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
  // A failed download names its cause (fetch only says "fetch failed"). The phishing list then falls back to the dated copy in snapshots/.
  const why = (e: any) => [e?.message, e?.cause?.code ?? e?.cause?.message].filter(Boolean).join(": ");
  const step = async (k: keyof typeof SRC, parse: (t: string) => void, min: number) => { try { const t = await get(SRC[k]); if (t.length < min) throw new Error(`only ${t.length} bytes`); parse(t); lists.fetched[k] = new Date().toISOString(); } catch (e) { bad.push(`${k}: ${why(e)}`);
    if (k === "phish" && !lists.phish.size) { try { const c = snapshot(); parse(c.text); lists.fetched.phish = c.date; bad.push(`phish: loaded the copy of ${c.date} from snapshots/`); } catch (e2) { bad.push(`phish copy: ${why(e2)}`); } } } };
  await Promise.all([
    step("ipsum", t => { const m = new Map<string, number>(); for (const l of t.split("\n")) { const [ip, n] = l.trim().split(/\s+/); if (ip && !ip.startsWith("#") && isIP(ip)) m.set(ip, Number(n)); } lists.ipsum = m; }, 1e6),
    step("tor", t => { lists.tor = new Set(t.split("\n").map(s => s.trim()).filter(s => isIP(s))); }, 5e3),
    step("phish", t => { lists.phish = new Set(t.split("\n").map(s => s.trim().toLowerCase()).filter(s => s && !s.startsWith("#"))); }, 1e6),
    step("kev", t => { lists.kev = new Set((JSON.parse(t).vulnerabilities as { cveID: string }[]).map(v => v.cveID)); }, 1e5)]);
  return bad;
}
/** Cloudflare's resolver that blocks malware and phishing names answers 0.0.0.0 for them. */
export async function cloudflareBlocks(host: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const r = await fetcher(`https://security.cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw new Error(`Cloudflare security DNS answered HTTP ${r.status}`); const d: any = await r.json();
  if (d.Status !== 0 && d.Status !== 3) throw new Error(`Cloudflare security DNS answered status ${d.Status}`);
  return (d.Answer ?? []).some((a: any) => a.data === "0.0.0.0");
}
export type Kind = "ip" | "domain" | "cve" | "hash" | "actor";
export function kindOf(s: string): { kind: Kind; value: string } | null {
  const t = s.trim(); if (!t || t.length > 300) return null;
  if (isIP(t) === 4 || isIP(t) === 6) return { kind: "ip", value: t.toLowerCase() };
  const cve = t.match(/^cve[-_\s]*(\d{4})[-_\s]*(\d{4,7})$/i); if (cve) return { kind: "cve", value: `CVE-${cve[1]}-${cve[2]}` };
  if (/^([a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64})$/i.test(t)) return { kind: "hash", value: t.toLowerCase() };
  const host = t.toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/^[^@/]*@/, "").split(/[/?#:]/)[0].replace(/\.$/, "").replace(/^www\./, "");
  if (/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/.test(host)) return { kind: "domain", value: host };
  if (/^[\p{L}\p{N} ._-]{2,80}$/u.test(t)) return { kind: "actor", value: t };
  return null;
}
export type Listing = { source: string; detail: string };
/** One lookup for every indicator of a kind: a list entry or a block by Cloudflare's resolver is a listing. */
export function indicatorCheck(kind: "ip" | "domain" | "cve", fetcher: typeof fetch = fetch): Check<string, Listing> {
  return { source: { ip: "IPsum (stamparm), the Tor Project's exit list", domain: "Phishing.Database active domains, Cloudflare security DNS (1.1.1.2)", cve: "CISA Known Exploited Vulnerabilities" }[kind],
    asOf: async () => Object.values(lists.fetched).sort()[0] ?? null,
    async lookup(v) {
      if (kind === "ip") { if (!lists.ipsum.size) throw new Error("IPsum is not loaded"); const out: Listing[] = [], n = lists.ipsum.get(v) ?? 0;
        if (n >= 2) out.push({ source: "IPsum", detail: `on ${n} public blocklists` }); if (lists.tor.has(v)) out.push({ source: "Tor exit list", detail: "a Tor exit node" }); return n >= 2 ? out : []; }
      if (kind === "cve") { if (!lists.kev.size) throw new Error("the CISA list is not loaded"); return lists.kev.has(v) ? [{ source: "CISA KEV", detail: "known to be exploited in the wild" }] : []; }
      if (!lists.phish.size) throw new Error("Phishing.Database is not loaded");
      const out: Listing[] = []; if (lists.phish.has(v) || lists.phish.has(`www.${v}`)) out.push({ source: "Phishing.Database", detail: "an active phishing domain" });
      if (await cloudflareBlocks(v, fetcher)) out.push({ source: "Cloudflare security DNS", detail: "blocked as malware or phishing" }); return out; },
    async plant(v, n, seed) { const r = rng(seed), pick = (xs: string[], k: number) => xs.filter(x => x !== v).sort(() => r() - 0.5).slice(0, k);
      if (kind === "ip") return pick([...lists.ipsum].filter(([, c]) => c >= 5).map(([ip]) => ip).slice(0, 2000), n);
      if (kind === "cve") return pick([...lists.kev].slice(-400), n);
      // Two from the phishing list and one of Cloudflare's own test names, so both paths of the lookup are tried.
      return [...pick([...lists.phish].filter(d => !d.startsWith("www.")).slice(0, 20000), n - 1), pick(["malware.testcategory.com", "phishing.testcategory.com"], 1)[0]]; },
    async dud(v, seed) { const r = rng(seed), pick = (xs: string[]) => xs.filter(x => x !== v)[Math.floor(r() * (xs.length - 1))];
      return kind === "ip" ? pick(["8.8.8.8", "1.1.1.1", "9.9.9.9", "208.67.222.222"]) : kind === "cve" ? `CVE-${v.slice(4, 8)}-9999991` : pick(["example.com", "wikipedia.org", "iana.org", "gov.uk"]); } };
}
