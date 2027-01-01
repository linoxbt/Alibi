import { type Check, rng } from "../alibi.js"; import { pacer } from "./cve.js";
import pool from "./papers-pool.json" with { type: "json" };
/** Controls: per decade, 6 of the most-cited articles in OpenAlex with titles of 5 to 14 longer words, picked once on 30 December 2026. */
export const POOL = pool as Record<string, { title: string; doi: string; year: number }[]>;
/** Made-up titles, each a string of real words no paper title holds: the harmless control. A fixed set, so the warm cache covers them. */
export const MADE_UP = (() => { const w = ["basalt", "violin", "glacier", "orchid", "turbine", "sonnet", "lantern", "walrus", "pumice", "harpsichord", "mango", "quarry", "saffron", "trombone", "igloo", "tariff"];
  return Array.from({ length: 12 }, (_, i) => { const p = [0, 3, 7, 11, 13].map(k => w[(i * 5 + k) % w.length]); return `${p[0][0].toUpperCase()}${p[0].slice(1)} ${p[1]} tariffs in ${p[2]} ${p[3]} and ${p[4]}`; }); })();
export type Paper = { title: string; doi: string | null; year: number | null; venue: string | null; authors: string[] };
export type Found = { papers: Paper[]; checked: number };

/** Common words, and the words a question wraps around its topic ("what papers exist on ..."): none of them is asked for in a title. */
const STOP = new Set(("the and for with from into onto over under about after before between during within without among upon via are was were has have had been being this that these those which what when where who whom whose why how does did can could would should will may might must not its their our your his her them they there here than then also such some any each other more most much many very only both either neither just same own all one two using use used based study studies paper papers article research review analysis effect effects role new evidence find show known about please search looking look exist exists existing published publish recent latest list give tell there papers articles works literature regarding concerning") .split(" "));
const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const stem = (w: string) => w.length > 5 && w.endsWith("ies") ? w.slice(0, -3) + "y" : w.length > 5 && w.endsWith("ing") ? w.slice(0, -3) : w.length > 4 && w.endsWith("ed") ? w.slice(0, -2) : w.length > 4 && w.endsWith("es") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
/** The words that carry meaning: no common words, nothing under 3 letters, endings trimmed. */
export function keyWords(s: string): string[] { return [...new Set(fold(s).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !STOP.has(w)).map(stem))]; }
/** The same words as written, for the source's own search, which does its own stemming. */
export function searchWords(s: string): string { return [...new Set(fold(s).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !STOP.has(w)))].join(" "); }
/** A quoted title inside a citation is what is searched for; otherwise the whole question. */
export function searchText(q: string): string { const m = q.match(/["\u201c]([^"\u201d]{12,})["\u201d]/); return (m ? m[1] : q).trim(); }
/** A paper counts only if its title (and abstract, when the source gives one) holds the question's key words:
 *  all of them for up to 4 words, 80 in 100 of them for more. A source's weak hits for nonsense do not count. */
export function matches(q: string, text: string): boolean {
  const need = keyWords(q), have = new Set(keyWords(text)); if (!need.length) return false;
  const got = need.filter(w => have.has(w)).length; return got >= (need.length <= 4 ? need.length : Math.ceil(need.length * 0.8));
}
/** How close a title is to the words asked: shared key words over all key words of both. 1 for the same title. */
export function closeness(q: string, title: string): number { const a = new Set(keyWords(q)), b = new Set(keyWords(title)); const both = [...a].filter(w => b.has(w)).length; return both / (a.size + b.size - both || 1); }
const byCloseness = (q: string, ps: Paper[]) => ps.map((p, i) => ({ p, i, c: closeness(q, p.title) })).sort((x, y) => y.c - x.c || x.i - y.i).map(x => x.p);
const abstractOf = (inv: Record<string, number[]> | null | undefined) => inv ? Object.keys(inv).join(" ") : "";

export function papersCheck(fetcher: typeof fetch = fetch, opts: { fresh: number; timeout?: number; wait?: number; gap?: number } = { fresh: 6 * 3600_000 }): Check<string, Found> {
  // Crossref's public pool allows 1 search a second, so searches wait their turn, 1.1 seconds apart, for at most 1.5 seconds. With 4 seconds for Crossref and 2 for OpenAlex, a reply takes at most 7.5 seconds.
  const cache = new Map<string, { hits: Found[]; at: number }>(), ua = { "user-agent": process.env.CONTACT_UA ?? "Alibi" }, turn = pacer(1, opts.gap ?? 1100);
  async function crossref(q: string): Promise<Found> {
    if (opts.gap !== 0) await turn(opts.wait ?? 1500); const words = searchWords(q), r = await fetcher(`https://api.crossref.org/works?rows=20&select=DOI,title,subtitle,issued,container-title,author,abstract&query.bibliographic=${encodeURIComponent(words)}`, { signal: AbortSignal.timeout(opts.timeout ?? 4000), headers: ua });
    if (!r.ok) throw new Error(`Crossref answered HTTP ${r.status}`);
    const items: any[] = (await r.json())?.message?.items; if (!Array.isArray(items)) throw new Error("Crossref answered without a result list");
    const papers = items.filter(w => matches(q, [w.title?.[0], w.subtitle?.[0], w.abstract].filter(Boolean).join(" "))).map(w => ({ title: String(w.title?.[0] ?? ""), doi: w.DOI ?? null,
      year: w.issued?.["date-parts"]?.[0]?.[0] ?? null, venue: w["container-title"]?.[0] ?? null, authors: (w.author ?? []).slice(0, 3).map((a: any) => a.family ?? a.name).filter(Boolean) }));
    return { papers: byCloseness(q, papers), checked: items.length };
  }
  async function openalex(q: string): Promise<Found> {
    const r = await fetcher(`https://api.openalex.org/works?per-page=20&select=doi,title,publication_year,primary_location,authorships,abstract_inverted_index&search=${encodeURIComponent(searchWords(q))}`, { signal: AbortSignal.timeout(opts.timeout ?? 2000), headers: ua });
    if (!r.ok) throw new Error(`OpenAlex answered HTTP ${r.status}`);
    const items: any[] = (await r.json())?.results; if (!Array.isArray(items)) throw new Error("OpenAlex answered without a result list");
    const papers = items.filter(w => matches(q, `${w.title ?? ""} ${abstractOf(w.abstract_inverted_index)}`)).map(w => ({ title: String(w.title ?? ""), doi: w.doi ? String(w.doi).replace("https://doi.org/", "") : null,
      year: w.publication_year ?? null, venue: w.primary_location?.source?.display_name ?? null, authors: (w.authorships ?? []).slice(0, 3).map((a: any) => String(a.author?.display_name ?? "").split(" ").at(-1)).filter(Boolean) }));
    return { papers: byCloseness(q, papers), checked: items.length };
  }
  return { source: "Crossref REST API, with OpenAlex when Crossref fails", asOf: async () => new Date().toISOString(),
    async lookup(q) {
      const c = cache.get(q); if (c && Date.now() - c.at < opts.fresh) return c.hits;
      let f: Found; try { f = await crossref(q); } catch (e1) { try { f = await openalex(q); } catch (e2) { if (c) return c.hits; throw new Error(`${(e1 as Error).message}; ${(e2 as Error).message}`); } }
      const hits = f.papers.length ? [f] : []; cache.set(q, { hits, at: Date.now() }); return hits; },
    async plant(q, n, seed) { const y = Number(q.match(/\b(19[6-9]\d|20[0-2]\d)\b/)?.[1]), r = rng(seed);
      const from = y ? POOL[String(Math.floor(y / 10) * 10)] : Object.values(POOL).flat();
      return [...from].filter(p => p.title !== q).sort(() => r() - 0.5).slice(0, n).map(p => p.title); },
    async dud(q, seed) { const r = rng(seed); return [...MADE_UP].filter(t => t !== q).sort(() => r() - 0.5)[0]; } };
}
