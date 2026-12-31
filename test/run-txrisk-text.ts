// Controls run for the description part of alibi-txrisk: ordinary payment descriptions must come back clear with 3 of 3 planted red
// flags caught and the plain dud ignored, and a broken rule reader must be refused.  npx tsx test/run-txrisk-text.ts
import { withAlibi } from "../src/alibi.js"; import { RULES, textCheck } from "../src/miners/txrisk.js";
const qs = ["Paid the water bill for the office.", "Transfer to my savings account at the same bank.", "School fees for the spring term.", "Bought groceries at the market on Saturday.", "Paid a plumber for fixing the kitchen sink.", "Membership dues for the tennis club.", "Sent money to my sister for her birthday.", "Paid for a train ticket to Leeds."];
let bad = 0;
for (const q of qs) { const v = await withAlibi(textCheck(), q), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${q.padEnd(48)} ${v.status} ${v.alibi.caught}/3 dud_ignored=${v.alibi.dud_ignored}`); }
let refused = 0;
for (const [name, lookup] of [["reader finds nothing", async () => []], ["reader throws", async () => { throw new Error("rules not loaded"); }]] as const) {
  const v = await withAlibi({ ...textCheck(), lookup }, qs[0]); if (v.status === "cannot_clear") refused++; console.log(`${v.status === "cannot_clear" ? "ok  " : "BAD "} broken (${name}): ${v.status}`); }
console.log(`\n${RULES.length} rules. ${qs.length - bad} of ${qs.length} ordinary descriptions cleared with 3 of 3 planted red flags caught and the dud ignored; ${refused} of 2 broken readers refused`);
process.exit(bad === 0 && refused === 2 ? 0 : 1);
