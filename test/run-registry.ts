// Proves the registry controls live: in 6 places, a made-up company comes back not found only after 3 active companies picked from
// the same register and country were found by their exact names. Then breaks the lookup on purpose.   npx tsx test/run-registry.ts
import { withAlibi } from "../src/alibi.js"; import { registryCheck, whereOf } from "../src/miners/registry.js";
let bad = 0;
for (const [place, name] of [["Norway", "Pellmoor Ceramics AS 1907"], ["Germany", "Varnholt Freight GmbH 77"], ["United Kingdom", "Brackenwyn Audio Ltd 512"], ["France", "Ostrevane Textiles SA 33"], ["Delaware", "Tessaline Lumber Inc 908"], ["Japan", "Quillfern Optics KK 41"]]) {
  const check = registryCheck(whereOf(place)!), v = await withAlibi(check, name), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${place.padEnd(15)} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms controls: ${v.alibi.controls.join(" | ")}${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...check, lookup: async () => [] }, name); if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL broken lookup answered ${broken.status}`); }
  await new Promise(r => setTimeout(r, 1000));
}
console.log(bad ? `${bad} FAILED` : "6 of 6 places: made-up company not found with 3 of 3 controls caught and the harmless control ignored; 6 broken lookups refused");
process.exit(bad ? 1 : 0);
