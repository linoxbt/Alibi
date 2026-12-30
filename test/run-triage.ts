// Proves the triage controls live: for 3 years, a CVE number that was never assigned comes back clear only after 3 of 3 controls
// (CVEs on CISA's exploited list) were scored by NVD, and all 3 are on the loaded exploited list. Then breaks the lookup on purpose.
//   npx tsx test/run-triage.ts
import { withAlibi } from "../src/alibi.js"; import { cveCheck } from "../src/miners/cve.js"; import { lists, refresh } from "../src/miners/threat.js";
const kept = await refresh(); if (kept.length) console.log("lists kept:", kept.join("; "));
console.log(`CISA exploited list: ${lists.kev.size} CVEs`);
const cve = cveCheck(fetch, { wait: 120_000, fresh: 6 * 3600_000 }); let bad = 0;
for (const y of ["2018", "2022", "2025"]) {
  const id = `CVE-${y}-9999993`, v = await withAlibi(cve, id), onKev = v.alibi.controls.filter(x => lists.kev.has(x)).length;
  const ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored && onKev === 3; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${id} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} controls on the exploited list ${onKev}/3 ${v.alibi.controls.join(" ")}${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...cve, lookup: async () => [] }, id);
  if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL ${y}: a lookup that finds nothing answered ${broken.status}`); }
}
console.log(bad ? `${bad} FAILED` : "3 of 3 years: never-assigned CVE clear, 3 of 3 controls scored and on the exploited list, harmless control ignored; 3 broken lookups refused");
process.exit(bad ? 1 : 0);
