import { readFileSync } from "node:fs";
import { XMLParser } from "fast-xml-parser";
import { type Check, rng } from "../alibi.js";
import { key, norm, restyle, squash, styleOf, swap, jw } from "../names.js";

export type Entry = { id: string; name: string; list: string; person: boolean; alias: boolean };
/** score 1 = same name once spelling habits are removed. Below 1 = similar, a person must look. */
export type Hit = { list: string; listed_name: string; entry_id: string; score: number };

/** Minimal RFC 4180 reader; Treasury's files are Latin-1 and end in a 0x1A byte. */
export function csv(t: string) {
  const rows: string[][] = []; let r: string[] = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ",") { r.push(f.trim()); f = ""; }
    else if (c === "\n") { r.push(f.trim()); rows.push(r); r = []; f = ""; } else if (c !== "\r" && c !== "\x1a") f += c; }
  if (f || r.length) { r.push(f.trim()); rows.push(r); } return rows.filter(x => x.length > 2);
}
export function loadOfac(dir: string): Entry[] {
  const rd = (f: string) => csv(readFileSync(`${dir}/${f}`, "latin1")); const out: Entry[] = [], kind = new Map<string, boolean>();
  for (const [f, list] of [["sdn.csv", "US OFAC SDN"], ["cons_prim.csv", "US OFAC non-SDN"]] as const)
    for (const r of rd(f)) { const p = r[2] === "individual"; kind.set(r[0], p); out.push({ id: r[0], name: r[1], list, person: p, alias: false }); }
  for (const r of rd("alt.csv")) out.push({ id: r[0], name: r[3], list: "US OFAC SDN", person: kind.get(r[0]) ?? false, alias: true });
  return out;
}
export function loadUn(dir: string): Entry[] {
  const d = new XMLParser({ ignoreAttributes: true, isArray: n => ["INDIVIDUAL", "ENTITY", "INDIVIDUAL_ALIAS", "ENTITY_ALIAS"].includes(n) }).parse(readFileSync(`${dir}/consolidated.xml`, "utf8"));
  const L = d.CONSOLIDATED_LIST, out: Entry[] = []; const s = (x: unknown) => (x == null || typeof x === "object" ? "" : String(x).trim());
  for (const x of L.INDIVIDUALS.INDIVIDUAL) { const n = [x.FIRST_NAME, x.SECOND_NAME, x.THIRD_NAME, x.FOURTH_NAME].map(s).filter(Boolean).join(" ");
    out.push({ id: s(x.REFERENCE_NUMBER), name: n, list: "UN Security Council", person: true, alias: false });
    for (const a of x.INDIVIDUAL_ALIAS ?? []) if (s(a.ALIAS_NAME)) out.push({ id: s(x.REFERENCE_NUMBER), name: s(a.ALIAS_NAME), list: "UN Security Council", person: true, alias: true }); }
  for (const x of L.ENTITIES.ENTITY) { out.push({ id: s(x.REFERENCE_NUMBER), name: s(x.FIRST_NAME), list: "UN Security Council", person: false, alias: false });
    for (const a of x.ENTITY_ALIAS ?? []) if (s(a.ALIAS_NAME)) out.push({ id: s(x.REFERENCE_NUMBER), name: s(a.ALIAS_NAME), list: "UN Security Council", person: false, alias: true }); }
  return out;
}

const SYL = ["qui", "ven", "tor", "bex", "lum", "dra", "fen", "mox", "pel", "zir", "hob", "wex", "tam", "gri"];
export function sanctionsCheck(entries: Entry[], asOf: string, normaliser: (s: string) => string = key, fuzzy = true): Check<string, Hit> {
  const exact = new Map<string, Entry[]>(), tok = new Map<string, Set<number>>();
  const keys = entries.map(e => normaliser(e.name));
  entries.forEach((e, i) => { for (const k of new Set(fuzzy ? [keys[i], squash(e.name), squash(swap(e.name))] : [keys[i]])) (exact.get(k) ?? exact.set(k, []).get(k)!).push(e);
    for (const w of new Set(keys[i].split(" "))) if (w.length > 3) (tok.get(w) ?? tok.set(w, new Set()).get(w)!).add(i); });
  const primary = entries.filter(e => !e.alias && e.name.length > 5).map(e => ({ ...e, k: key(e.name), last: norm(e.name).at(-1) ?? "" }));
  const hit = (e: Entry, score: number): Hit => ({ list: e.list, listed_name: e.name, entry_id: e.id, score: +score.toFixed(3) });
  return {
    source: "US, UN sanctions lists", asOf: async () => asOf,
    async lookup(q) {
      const k = normaliser(q); if (!k) return [];
      const ex = exact.get(k) ?? (fuzzy ? exact.get(squash(q)) ?? exact.get(squash(swap(q))) : undefined); if (ex) return ex.slice(0, 10).map(e => hit(e, 1));
      const words = k.split(" "); if (!fuzzy || words.length < 2) return [];
      const cand = new Map<number, number>();
      for (const w of words) for (const i of tok.get(w) ?? []) cand.set(i, (cand.get(i) ?? 0) + 1);
      return [...cand.keys()].map(i => ({ i, s: Math.min(jw(k, keys[i]), 1) * (keys[i].split(" ").length === words.length ? 1 : 0.95) }))
        .filter(x => x.s >= 0.955).sort((a, b) => b.s - a.s).slice(0, 5).map(x => hit(entries[x.i], x.s));
    },
    async plant(q, n, seed) {
      const st = styleOf(q), qk = key(q), last = norm(q).at(-1) ?? "", r = rng(seed);
      const looksCompany = /^(doo|llc|ltd|inc|corp|co|gmbh|sa|srl|sarl|jsc|fze|fzco|plc|bv|nv|ag|as|kft)$/.test(last);
      let pool = primary.filter(e => e.k !== qk && (looksCompany ? !e.person && e.last === last : true));
      if (pool.length < n) pool = primary.filter(e => e.k !== qk && e.person === !looksCompany);
      // One control per way this query could be missed: a listed name that has the mark the query lacks.
      const marks: [boolean, RegExp][] = [[st.dotted, /\p{L}\.(\s?\p{L}\.)+/u], [st.comma, /^[^,]+,\s*\S/], [st.accents, /[^\x00-\x7f]/], [/[-'’]/.test(q), /[-'’]/]];
      const out: string[] = [], take = (p: typeof pool) => { const e = p[Math.floor(r() * p.length)]; pool = pool.filter(x => x !== e); out.push(restyle(e.name, st)); };
      for (const [has, re] of marks) if (!has && out.length < n) { const p = pool.filter(e => re.test(e.name)); if (p.length) take(p); }
      while (out.length < n && pool.length) take(pool);
      return out;
    },
    async dud(q, seed) { const r = rng(seed ^ 0xdeadbeef), w = () => Array.from({ length: 3 }, () => SYL[Math.floor(r() * SYL.length)]).join("");
      return restyle(`${w()} ${w()}`, styleOf(q)); },
  };
}
