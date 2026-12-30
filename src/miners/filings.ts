import { type Check, rng } from "../alibi.js";
// Federal Register documents (rules, proposed rules, notices, presidential documents) that mention an entity in a period.
const FR = "https://www.federalregister.gov/api/v1/documents.json";
export type Period = { from: string; to: string; label: string };
const day = (d: Date) => d.toISOString().slice(0, 10);
const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, eighteen: 18, twenty: 20, "twenty-four": 24, thirty: 30, sixty: 60, ninety: 90 };
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthOf = (w: string) => { const i = MONTHS.indexOf(w.slice(0, 3)); return i >= 0 && /^[a-z]+\.?$/.test(w) ? i : -1; };
const lastDay = (y: number, m0: number) => day(new Date(Date.UTC(y, m0 + 1, 0)));
const pad = (n: number) => String(n).padStart(2, "0");
/** One date in a common form: 2026-03-01, 1 March 2026, March 1, 2026, 03/01/2026 (US order). */
function dateOf(t: string): string | null {
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return `${m[3]}-${pad(+m[1])}-${pad(+m[2])}`;
  m = t.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]+\.?),? (\d{4})$/); if (m && monthOf(m[2]) >= 0) return `${m[3]}-${pad(monthOf(m[2]) + 1)}-${pad(+m[1])}`;
  m = t.match(/^([a-z]+\.?) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/); if (m && monthOf(m[1]) >= 0) return `${m[3]}-${pad(monthOf(m[1]) + 1)}-${pad(+m[2])}`;
  return null;
}
/** "last 12 months", "the past twelve months", "90 days", "2026-Q3", "Q3 2026", "H1 2026", "2026", "FY2025", "2024-2025", "2026-05", "March 2026",
 *  "2026-01-01 to 2026-06-30", "since 2026-03-01", "since January 2026", "this year", "ytd", "this month", "last quarter", "all time". */
