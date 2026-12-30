// Proves the packages controls live: in npm and PyPI, a clean package version gets 0 only after 3 versions known to carry
// advisories were found the same way. Then breaks the lookup on purpose.   npx tsx test/run-packages.ts
import { withAlibi } from "../src/alibi.js"; import { packagesCheck } from "../src/miners/packages.js";
let bad = 0; const check = packagesCheck();
for (const p of [{ eco: "npm" as const, name: "is-odd", version: "3.0.1" }, { eco: "npm" as const, name: "ms", version: "2.1.3" }, { eco: "PyPI" as const, name: "tomli", version: "2.0.1" }, { eco: "PyPI" as const, name: "click", version: "8.1.7" }]) {
  const v = await withAlibi(check, p), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${p.eco} ${p.name}@${p.version} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms controls: ${v.alibi.controls.join(" ")}${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...check, lookup: async () => [] }, p); if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL broken lookup answered ${broken.status}`); }
}
console.log(bad ? `${bad} FAILED` : "4 of 4 clean versions answered 0 with 3 of 3 controls caught and the harmless control ignored; 4 broken lookups refused");
process.exit(bad ? 1 : 0);
