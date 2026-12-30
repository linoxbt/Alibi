// Proves the hash controls live, through both resolvers: for MD5, SHA-1 and SHA-256, a random hash comes back clear only after
// 3 of 3 known malware hashes of the same form were found and the harmless control was not. Then breaks the lookup on purpose.
//   npx tsx test/run-hash.ts
import { withAlibi } from "../src/alibi.js"; import { CONTROLS, hashCheck } from "../src/miners/hash.js";
const rand = (n: number) => [...crypto.getRandomValues(new Uint8Array(n / 2))].map(b => b.toString(16).padStart(2, "0")).join("");
let bad = 0;
for (const c of CONTROLS) for (const f of ["md5", "sha1", "sha256"] as const) {
  const hits = await hashCheck().lookup(c[f]); console.log(`${hits.length ? "ok  " : "FAIL"} control ${c.name} ${f} ${c[f]} ${hits.length ? `${hits[0].detection_pct}% last seen ${hits[0].last_seen.slice(0, 10)}` : "not listed"}`); if (!hits.length) bad++; }
for (const resolver of ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"]) for (const n of [32, 40, 64]) {
  const check = hashCheck(resolver), v = await withAlibi(check, rand(n)), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${new URL(resolver).host.padEnd(20)} ${n} hex: ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...check, lookup: async () => [] }, rand(n)); if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL broken lookup answered ${broken.status}`); }
}
console.log(bad ? `${bad} FAILED` : "12 of 12 control hashes listed; 6 of 6 random hashes clear with 3 of 3 controls caught and the harmless control ignored; 6 broken lookups refused");
process.exit(bad ? 1 : 0);
