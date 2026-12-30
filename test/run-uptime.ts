// Proves the uptime controls: 5 names that do not exist come back down only after 3 of 3 sites that are up answered at the same
// moment and the made-up .invalid name did not. Then breaks the lookup on purpose.   npx tsx test/run-uptime.ts
import { withAlibi } from "../src/alibi.js"; import { uptimeCheck } from "../src/miners/uptime.js";
let bad = 0; const check = uptimeCheck();
for (const t of ["https://alibi-gone-1.example.invalid/", "https://nothing-here.test/", "http://closed.alibi-test.invalid:8080/", "https://zzq-not-a-site.invalid/health", "https://alibi-none.invalid/"]) {
  const v = await withAlibi(check, t), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${t.padEnd(42)} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms controls ${v.alibi.controls.join(" ")}${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...check, lookup: async () => [] }, t); if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL broken lookup answered ${broken.status}`); }
}
console.log(bad ? `${bad} FAILED` : "5 of 5 missing names down with 3 of 3 up sites reached and the made-up name ignored; 5 broken lookups refused");
process.exit(bad ? 1 : 0);
