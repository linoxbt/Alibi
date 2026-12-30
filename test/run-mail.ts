// Proves the mail controls live: for each record type, a domain that does not exist has no record only after 3 domains known to
// publish that record were found the same way. Then breaks the lookup on purpose.   npx tsx test/run-mail.ts
import { withAlibi } from "../src/alibi.js"; import { MAIL_TYPES, mailCheck } from "../src/miners/mail.js";
let bad = 0; const check = mailCheck();
for (const type of MAIL_TYPES) {
  const q = { domain: `alibi-run-${type.toLowerCase()}-${Date.now() % 100000}.invalid`, type }, v = await withAlibi(check, q), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${type.padEnd(8)} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms controls: ${v.alibi.controls.join(" ")}${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...check, lookup: async () => [] }, q); if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL broken lookup answered ${broken.status}`); }
}
console.log(bad ? `${bad} FAILED` : `${MAIL_TYPES.length} of ${MAIL_TYPES.length} record types: missing domain has no record with 3 of 3 controls caught and the harmless control ignored; broken lookups refused`);
process.exit(bad ? 1 : 0);
