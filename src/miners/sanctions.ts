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
/** UK FCDO list. Line 1 is the report date, headers are on line 2. Given names sit in Name 1 to 5, the surname or entity name in Name 6.
 *  Each designation repeats once per address, so rows are deduplicated. */
export function loadUk(dir: string): Entry[] {
  const [h, ...rows] = csv(readFileSync(`${dir}/uk.csv`, "utf8")), col = (n: string) => { const i = h.indexOf(n); if (i < 0) throw new Error(`UK list has no "${n}" column`); return i; };
  const id = col("Unique ID"), type = col("Name type"), kind = col("Designation Type"), parts = [1, 2, 3, 4, 5, 6].map(i => col(`Name ${i}`));
  const out: Entry[] = [], seen = new Set<string>();
  for (const r of rows) { const name = parts.map(i => r[i]).filter(Boolean).join(" ").replace(/\s+/g, " ").trim(); if (!name) continue;
    const alias = r[type].toLowerCase() !== "primary name", k = `${r[id]}|${name}|${alias}`; if (seen.has(k)) continue; seen.add(k);
    out.push({ id: r[id], name, list: "UK Sanctions List", person: r[kind] === "Individual", alias }); }
  return out;
}
/** EU consolidated financial sanctions list. Names are in `wholeName`; the first Latin-script name of each entity counts as its primary name. */
export function loadEu(dir: string): Entry[] {
  const d = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "", isArray: n => ["sanctionEntity", "nameAlias"].includes(n) }).parse(readFileSync(`${dir}/eu.xml`, "utf8"));
  const out: Entry[] = [];
  for (const x of d.export?.sanctionEntity ?? []) {
    const id = String(x.euReferenceNumber || x.logicalId), person = x.subjectType?.code === "person";
    type A = { wholeName?: unknown; lastName?: unknown; nameLanguage?: unknown };
    const clean = (a: A) => String(a.wholeName ?? "").replace(/\s+/g, " ").trim(), latin = (n: string) => /^[\p{Script=Latin}\p{N}\p{P}\p{S}\p{Zs}\p{M}]+$/u.test(n);
    const all: A[] = (x.nameAlias ?? []).filter((a: A) => clean(a)), names = [...new Set(all.map(clean))];
    // The file has no primary flag. Prefer an untagged or English Latin name; for a person, one with a surname field.
    const plain = (a: A) => ["", "EN"].includes(String(a.nameLanguage ?? "")) && latin(clean(a));
    const pick = all.find(a => plain(a) && (!person || String(a.lastName ?? "").trim())) ?? all.find(plain) ?? all.find(a => latin(clean(a))) ?? all[0];
    const primary = pick ? clean(pick) : "";
    for (const name of names) out.push({ id, name, list: "EU Financial Sanctions", person, alias: name !== primary });
  }
  return out;
}
/** Every list the miner reads, by file name, with the label used in replies. */
export const LISTS = [["sdn.csv", "US OFAC SDN"], ["cons_prim.csv", "US OFAC non-SDN"], ["consolidated.xml", "UN Security Council"], ["uk.csv", "UK Sanctions List"], ["eu.xml", "EU Financial Sanctions"]] as const;
export const loadAll = (dir: string) => [...loadOfac(dir), ...loadUn(dir), ...loadUk(dir), ...loadEu(dir)];

const SYL =["qui", "ven", "tor", "bex", "lum", "dra", "fen", "mox", "pel", "zir", "hob", "wex", "tam", "gri"];
export function sanctionsCheck(entries: Entry[], asOf: string, normaliser: (s: string) => string = key, fuzzy = true): Check<string, Hit> {
  const exact = new Map<string, Entry[]>(), tok = new Map<string, Set<number>>();
  const keys = entries.map(e => normaliser(e.name));
  entries.forEach((e, i) => { for (const k of new Set(fuzzy ? [keys[i], squash(e.name), squash(swap(e.name))] : [keys[i]])) (exact.get(k) ?? exact.set(k, []).get(k)!).push(e);
    for (const w of new Set(keys[i].split(" "))) if (w.length > 3) (tok.get(w) ?? tok.set(w, new Set()).get(w)!).add(i); });
  const primary = entries.filter(e => !e.alias && e.name.length > 5).map(e => ({ ...e, k: key(e.name), last: norm(e.name).at(-1) ?? "" }));
  const hit = (e: Entry, score: number): Hit => ({ list: e.list, listed_name: e.name, entry_id: e.id, score: +score.toFixed(3) });
  return {
    source: [...new Set(entries.map(e => e.list))].join(", "), asOf: async () => asOf,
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
