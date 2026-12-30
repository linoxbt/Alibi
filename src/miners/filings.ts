import { type Check, rng } from "../alibi.js";
// Federal Register documents (rules, proposed rules, notices, presidential documents) that mention an entity in a period.
const FR = "https://www.federalregister.gov/api/v1/documents.json";
export type Period = { from: string; to: string; label: string };
const day = (d: Date) => d.toISOString().slice(0, 10);
/** "last 12 months", "past 30 days", "2026-Q3", "2026", "2026-05", "2026-01-01 to 2026-06-30", "since 2026-03-01", "this year", "ytd". */
export function periodOf(raw: string, now = new Date()): Period | null {
  const t = raw.trim().toLowerCase().replace(/\s+/g, " "), today = day(now);
  let m = t.match(/^(?:last|past|previous) (\d{1,4})? ?(day|week|month|quarter|year)s?$/);
  if (m) { const n = Number(m[1] ?? 1), d = new Date(now); if (n < 1 || n > 600) return null;
    if (m[2] === "day") d.setUTCDate(d.getUTCDate() - n); else if (m[2] === "week") d.setUTCDate(d.getUTCDate() - 7 * n);
    else if (m[2] === "month") d.setUTCMonth(d.getUTCMonth() - n); else if (m[2] === "quarter") d.setUTCMonth(d.getUTCMonth() - 3 * n); else d.setUTCFullYear(d.getUTCFullYear() - n);
    return { from: day(d), to: today, label: `${day(d)} to ${today}` }; }
  if (/^(this year|ytd|year to date)$/.test(t)) return { from: `${now.getUTCFullYear()}-01-01`, to: today, label: `${now.getUTCFullYear()}-01-01 to ${today}` };
  const yq = t.match(/^(\d{4})[- ]?q([1-4])$/), qy = t.match(/^q([1-4])[- ]?(\d{4})$/);
  if (yq || qy) { const y = Number(yq ? yq[1] : qy![2]), q = Number(yq ? yq[2] : qy![1]), from = new Date(Date.UTC(y, 3 * (q - 1), 1)), to = new Date(Date.UTC(y, 3 * q, 0)); return { from: day(from), to: day(to), label: `${y}-Q${q}` }; }
  if ((m = t.match(/^(\d{4})$/))) return { from: `${m[1]}-01-01`, to: `${m[1]}-12-31`, label: m[1] };
  if ((m = t.match(/^(\d{4})-(\d{2})$/))) { const y = Number(m[1]), mo = Number(m[2]); if (mo < 1 || mo > 12) return null; return { from: `${m[1]}-${m[2]}-01`, to: day(new Date(Date.UTC(y, mo, 0))), label: `${m[1]}-${m[2]}` }; }
  const iso = "(\\d{4}-\\d{2}-\\d{2})";
  if ((m = t.match(new RegExp(`^(?:from )?${iso} (?:to|until|-|through) ${iso}$`)))) return m[1] <= m[2] && !isNaN(Date.parse(m[1])) && !isNaN(Date.parse(m[2])) ? { from: m[1], to: m[2], label: `${m[1]} to ${m[2]}` } : null;
  if ((m = t.match(new RegExp(`^(?:since|after|from) ${iso}$`)))) return isNaN(Date.parse(m[1])) ? null : { from: m[1], to: today, label: `${m[1]} to ${today}` };
  return null;
}
export type Filings = { filing_count: number; filings: string[]; urls: string[]; dates: string[] };
async function search(term: string, p: Period, n: number, page = 1) {
  const q = new URLSearchParams({ "conditions[term]": term, "conditions[publication_date][gte]": p.from, "conditions[publication_date][lte]": p.to, per_page: String(n), page: String(page), order: "newest" });
  for (const f of ["title", "html_url", "publication_date", "type"]) q.append("fields[]", f);
  const r = await fetch(`${FR}?${q}`, { headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi", accept: "application/json" }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`federalregister.gov answered HTTP ${r.status}`);
  const d = await r.json() as any; if (typeof d.count !== "number") throw new Error("federalregister.gov answered without a count");
  return d as { count: number; results?: { title: string; html_url: string; publication_date: string }[] };
}
/** The phrase is searched as one quoted phrase, so "Acme Corp" does not count every page that says "corp". */
export const phrase = (s: string) => `"${s.replace(/["“”]/g, " ").replace(/\s+/g, " ").trim()}"`;
export function filingsCheck(p: Period): Check<string, Filings> {
  return { source: "Federal Register API (federalregister.gov), all document types", asOf: async () => new Date().toISOString(),
    async lookup(entity) { const d = await search(phrase(entity), p, 20); const rs = d.results ?? [];
      return d.count > 0 ? [{ filing_count: d.count, filings: rs.map(x => x.title), urls: rs.map(x => x.html_url), dates: rs.map(x => x.publication_date) }] : []; },
    // Controls: the titles of documents published in the same period, found by the same phrase search.
    async plant(_e, n, seed) { const r = rng(seed), first = await search("", p, 1); if (!first.count) throw new Error(`the Federal Register has no documents between ${p.from} and ${p.to}`);
      const pages = Math.min(Math.floor(first.count / 20), 40), d = await search("", p, 20, 1 + Math.floor(r() * Math.max(pages, 1)));
      const titles = [...new Set((d.results ?? []).map(x => x.title).filter(t => t.length >= 25 && t.length <= 200))].sort(() => r() - 0.5);
      if (titles.length < n) throw new Error("not enough documents in the period to plant controls"); return titles.slice(0, n); },
    async dud(_e, seed) { const r = rng(seed), w = ["Varnholt", "Quillfern", "Ostrevane", "Pellmoor", "Brackenwyn", "Tessaline", "Morrowgate", "Elvenbrook"], pick = () => w[Math.floor(r() * w.length)];
      return `${pick()} ${pick()} Ceramics Holdings ${100 + Math.floor(r() * 900)}`; } };
}
