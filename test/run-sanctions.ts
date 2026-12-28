import { readFileSync } from "node:fs";
import { withAlibi } from "../src/alibi.js"; import { loadAll, sanctionsCheck } from "../src/miners/sanctions.js"; import { key, fold } from "../src/names.js";
const E = loadAll("data"); console.log("entries", E.length, ...["US", "UN", "UK", "EU"].flatMap(p => [p, E.filter(e => e.list.startsWith(p)).length]));
const good = sanctionsCheck(E, "2026-12-17"); const bad = sanctionsCheck(E, "2026-12-17", s => fold(s).trim(), false);
const t = Date.now();
for (const q of ["MERIDEIS D.O.O.", "MERIDEIS DOO", "palea doo", "Velinvestment d. o. o.", "ROBNA KUCA METAL DOO", "Quillfern Bakery Supplies Ltd", "Quillan Fernsby"]) {
  const v = await withAlibi(good, q); console.log(q.padEnd(32), v.status.padEnd(13), `${v.alibi.caught}/${v.alibi.planted}`, "dud", v.alibi.dud_ignored, v.hits[0]?.listed_name ?? "", v.alibi.ms + "ms"); }
console.log("--- same queries, matcher broken on purpose (exact text only)");
for (const q of ["MERIDEIS DOO", "Quillfern Bakery Supplies DOO", "quillfern bakery doo", "John Quillfern"]) { const v = await withAlibi(bad, q); console.log(q.padEnd(32), v.status.padEnd(13), `${v.alibi.caught}/${v.alibi.planted}`, v.why); }
// benign companies: false match rate
const bn = Object.values(JSON.parse(readFileSync("data/company_tickers.json", "utf8")) as Record<string, { title: string }>).map(x => x.title); const uniq = [...new Set(bn)];
const ccx: string[] = []; let near = 0; let f = 0, cc = 0, cl = 0; const ex: string[] = []; const t1 = Date.now();
for (const n of uniq) { const v = await withAlibi(good, n); if (v.status === "found" && v.hits[0].score < 1) near++; else if (v.status === "found") { f++; ex.push(`${n} -> ${v.hits[0].listed_name} (${v.hits[0].score})`); } else if (v.status === "clear") cl++; else { cc++; ccx.push(n + ' | ' + v.alibi.controls.join(' ; ')); } }
console.log("US-listed companies", uniq.length, "found", f, "clear", cl, "cannot_clear", cc, "avg ms", ((Date.now() - t1) / uniq.length).toFixed(2)); console.log("near", near); { const w: string[] = []; for (const n of uniq) { const h = await good.lookup(n); if (h[0]?.how === "within") w.push(`${n} -> ${h[0].listed_name} (${h[0].span} words)`); }
  console.log("US-listed companies that contain a listed name", w.length, "of which two words or more (counted as a match)", w.filter(x => !x.endsWith("(1 words)")).length); console.log(w.slice(0, 25).join("\n")); } console.log(ccx.slice(0, 6).join("\n")); console.log(ex.slice(0, 25).join("\n"));
// every primary entry restyled five ways
const P = E.filter(e => !e.alias && e.name.length > 5); const ways: Record<string, (s: string) => string> = {
  as_listed: s => s, no_dots: s => s.replace(/\./g, ""), lower: s => s.toLowerCase(), no_accents_commas: s => s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/,/g, " "), reversed: s => s.split(/[\s,]+/).reverse().join(" ") };
for (const [n, w] of Object.entries(ways)) { let m = 0; const mm: string[] = [], per = new Map<string, [number, number]>();
  for (const e of P) { const p = e.list.slice(0, 2), c = per.get(p) ?? [0, 0]; c[1]++; if ((await good.lookup(w(e.name))).length) c[0]++; else { m++; mm.push(e.name); } per.set(p, c); }
  console.log("recall", n, P.length - m, "/", P.length, [...per].map(([p, [a, b]]) => `${p} ${a}/${b}`).join(", "), mm.slice(0, 12)); }
// every listed person with three or more words, written without one middle word
{ const { words } = await import("../src/names.js"); const PP = P.filter(e => e.person && words(e.name).length >= 3); let m = 0, matched = 0; const mm: string[] = [];
  for (const e of PP) { const w = words(e.name); w.splice(1, 1); const h = await good.lookup(w.join(" ")); if (!h.length) { m++; mm.push(e.name); } else if (h[0].how === "same" || (h[0].middle && h[0].person)) matched++; }
  console.log("recall middle_word_dropped", PP.length - m, "/", PP.length, "counted as a match", matched, mm.slice(0, 8)); }
// every primary entry with words around it, the way a question may carry a place, a date or a question around the name
{ const frames = [(n: string) => `${n}, Russia`, (n: string) => `${n} (born 1970)`, (n: string) => `Is ${n} sanctioned?`]; const per: string[] = [];
  for (const [i, f] of frames.entries()) { let found = 0, matched = 0; const mm: string[] = [];
    for (const e of P) { const h = await good.lookup(f(e.name)); if (h.length) found++; else mm.push(e.name); if (h[0] && (h[0].how === "same" || (h[0].how === "within" && h[0].span >= 2))) matched++; }
    per.push(`frame ${i + 1} "${f("NAME")}": found ${found} / ${P.length}, counted as a match ${matched}, missed ${mm.slice(0, 6).join(" ; ")}`); }
  console.log("recall words_around"); console.log(per.join("\n")); }
