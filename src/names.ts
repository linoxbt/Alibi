/** Name handling for list screening: one normaliser, one style copier. */
const FORMS: Record<string, string> = { "limited": "ltd", "ltd": "ltd", "incorporated": "inc", "inc": "inc", "corporation": "corp", "corp": "corp",
  "company": "co", "co": "co", "doo": "doo", "ooo": "llc", "llc": "llc", "gmbh": "gmbh", "sa": "sa", "srl": "srl", "sarl": "sarl", "jsc": "jsc", "ojsc": "jsc", "pjsc": "jsc", "ao": "jsc", "oao": "jsc", "zao": "jsc", "fze": "fze", "fzco": "fzco", "fzc": "fzco", "plc": "plc", "bv": "bv", "nv": "nv", "ag": "ag", "as": "as", "kft": "kft", "pte": "pte", "pvt": "pvt", "private": "pvt" };
const EXTRA: Record<string, string> = { "ø": "o", "đ": "d", "ð": "d", "ł": "l", "ß": "ss", "æ": "ae", "œ": "oe", "ı": "i", "þ": "th" };

export function fold(s: string) {
  return s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[øđðłßæœıþ]/g, c => EXTRA[c]);
}
/** "D.O.O.", "d. o. o." and "DOO" all become "doo"; word order stops mattering. */
export function norm(s: string) {
  const t = fold(s)
    .replace(/\b(\p{L})\.\s*(?=\p{L}\b)/gu, "$1").replace(/(?<=\b\p{L}{2,5})\.(?=\s|$|,)/gu, "")
    .replace(/&/g, " and ").replace(/[’'`]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return t.split(" ").filter(Boolean).map(w => FORMS[w] ?? w);
}
export const key = (s: string) => [...norm(s)].sort().join(" ");

/** Same letters in the same order, nothing else. Catches "S.A.DE C.V." against "SADE CV". */
export const squash = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, "");
export const swap = (s: string) => { const [a, ...b] = s.split(","); return b.length ? `${b.join(" ")} ${a}` : s; };

export type Style = { caps: "upper" | "lower" | "mixed"; dotted: boolean; comma: boolean; accents: boolean };
export function styleOf(s: string): Style {
  return { caps: s === s.toUpperCase() ? "upper" : s === s.toLowerCase() ? "lower" : "mixed",
    dotted: /\p{L}\.(\s?\p{L}\.)+/u.test(s), comma: /^[^,]+,\s*\S/.test(s), accents: /\p{M}/u.test(s.normalize("NFKD")) };
}
const title = (s: string) => s.toLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
/** Rewrite a listed name so it has the same habits as the query. */
export function restyle(listed: string, st: Style) {
  let s = listed;
  if (!st.dotted) s = s.replace(/\b(\p{L})\.(?=\s?\p{L}\.)/gu, "$1").replace(/(?<=\b\p{L}{2,6})\.(?=\s|$|,)/gu, "").replace(/(\p{L})\.(?=$|\s|,)/gu, "$1");
  if (!st.comma && /^[^,]+,\s*\S/.test(s) && !/\b(ltd|inc|llc|co|corp|limited)\b\.?$/i.test(s)) { const [a, ...b] = s.split(","); s = `${b.join(",").trim()} ${a.trim()}`; }
  if (!st.accents) s = s.normalize("NFKD").replace(/\p{M}/gu, "");
  return st.caps === "upper" ? s.toUpperCase() : st.caps === "lower" ? s.toLowerCase() : title(s);
}
/** Jaro-Winkler, for near spellings. */
export function jw(a: string, b: string) {
  if (a === b) return 1; const w = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const A = new Array(a.length).fill(false), B = new Array(b.length).fill(false); let m = 0;
  for (let i = 0; i < a.length; i++) for (let j = Math.max(0, i - w); j < Math.min(b.length, i + w + 1); j++)
    if (!B[j] && a[i] === b[j]) { A[i] = B[j] = true; m++; break; }
  if (!m) return 0; let t = 0, k = 0;
  for (let i = 0; i < a.length; i++) if (A[i]) { while (!B[k]) k++; if (a[i] !== b[k]) t++; k++; }
  const j = (m / a.length + m / b.length + (m - t / 2) / m) / 3; let p = 0; while (p < 4 && a[p] === b[p]) p++;
  return j + p * 0.1 * (1 - j);
}
