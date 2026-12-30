// Controls run for alibi-transfer against live nodes: on each chain, a false claim about a real transaction and a hash nobody made must
// come back "not confirmed" with 3 of 3 real transfers caught and the doctored one refused; a broken node must be refused.  npx tsx test/run-transfer.ts
import { withAlibi } from "../src/alibi.js"; import { rpc, TX_CHAINS } from "../src/miners/tx.js"; import { btcTransferCheck, transferCheck } from "../src/miners/transfer.js";
const hex = (n: number) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
let bad = 0, n = 0;
for (const chain of ["ethereum", "base", "bnb"]) { const url = (TX_CHAINS[chain].history ?? TX_CHAINS[chain].rpc)[0];
  const b = await rpc<{ transactions: string[] }>(url, "eth_getBlockByNumber", ["latest", false]), real = b.transactions[2].toLowerCase();
  for (const q of [{ hash: real, to: "0x" + hex(40), amount: "123.45" }, { hash: "0x" + hex(64) }]) { const v = await withAlibi(transferCheck(chain, url), q); n++;
    const ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "BAD "} ${chain.padEnd(9)} ${q.amount ? "false claim on a real tx" : "hash nobody made     "} ${v.status} ${v.alibi.caught}/3 dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms controls ${v.alibi.controls.map(c => c.slice(0, 90)).join(" | ")}`); } }
{ const url = TX_CHAINS.bitcoin.rpc[0], q = { hash: hex(64), to: "bc1q" + hex(38), amount: "0.5" }, v = await withAlibi(btcTransferCheck(url), q); n++;
  const ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} bitcoin   hash nobody made      ${v.status} ${v.alibi.caught}/3 dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms`); }
const real = globalThis.fetch; let refused = 0;
for (const mode of ["503", "throw"]) { globalThis.fetch = (async () => { if (mode === "throw") throw new Error("network down"); return new Response("x", { status: 503 }); }) as typeof fetch;
  for (const v of [await withAlibi(transferCheck("ethereum", "https://ethereum-rpc.publicnode.com"), { hash: "0x" + hex(64), amount: "1" }), await withAlibi(btcTransferCheck(TX_CHAINS.bitcoin.rpc[0]), { hash: hex(64) })]) {
    if (v.status === "cannot_clear") refused++; console.log(`${v.status === "cannot_clear" ? "ok  " : "BAD "} broken (${mode}): ${v.status}`); } }
globalThis.fetch = real;
console.log(`\n${n - bad} of ${n} false claims answered "not confirmed" with 3 of 3 real transfers caught and the doctored one refused; ${refused} of 4 broken lookups refused`);
process.exit(bad === 0 && refused === 4 ? 0 : 1);
