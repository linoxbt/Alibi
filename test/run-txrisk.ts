// Controls run for alibi-txrisk against the OFAC file in data/: every listed crypto address must be found, an unlisted address of each kind
// must come back clear with 3 of 3 controls caught, a broken list must be refused, and the nodes must give the parties of real transactions.
//   node scripts/fetch-lists.mjs && npx tsx test/run-txrisk.ts
import { withAlibi } from "../src/alibi.js"; import { rpc } from "../src/miners/tx.js";
import { kindOf, loadListed, resolveBtc, resolveEvm, txriskCheck } from "../src/miners/txrisk.js";
const listed = loadListed("data"), c = txriskCheck(() => listed, () => "data/sdn.csv");
const kinds = listed.reduce((m, x) => (m[kindOf(x.address)] = (m[kindOf(x.address)] ?? 0) + 1, m), {} as Record<string, number>);
console.log(`${listed.length} listed addresses: ${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(", ")}`);
let missed = 0; for (const x of listed) if (!(await c.lookup([x.address])).length) { missed++; console.log(`MISS ${x.address}`); }
// The same addresses written in upper case where case does not matter must still be found.
let missedUpper = 0; const evm = listed.filter(x => kindOf(x.address) === "evm"); for (const x of evm) if (!(await c.lookup([x.address.toUpperCase().replace(/^0X/, "0x")])).length) missedUpper++;
console.log(`${listed.length - missed} of ${listed.length} listed addresses found; ${evm.length - missedUpper} of ${evm.length} EVM addresses found in upper case`);
const hex = (n: number) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const b58 = (n: number) => Array.from({ length: n }, () => "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"[Math.floor(Math.random() * 58)]).join("");
let bad = 0; const free = [["0x" + hex(40)], ["0x" + hex(40), "0x" + hex(40), "0x" + hex(40)], ["T" + b58(33)], ["bc1q" + hex(38)], ["1" + b58(33)]];
for (const q of free) { const v = await withAlibi(c, q), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored;
  if (!ok) bad++; console.log(`${ok ? "ok  " : "BAD "} ${q.join(",").slice(0, 60).padEnd(60)} ${v.status} ${v.alibi.caught}/3 dud_ignored=${v.alibi.dud_ignored} controls ${v.alibi.controls.map(x => x.slice(0, 60)).join(" | ")}`); }
let refused = 0; for (const broken of [() => { throw new Error("the OFAC file is out of date"); }, () => []]) {
  const v = await withAlibi(txriskCheck(broken as () => never[], () => null), ["0x" + hex(40)]); if (v.status === "cannot_clear") refused++; console.log(`${v.status === "cannot_clear" ? "ok  " : "BAD "} broken list: ${v.status}`); }
const block = await rpc<{ transactions: string[] }>("https://ethereum-rpc.publicnode.com", "eth_getBlockByNumber", ["latest", false]);
const e = await resolveEvm("ethereum", block.transactions[3]);
const bh = await (await fetch("https://bitcoin-rpc.publicnode.com", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method: "getbestblockhash", params: [] }) })).json() as { result: string };
const bb = await (await fetch("https://bitcoin-rpc.publicnode.com", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method: "getblock", params: [bh.result, 1] }) })).json() as { result: { tx: string[] } };
const b = await resolveBtc(bb.result.tx[2]);
const nodes = (e?.parties.length ?? 0) >= 2 && (b?.parties.length ?? 0) >= 2;
console.log(`${nodes ? "ok  " : "BAD "} ethereum ${block.transactions[3]}: ${e?.parties.length} parties; bitcoin ${bb.result.tx[2]}: ${b?.parties.length} parties`);
console.log(`\n${listed.length - missed} of ${listed.length} listed found; ${free.length - bad} of ${free.length} unlisted sets clear with 3 of 3 controls caught; ${refused} of 2 broken lists refused; nodes ${nodes ? "gave" : "did not give"} parties`);
process.exit(missed === 0 && missedUpper === 0 && bad === 0 && refused === 2 && nodes ? 0 : 1);
