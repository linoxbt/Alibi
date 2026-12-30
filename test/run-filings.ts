// Proves the filings controls live: in 5 periods, a made-up company has 0 documents only after 3 document titles from the same
// period were found by the same phrase search. Then breaks the lookup on purpose.   npx tsx test/run-filings.ts
import { withAlibi } from "../src/alibi.js"; import { filingsCheck, periodOf } from "../src/miners/filings.js";
let bad = 0;
for (const [period, name] of [["last 12 months", "Pellmoor Ceramics Group 4410"], ["2026-Q2", "Varnholt Freight Holdings 87"], ["2025", "Brackenwyn Audio Systems 3"], ["2026-03", "Ostrevane Lumber Partners 51"], ["last 30 days", "Tessaline Optics Works 902"]]) {
  const check = filingsCheck(periodOf(period)!), v = await withAlibi(check, name), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${period.padEnd(15)} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms controls: ${v.alibi.controls.map(x => x.slice(0, 50)).join(" | ")}${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...check, lookup: async () => [] }, name); if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL broken lookup answered ${broken.status}`); }
}
console.log(bad ? `${bad} FAILED` : "5 of 5 periods: made-up company has 0 documents with 3 of 3 controls caught and the harmless control ignored; 5 broken lookups refused");
process.exit(bad ? 1 : 0);
