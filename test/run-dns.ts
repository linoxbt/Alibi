// Proves the DNS controls on both resolvers: every known name has its record type today, and the made-up name has none.
// Then breaks the lookup on purpose (it reads the wrong record type) and shows the miner refuses to clear.
//   npx tsx test/run-dns.ts
import { withAlibi } from "../src/alibi.js"; import { dnsCheck, KNOWN, TYPE_CODE } from "../src/miners/dns.js";
let bad = 0;
for (const resolver of ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"]) {
  const c = dnsCheck(resolver); console.log("resolver", resolver);
  for (const [type, names] of Object.entries(KNOWN)) {
    const got = await Promise.all(names.map(name => c.lookup({ name, type }).then(h => h.length, () => -1))), dud = await c.lookup(await c.dud({ name: "x", type }, 7));
    const ok = got.every(n => n > 0) && dud.length === 0; if (!ok) bad++;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${type.padEnd(5)} controls ${names.map((n, i) => `${n}=${got[i]}`).join(" ")}  dud=${dud.length}`); }
}
// A lookup that asks for the wrong record type: it finds nothing, so every control is missed.
const real = dnsCheck(), wrong = { ...real, lookup: (q: { name: string; type: string }) => real.lookup({ ...q, type: q.type === "TXT" ? "A" : "TXT" }).then(h => h.filter(() => false)) };
for (const [name, type] of [["example.com", "A"], ["gmail.com", "MX"], ["nothing-here-alibi.invalid", "A"]] as const) {
  const v = await withAlibi(wrong, { name, type }); if (v.status !== "cannot_clear") bad++;
  console.log(`broken lookup: ${name} ${type} -> ${v.status}, caught ${v.alibi.caught} of ${v.alibi.planted}`); }
console.log(Object.keys(TYPE_CODE).length, "record types,", bad ? `${bad} FAILED` : "all controls caught, dud ignored, broken lookup refused");
process.exit(bad ? 1 : 0);
