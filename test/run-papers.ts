// Proves the paper controls on live Crossref: every control title is found by its own words, and the 12 made-up titles
// match nothing. Then breaks the lookup on purpose.   npx tsx test/run-papers.ts
import { withAlibi } from "../src/alibi.js"; import { papersCheck, POOL } from "../src/miners/papers.js";
// A 20-second timeout: this run proves which papers Crossref has, not how fast it answers. Replies to questions keep 5 seconds.
const c = papersCheck(fetch, { fresh: 0, timeout: 20_000, wait: 60_000 }); let bad = 0;
const titles = Object.entries(POOL).flatMap(([d, ps]) => ps.map(p => ({ d, t: p.title })));
for (let i = 0; i < titles.length; i += 3) {
  const got = await Promise.all(titles.slice(i, i + 3).map(x => c.lookup(x.t).then(h => h.length ? `found (${h[0].papers.length} matching of ${h[0].checked})` : "NOT FOUND", e => `error: ${e.message}`)));
  titles.slice(i, i + 3).forEach((x, j) => { const ok = got[j].startsWith("found"); if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${x.d}s ${x.t.slice(0, 70)} -> ${got[j]}`); });
}
for (const d of (await import("../src/miners/papers.js")).MADE_UP) { const h = await c.lookup(d).then(h => h.length ? "MATCHED" : "clear", e => `error: ${e.message}`);
  if (h !== "clear") bad++; console.log(`${h === "clear" ? "ok  " : "FAIL"} made-up: ${d} -> ${h}`); }
const broken = await withAlibi({ ...c, lookup: async () => [] }, "CRISPR gene editing in rice");
console.log(`broken lookup that finds nothing: ${broken.status}`); if (broken.status !== "cannot_clear") bad++;
console.log(bad ? `${bad} FAILED` : `all ${titles.length} control titles found, all 12 made-up titles clear, broken lookup refused`);
process.exit(bad ? 1 : 0);
