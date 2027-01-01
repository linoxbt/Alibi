import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { keyWords, matches, papersCheck, POOL, searchText, searchWords } from "../src/miners/papers.js";
// The fake index has no rate limit, so calls are not spaced.
const NOGAP = { fresh: 6 * 3600_000, gap: 0 };
const real = new Set(Object.values(POOL).flat().map(p => p.title));
const crossref = (titles: (q: string) => string[]) => (async (u: string) => {
  const q = new URL(u).searchParams.get("query.bibliographic") ?? "";
  return new Response(JSON.stringify({ message: { items: titles(q).map((t, i) => ({ DOI: `10.1/${i}`, title: [t], issued: { "date-parts": [[2020]] } })) } }), { status: 200 }); }) as unknown as typeof fetch;
// A fake index that, like the real one, returns something for any words: real titles when they match, weak hits otherwise.
const index = crossref(q => [...[...real].filter(t => searchWords(t) === q), "Rice yield in Asia", "Editing and gene flow", "An unrelated title about lakes"]);
test("key words drop common words and trim endings", () => expect(keyWords("What is known about CRISPR gene editing in rice plants?")).toEqual(["crispr", "gene", "edit", "rice", "plant"]));
test("a quoted title inside a citation is what is searched", () => expect(searchText('Smith J. (2019) "Deep residual learning for image recognition". CVPR.')).toBe("Deep residual learning for image recognition"));
test("a weak hit that shares one word does not count", () => { expect(matches("CRISPR gene editing in rice", "Rice yield in Asia")).toBe(false); expect(matches("CRISPR gene editing in rice", "Multiplex gene editing in rice with CRISPR-Cpf1")).toBe(true); });
test("a real title is found and a made-up one is clear", async () => {
  const t = [...real][0]; expect((await withAlibi(papersCheck(index, NOGAP), t)).status).toBe("found");
  const v = await withAlibi(papersCheck(index, NOGAP), "Walrus pumice tariffs in saffron igloo and mango"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("a source that returns only weak hits cannot clear anything", async () => {
  const weak = crossref(() => ["Rice yield in Asia", "Editing and gene flow"]);
  expect((await withAlibi(papersCheck(weak, NOGAP), "Walrus pumice tariffs in saffron igloo and mango")).status).toBe("cannot_clear"); });
test("both sources failing gives cannot_clear", async () => expect((await withAlibi(papersCheck((async () => { throw new Error("down"); }) as unknown as typeof fetch, NOGAP), "CRISPR gene editing in rice")).status).toBe("cannot_clear"));
test("the closest title comes first", async () => {
  const idx = crossref(() => ["Multiple butterflies recognition based on deep residual learning and image analysis", "Deep Residual Learning for Image Recognition", ...[...real].slice(0, 0)]);
  const c = papersCheck(idx, NOGAP); const h = await c.lookup("Deep Residual Learning for Image Recognition"); expect(h[0].papers[0].title).toBe("Deep Residual Learning for Image Recognition"); });

test("a topic asked as a question keeps only the topic's words", () => {
  expect(keyWords("what papers exist on long covid fatigue?")).toEqual(keyWords("long covid fatigue"));
  expect(keyWords("Are there any published articles regarding microplastics in rivers?")).toEqual(keyWords("microplastics in rivers"));
});
