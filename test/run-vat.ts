// Controls run for alibi-vat against the live registers: for each country, a number not held by anyone (valid check digit) must come
// back clear with 3 of 3 controls caught, and a broken lookup must be refused.   npx tsx test/run-vat.ts
import { withAlibi } from "../src/alibi.js"; import { fiCheck, noCheck, vatCheck } from "../src/miners/vat.js";
const free = (cc: "FI" | "NO") => { for (let n = 0; ; n++) { const body = cc === "FI" ? String(3990000 + Math.floor(Math.random() * 9999)) : String(80000000 + Math.floor(Math.random() * 99999)), c = (cc === "FI" ? fiCheck : noCheck)(body);
  if (c !== null) return cc === "FI" ? `FI${body}${c}` : `NO${body}${c}MVA`; } };
let bad = 0;
for (const cc of ["FI", "NO"] as const) for (const q of [free(cc), free(cc)]) {
  const v = await withAlibi(vatCheck(cc).check, q), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored;
  if (!ok) bad++; console.log(`${ok ? "ok  " : "BAD "} ${q.padEnd(16)} ${v.status} ${v.alibi.caught}/3 dud_ignored=${v.alibi.dud_ignored} controls ${v.alibi.controls.join(" ")} ${v.alibi.ms} ms | ${v.why.slice(0, 90)}`); }
const real = globalThis.fetch; let refused = 0;
for (const [cc, q] of [["FI", "FI01120389"], ["NO", "NO923609016MVA"]] as const) for (const mode of ["503", "throw", "empty"]) {
  globalThis.fetch = (async () => { if (mode === "throw") throw new Error("network down"); return mode === "503" ? new Response("x", { status: 503 }) : new Response("{}", { status: 200 }); }) as typeof fetch;
  const v = await withAlibi(vatCheck(cc).check, q); if (v.status === "cannot_clear") refused++; console.log(`${v.status === "cannot_clear" ? "ok  " : "BAD "} broken (${mode}) ${q}: ${v.status}`); }
globalThis.fetch = real;
console.log(`\n${4 - bad} of 4 unheld numbers clear with 3 of 3 controls caught and the harmless control ignored; ${refused} of 6 broken lookups refused`);
process.exit(bad === 0 && refused === 6 ? 0 : 1);
