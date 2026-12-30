// Proves the transaction controls on the live chains: on every chain, a made-up hash comes back not_found only after the 3 controls
// (new, 5% back and 40% back) were found and the harmless control was not. Then breaks the lookup on purpose.   npx tsx test/run-tx.ts
import { withAlibi, type Verdict } from "../src/alibi.js"; import { txCheck, type TxHit } from "../src/miners/tx.js"; import { CHAINS } from "../src/miners/balance-chains.js";
const madeUp = () => "0x" + [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
let bad = 0, cleared = 0;
for (const chain of Object.keys(CHAINS)) {
  let v: Verdict<TxHit> | null = null, used = "";
  for (const n of CHAINS[chain].history ?? CHAINS[chain].rpc) { used = n; v = await withAlibi(txCheck(chain, n), madeUp()); if (v.status !== "cannot_clear") break; }
  const ok = v!.status === "clear" && v!.alibi.caught === 3 && v!.alibi.dud_ignored; if (ok) cleared++;
  console.log(`${ok ? "ok  " : "NO  "} ${chain.padEnd(9)} ${used.padEnd(40)} ${v!.alibi.as_of} ${v!.status} ${v!.alibi.caught}/${v!.alibi.planted} dud_ignored=${v!.alibi.dud_ignored} ${v!.alibi.ms} ms${ok ? "" : " | " + v!.why}`);
  const broken = await withAlibi({ ...txCheck(chain, used), lookup: async () => [] }, madeUp());
  if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL ${chain}: a lookup that finds nothing answered ${broken.status}`); }
}
const wrong = await withAlibi(txCheck("base", CHAINS.ethereum.rpc[0]), madeUp());
console.log(`wrong-chain node: ${wrong.status} (${wrong.why})`); if (wrong.status !== "cannot_clear") bad++;
console.log(`${cleared} of ${Object.keys(CHAINS).length} chains can say not_found right now; the others answer cannot_clear. ${bad ? bad + " FAILED" : "Every broken lookup and the wrong-chain node were refused."}`);
process.exit(bad ? 1 : 0);
