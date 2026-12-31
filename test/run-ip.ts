// Controls run for alibi-ip against the live lists: clean public addresses must come back clear with 3 of 3 controls caught
// (an IPsum address, an address inside a DROP block, a Tor exit) and the dud ignored; broken lists must be refused.
// blocklist.de is read by the same lookup since 31 December, so an empty copy of it must be refused too.  npx tsx test/run-ip.ts
import { withAlibi } from "../src/alibi.js"; import { drop, ipCheck, refreshDrop } from "../src/miners/ip.js"; import { lists, refresh } from "../src/miners/threat.js"; import { attacks, refreshAttacks } from "../src/miners/ipinfo.js";
console.log("list problems:", [...await refresh(), ...await refreshDrop(), ...await refreshAttacks()].join("; ") || "none");
console.log(`IPsum ${lists.ipsum.size} addresses, DROP ${drop.v4.length} IPv4 and ${drop.v6.length} IPv6 blocks, Tor ${lists.tor.size} exits, blocklist.de ${attacks.byIp.size} addresses`);
let bad = 0; const qs = ["1.0.0.1", "9.9.9.10", "149.112.112.112", "2606:4700:4700::1111", "2001:4860:4860::8844"];
for (const q of qs) { const v = await withAlibi(ipCheck(), q), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${q.padEnd(22)} ${v.status} ${v.alibi.caught}/3 dud_ignored=${v.alibi.dud_ignored} controls ${v.alibi.controls.join(", ")}`); }
let refused = 0; const keep = { ipsum: lists.ipsum, tor: lists.tor, v4: drop.v4, bd: attacks.byIp };
for (const [name, br] of [["IPsum empty", () => { lists.ipsum = new Map(); }], ["DROP empty", () => { drop.v4 = []; }], ["blocklist.de empty", () => { attacks.byIp = new Map(); }], ["lookup sees nothing", null]] as const) {
  lists.ipsum = keep.ipsum; lists.tor = keep.tor; drop.v4 = keep.v4; attacks.byIp = keep.bd; if (br) br();
  const c = br ? ipCheck() : { ...ipCheck(), lookup: async () => [] }, v = await withAlibi(c, "1.0.0.1");
  if (v.status === "cannot_clear") refused++; console.log(`${v.status === "cannot_clear" ? "ok  " : "BAD "} broken (${name}): ${v.status}`); }
console.log(`\n${qs.length - bad} of ${qs.length} clean addresses cleared with 3 of 3 controls caught and the dud ignored; ${refused} of 4 broken lookups refused`);
process.exit(bad === 0 && refused === 4 ? 0 : 1);
