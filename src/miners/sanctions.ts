import { readFileSync } from "node:fs";
import { XMLParser } from "fast-xml-parser";
import { type Check, rng } from "../alibi.js";
import { key, norm, restyle, squash, styleOf, swap, jw, scriptOf, addrFormat, words } from "../names.js";

export type Entry = { id: string; name: string; list: string; person: boolean; alias: boolean; addr?: boolean };
/** how: "same" = the same name once spelling habits are removed. "within" = the listed name, word for word and in order, inside a longer
 *  question such as "Kim Jong Un, North Korea". "one_word_more" = every word of the question is in the listed name, which has one more word.
 *  "similar" = a close spelling. "same", "within", and "one_word_more" for a dropped middle name
 *  of a person count as a match. span = the number of words of the listed name. */
export type Hit = { list: string; listed_name: string; entry_id: string; score: number; how: "same" | "within" | "one_word_more" | "similar"; middle: boolean; person: boolean; span: number };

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
    for (const r of rd(f)) { const p = r[2] === "individual"; kind.set(r[0], p); out.push({ id: r[0], name: r[1], list, person: p, alias: false });
      // Wallet addresses sit in the remarks, written as "Digital Currency Address - ETH 0x...;".
      for (const [, a] of (r[11] ?? "").matchAll(/Digital Currency Address - [A-Za-z0-9]+ ([A-Za-z0-9]{20,})/g)) out.push({ id: r[0], name: a, list, person: false, alias: true, addr: true }); }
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
  const id = col("Unique ID"), type = col("Name type"), kind = col("Designation Type"), parts = [1, 2, 3, 4, 5, 6].map(i => col(`Name ${i}`)), script = h.indexOf("Name non-latin script");
  const out: Entry[] = [], seen = new Set<string>();
  for (const r of rows) { const name = parts.map(i => r[i]).filter(Boolean).join(" ").replace(/\s+/g, " ").trim(); if (!name) continue;
    const alias = r[type].toLowerCase() !== "primary name", k = `${r[id]}|${name}|${alias}`; if (seen.has(k)) continue; seen.add(k);
    out.push({ id: r[id], name, list: "UK Sanctions List", person: r[kind] === "Individual", alias });
    // The same name in its own script, such as Cyrillic or Arabic, counts as an alias.
    const ns = script >= 0 ? r[script]?.replace(/\s+/g, " ").trim() : ""; if (ns && !seen.has(`${r[id]}|${ns}`)) { seen.add(`${r[id]}|${ns}`); out.push({ id: r[id], name: ns, list: "UK Sanctions List", person: r[kind] === "Individual", alias: true }); } }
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

const SYL = ["qui", "ven", "tor", "bex", "lum", "dra", "fen", "mox", "pel", "zir", "hob", "wex", "tam", "gri"];
const HEX = "0123456789abcdef", B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const caps = (s: string, q: string) => q === q.toLowerCase() ? s.toLowerCase() : q === q.toUpperCase() ? s.toUpperCase() : s;