export function periodOf(raw: string, now = new Date()): Period | null {
  let t = raw.trim().toLowerCase().replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").replace(/^(?:in|during|over|within|for|from)? ?the /, "").replace(/^(?:in|during|over|within|for) /, "").replace(/[.?!]+$/, "");
  t = t.replace(/\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|eighteen|twenty-four|twenty|thirty|sixty|ninety)\b(?= (?:day|week|month|quarter|year))/g, w => String(WORDS[w]));
  const today = day(now), y0 = now.getUTCFullYear(), span = (from: string, to: string, label = `${from} to ${to}`): Period | null => from <= to && !isNaN(Date.parse(from)) && !isNaN(Date.parse(to)) ? { from, to: to > today ? today : to, label } : null;
  let m = t.match(/^(?:(?:last|past|previous|recent|prior) )?(\d{1,4})? ?(day|week|month|quarter|year)s?$/);
  if (m && (m[1] || /^(last|past|previous|recent|prior) /.test(t))) { const n = Number(m[1] ?? 1), d = new Date(now); if (n < 1 || n > 600) return null;
    if (m[2] === "day") d.setUTCDate(d.getUTCDate() - n); else if (m[2] === "week") d.setUTCDate(d.getUTCDate() - 7 * n);
    else if (m[2] === "month") d.setUTCMonth(d.getUTCMonth() - n); else if (m[2] === "quarter") d.setUTCMonth(d.getUTCMonth() - 3 * n); else d.setUTCFullYear(d.getUTCFullYear() - n);
    return { from: day(d), to: today, label: `${day(d)} to ${today}` }; }
  if (/^(this year|ytd|year to date|current year|so far this year)$/.test(t)) return span(`${y0}-01-01`, today);
  if (/^(this month|month to date|mtd|current month)$/.test(t)) return span(`${y0}-${pad(now.getUTCMonth() + 1)}-01`, today);
  if (/^(this quarter|quarter to date|qtd|current quarter)$/.test(t)) return span(`${y0}-${pad(3 * Math.floor(now.getUTCMonth() / 3) + 1)}-01`, today);
  if (/^(this week|current week)$/.test(t)) { const d = new Date(now); d.setUTCDate(d.getUTCDate() - 6); return span(day(d), today); }
  if (/^(today)$/.test(t)) return span(today, today); if (/^(yesterday)$/.test(t)) { const d = new Date(now); d.setUTCDate(d.getUTCDate() - 1); return span(day(d), day(d)); }
  if (/^(last|previous|prior) calendar year$/.test(t)) return span(`${y0 - 1}-01-01`, `${y0 - 1}-12-31`, String(y0 - 1));
  if (/^(all time|ever|any time|anytime|all)$/.test(t)) return span("1994-01-01", today, `1994-01-01 to ${today} (all the Federal Register's online records)`);
  const yq = t.match(/^(\d{4})[- ]?q([1-4])$/), qy = t.match(/^q([1-4])[- ]?(?:of )?(\d{4})$/);
  if (yq || qy) { const y = Number(yq ? yq[1] : qy![2]), q = Number(yq ? yq[2] : qy![1]); return span(`${y}-${pad(3 * q - 2)}-01`, lastDay(y, 3 * q - 1), `${y}-Q${q}`); }
  const yh = t.match(/^(\d{4})[- ]?h([12])$/), hy = t.match(/^h([12])[- ]?(\d{4})$/) ?? t.match(/^(first|second) half (?:of )?(\d{4})$/)?.map((x, i) => i === 1 ? (x === "first" ? "1" : "2") : x);
  if (yh || hy) { const y = Number(yh ? yh[1] : hy![2]), h = Number(yh ? yh[2] : hy![1]); return span(`${y}-${h === 1 ? "01" : "07"}-01`, `${y}-${h === 1 ? "06-30" : "12-31"}`, `${y}-H${h}`); }
  if ((m = t.match(/^(?:fy ?|fiscal (?:year )?|calendar (?:year )?|cy ?|year )?(\d{4})$/))) return span(`${m[1]}-01-01`, `${m[1]}-12-31`, m[1]);
  if ((m = t.match(/^(\d{4}) ?(?:-|to|until|through|and) ?(\d{4})$/))) return span(`${m[1]}-01-01`, `${m[2]}-12-31`, `${m[1]} to ${m[2]}`);
  if ((m = t.match(/^(\d{4})-(\d{1,2})$/)) && +m[2] >= 1 && +m[2] <= 12) return span(`${m[1]}-${pad(+m[2])}-01`, lastDay(+m[1], +m[2] - 1), `${m[1]}-${pad(+m[2])}`);
  if ((m = t.match(/^([a-z]+\.?),? (\d{4})$/)) && monthOf(m[1]) >= 0) { const mo = monthOf(m[1]); return span(`${m[2]}-${pad(mo + 1)}-01`, lastDay(+m[2], mo), `${m[2]}-${pad(mo + 1)}`); }
  if ((m = t.match(/^(\d{4}) ([a-z]+)$/)) && monthOf(m[2]) >= 0) { const mo = monthOf(m[2]); return span(`${m[1]}-${pad(mo + 1)}-01`, lastDay(+m[1], mo), `${m[1]}-${pad(mo + 1)}`); }
  if ((m = t.match(/^(?:since|after|starting|beginning|from) (.+)$/))) { const p = periodOf(m[1], now); const d = dateOf(m[1]); const from = d ?? p?.from; return from ? span(from, today) : null; }
  if ((m = t.match(/^(?:before|until|up to) (.+)$/))) { const p = periodOf(m[1], now); const d = dateOf(m[1]); const to = d ?? p?.to; return to ? span("1994-01-01", to) : null; }
  const d1 = dateOf(t); if (d1) return span(d1, d1, d1);
  for (const sep of [" to ", " until ", " through ", " thru ", " and ", " - ", "/", "-", " "]) { const i = t.indexOf(sep); if (i <= 0) continue;
    const a = t.slice(0, i).replace(/^between /, ""), b = t.slice(i + sep.length); const pa = dateOf(a) ?? periodOf(a, now)?.from, pb = dateOf(b) ?? periodOf(b, now)?.to;
    if (pa && pb) return span(pa, pb); }
  return null;
}
/** The period to search, and whether it had to be assumed: when a period cannot be read, the last 12 months are searched and the answer says so. */
export function periodOrDefault(raw: string, now = new Date()): Period & { assumed: boolean } {
  const p = periodOf(raw, now); if (p) return { ...p, assumed: false };
  return { ...periodOf("last 12 months", now)!, assumed: true };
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
