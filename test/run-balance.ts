// Proves the balance controls on the live chains: on every chain and asset, a newly made random address (which holds nothing)
// comes back clear with 3 of 3 controls caught and the harmless control ignored. Then breaks the lookup on purpose.
//   npx tsx test/run-balance.ts
import { getAddress, type Address } from "viem"; import { withAlibi } from "../src/alibi.js";
import { assetOf, balanceCheck, connect, type At } from "../src/miners/balance.js"; import { CHAINS } from "../src/miners/balance-chains.js";
import c from "../src/miners/balance-controls.json" with { type: "json" };
const fresh = (): Address => getAddress("0x" + [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, "0")).join(""));
let bad = 0, n = 0;
for (const [chain, assets] of Object.entries(c.controls)) {
  let at: At | null = null; for (const rpc of CHAINS[chain].rpc) { at = await connect(chain, rpc).catch(() => null); if (at) break; }
  if (!at) { console.log(`FAIL ${chain}: no node answered`); bad++; continue; }
  for (const sym of Object.keys(assets)) {
    n++; const asset = await assetOf(chain, sym, at), check = balanceCheck(chain, asset, at), v = await withAlibi(check, fresh());
    const ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${chain.padEnd(9)} ${sym.padEnd(5)} block ${at.block} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored}${ok ? "" : " " + v.why}`);
    // Broken on purpose: a lookup that always reads 0 must refuse to clear.
    const broken = await withAlibi({ ...check, lookup: async () => [] }, fresh());
    if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL ${chain} ${sym}: a lookup that always reads 0 answered ${broken.status}`); }
  }
}
// A node for the wrong chain is refused before any balance is read.
const wrong = await connect("base", CHAINS.ethereum.rpc[0]).then(() => "accepted", e => e.message);
console.log(`wrong-chain node: ${wrong}`); if (wrong === "accepted") bad++;
console.log(bad ? `${bad} FAILED` : `all ${n} chain and asset pairs: fresh address clear, 3 of 3 controls caught, harmless control ignored; ${n} broken lookups refused; wrong-chain node refused`);
process.exit(bad ? 1 : 0);
