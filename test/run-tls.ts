// Runs the TLS check where it is started and prints what each control looks like. In a container that re-signs traffic,
// every certificate looks good, so every answer must be cannot_clear. On the real host, every broken host must show a problem
// and every good host none.   npx tsx test/run-tls.ts [expect-resigned]
import { withAlibi } from "../src/alibi.js"; import { BROKEN, GOOD, handshake, tlsCheck } from "../src/miners/tls.js";
const resigned = process.argv[2] === "expect-resigned"; let bad = 0;
for (const h of [...BROKEN, ...GOOD]) {
  const r = await handshake(h).then(x => `${x.problems.map(p => p.problem).join(", ") || "no problem"} | issuer ${x.info.issuer}`, e => `error: ${e.message}`);
  const want = BROKEN.includes(h) ? "a problem" : "no problem", ok = resigned || (BROKEN.includes(h) ? !r.startsWith("no problem") && !r.startsWith("error") : r.startsWith("no problem"));
  if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${h.padEnd(28)} wants ${want.padEnd(10)} -> ${r}`);
}
for (const q of ["github.com", "example.net", "expired.badssl.com"]) {
  const v = await withAlibi(tlsCheck(), q); const ok = resigned ? v.status === "cannot_clear" : v.status === (q.includes("badssl") ? "found" : "clear");
  if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} question ${q}: ${v.status}, ${v.alibi.caught} of ${v.alibi.planted} known-bad caught${v.status === "cannot_clear" ? ` (${v.why})` : ""}`);
}
console.log(bad ? `${bad} FAILED` : resigned ? "every answer was cannot_clear, as it must be on a network that re-signs certificates" : "every broken host showed a problem, every good host none, and the three questions were right");
process.exit(bad ? 1 : 0);
