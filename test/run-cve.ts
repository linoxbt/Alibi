// Proves the CVE controls on live NVD: every control has a CVSS v3 score and every made-up number (CVE-<year>-9999991) is absent.
// Goes at NVD's pace without a key (5 calls in 30 seconds), so it takes about 6 minutes.   npx tsx test/run-cve.ts
import { cveCheck, POOL } from "../src/miners/cve.js";
// A 15-second timeout: this run proves which CVEs NVD scores, not how fast NVD answers. Replies to questions keep the 5-second limit.
const c = cveCheck(fetch, { wait: 120_000, fresh: 0, timeout: 15_000 }); let bad = 0;
for (const [y, ids] of Object.entries(POOL)) {
  const got: (number | string)[] = []; for (const id of ids) got.push(await c.lookup(id).then(h => h[0]?.score ?? "none", e => `error: ${e.message}`));
  const dud = await c.lookup(`CVE-${y}-9999991`).then(h => h.length ? "SCORED" : c.info.get(`CVE-${y}-9999991`)?.exists ? "EXISTS" : "absent", e => `error: ${e.message}`);
  const ok = got.every(g => typeof g === "number") && dud === "absent"; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${y} ${ids.map((id, i) => `${id}=${got[i]}`).join(" ")} dud=${dud}`); }
console.log(bad ? `${bad} years FAILED` : `all ${Object.values(POOL).flat().length} controls scored, all ${Object.keys(POOL).length} made-up numbers absent`);
process.exit(bad ? 1 : 0);