export function sanctionsCheck(entries: Entry[], asOf: string, normaliser: (s: string) => string = key, fuzzy = true): Check<string, Hit> {
  const exact = new Map<string, Entry[]>(), tok = new Map<string, Set<number>>(), every = new Map<string, number[]>();
  const keys = entries.map(e => normaliser(e.name)), toks = keys.map(k => k.split(" "));
  entries.forEach((e, i) => { for (const k of new Set(fuzzy && !e.addr ? [keys[i], squash(e.name), squash(swap(e.name))] : [keys[i]])) (exact.get(k) ?? exact.set(k, []).get(k)!).push(e);
    if (e.addr) return; for (const w of new Set(toks[i])) { if (w.length > 3) (tok.get(w) ?? tok.set(w, new Set()).get(w)!).add(i); (every.get(w) ?? every.set(w, []).get(w)!).push(i); } });
  type P = Entry & { k: string; last: string; n: number; script: string; w: string[] };
  const prep = (e: Entry): P => { const w = words(e.name); return { ...e, k: key(e.name), last: norm(e.name).at(-1) ?? "", n: norm(e.name).length, script: scriptOf(e.name), w }; };
  const primary = entries.filter(e => !e.alias && !e.addr && e.name.length > 5).map(prep);
  const named = entries.filter(e => !e.addr && scriptOf(e.name) !== "Latin" && scriptOf(e.name) !== "none").map(prep); // non-Latin names, aliases included
  const wallets = entries.filter(e => e.addr).map(prep);
  const hit = (e: Entry, score: number, how: Hit["how"], middle = false): Hit => ({ list: e.list, listed_name: e.name, entry_id: e.id, score: +score.toFixed(3), how, middle, person: e.person, span: norm(e.name).length });
  // Each listed name of two or more words in both word orders ("PETROV, Ivan" and "Ivan PETROV"), by its first word, to find it inside a
  // longer question. A one-word listed name inside a longer question ("General" in "General Motors Co") is left out: it matched 579 of 7,940
  // ordinary US-listed companies on 28 December.
  const start = new Map<string, [number, string[]][]>();
  if (fuzzy) entries.forEach((e, i) => { if (e.addr) return; const seen = new Set<string>();
    for (const w of [norm(e.name), norm(swap(e.name))]) { const j = w.join(" "); if (w.length < 2 || seen.has(j) || squash(j).length < 5) continue; seen.add(j);
      (start.get(w[0]) ?? start.set(w[0], []).get(w[0])!).push([i, w]); } });
  return {
    source: [...new Set(entries.map(e => e.list))].join(", "), asOf: async () => asOf,
    async lookup(q) {
      const k = normaliser(q); if (!k) return [];
      const ex = exact.get(k) ?? (fuzzy ? exact.get(squash(q)) ?? exact.get(squash(swap(q))) : undefined); if (ex) return ex.slice(0, 10).map(e => hit(e, 1, "same"));
      const qw = k.split(" "); if (!fuzzy || qw.length < 2) return [];
      // A listed name, word for word and in order, inside a longer question. Longest listed name first.
      const qo = norm(q), inside = new Map<number, number>();
      qo.forEach((w, p) => { for (const [i, t] of start.get(w) ?? []) if (t.length < qo.length && t.every((x, j) => qo[p + j] === x)) inside.set(i, Math.max(inside.get(i) ?? 0, t.length)); });
      if (inside.size) return [...inside].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([i]) => hit(entries[i], 0.95, "within"));
      // Every word of the question is in a listed name that has exactly one more word. Start from the rarest word.
      const seed = qw.map(w => every.get(w) ?? []).sort((a, b) => a.length - b.length)[0], sub: Hit[] = [];
      for (const i of seed) { const t = toks[i]; if (t.length !== qw.length + 1) continue; const rest = [...t]; let ok = true;
        for (const w of qw) { const j = rest.indexOf(w); if (j < 0) { ok = false; break; } rest.splice(j, 1); } if (!ok) continue;
        const order = norm(swap(entries[i].name)), at = order.indexOf(rest[0]); sub.push(hit(entries[i], 0.97, "one_word_more", at > 0 && at < order.length - 1)); }
      if (sub.length) return sub.sort((a, b) => Number(b.middle && b.person) - Number(a.middle && a.person)).slice(0, 10);
      const cand = new Map<number, number>();
      for (const w of qw) for (const i of tok.get(w) ?? []) cand.set(i, (cand.get(i) ?? 0) + 1);
      const close = [...cand.keys()].map(i => ({ i, s: Math.min(jw(k, keys[i]), 1) * (toks[i].length === qw.length ? 1 : 0.95) }))
        .filter(x => x.s >= 0.955).sort((a, b) => b.s - a.s).slice(0, 5).map(x => hit(entries[x.i], x.s, "similar"));
      return close;
    },
    async plant(q, n, seed) {
      const st = styleOf(q), qk = key(q), r = rng(seed), out: string[] = [];
      const pickFrom = (p: P[]) => { const e = p[Math.floor(r() * p.length)]; return e; };
      // A wallet address: listed addresses of the same format, in the question's letter case.
      const af = addrFormat(q); if (af) { let p = wallets.filter(e => addrFormat(e.name) === af && e.k !== qk);
        while (out.length < n && p.length) { const e = pickFrom(p); p = p.filter(x => x !== e); out.push(caps(e.name, q)); } return out; }
      const qs = scriptOf(q), qn = norm(q).length, last = norm(q).at(-1) ?? "";
      const looksCompany = /^(doo|llc|ltd|inc|corp|co|gmbh|sa|srl|sarl|jsc|fze|fzco|plc|bv|nv|ag|as|kft)$/.test(last);
      // Names in another script are only tested against listed names in that script.
      let pool = qs === "Latin" || qs === "none" ? primary.filter(e => e.k !== qk && e.script === "Latin" && (looksCompany ? !e.person && e.last === last : true)) : named.filter(e => e.script === qs && e.k !== qk);
      if (pool.length < n && (qs === "Latin" || qs === "none")) pool = primary.filter(e => e.k !== qk && e.script === "Latin" && e.person === !looksCompany);
      const take = (p: P[], f = (e: P) => restyle(e.name, st)) => { const e = pickFrom(p); pool = pool.filter(x => x !== e); out.push(f(e)); };
      // Words around the name ("Kim Jong Un, North Korea"). One control is a listed name put before or after the question's own words.
      if (qn >= 3 || /[,;:()?!]/.test(q)) { const p = pool.filter(e => e.n >= 2 && e.n <= 3 && !/,/.test(e.name) && squash(e.name).length >= 5);
        if (p.length) take(p, e => { const w = q.trim().split(/\s+/), at = r() < 0.5 ? 0 : w.length; w.splice(at, 0, restyle(e.name, { ...st, comma: false })); return w.join(" "); }); }
      // A short question may have left out a middle name. One control is a listed name with one middle word removed.
      if (qn >= 2 && qn <= 3) { const p = pool.filter(e => e.w.length === qn + 1 && e.n === qn + 1);
        if (p.length) take(p, e => { const w = [...e.w]; w.splice(1 + Math.floor(r() * (w.length - 2)), 1); return restyle(w.join(" "), { ...st, comma: false }); }); }
      // One control per other way this question could be missed: a listed name that has the mark the question lacks.
      const marks: [boolean, RegExp][] = [[st.dotted, /\p{L}\.(\s?\p{L}\.)+/u], [st.comma, /^[^,]+,\s*\S/], [st.accents, /[^\x00-\x7f]/], [/[-'’]/.test(q), /[-'’]/]];
      for (const [has, re] of marks) if (!has && out.length < n) { const p = pool.filter(e => re.test(e.name)); if (p.length) take(p); }
      while (out.length < n && pool.length) take(pool);
      return out;
    },
    async dud(q, seed) { const r = rng(seed ^ 0xdeadbeef), pick = (a: string) => a[Math.floor(r() * a.length)];
      const af = addrFormat(q); if (af === "evm") return caps("0x" + Array.from({ length: 40 }, () => pick(HEX)).join(""), q);
      if (af) return q[0] + Array.from({ length: q.length - 1 }, () => pick(B58)).join("");
      const qs = scriptOf(q);
      // In another script, the harmless input is the question's own letters shuffled within each word.
      if (qs !== "Latin" && qs !== "none") return q.split(/\s+/).map(w => [...w].map(c => ({ c, o: r() })).sort((a, b) => a.o - b.o).map(x => x.c).join("")).join(" ");
      const w = () => Array.from({ length: 3 }, () => SYL[Math.floor(r() * SYL.length)]).join("");
      return restyle(`${w()} ${w()}`, styleOf(q)); },
  };
}
