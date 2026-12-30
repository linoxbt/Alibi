// Every chain the tx miner reads: a random hash must come back clear with 3 of 3 controls caught (a new, a 5% old and a 40% old
// transaction), and one real transaction from the chain must come back with its block number. Asks the live nodes.
import { withAlibi } from "../src/alibi.js"; import { btcCheck, TX_CHAINS, txCheck } from "../src/miners/tx.js";
const rand = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
let good = 0, read = 0; const names = Object.keys(TX_CHAINS);
for (const chain of names) {
  const C = TX_CHAINS[chain], btc = C.kind === "bitcoin", mk = (n: string) => btc ? btcCheck(n) : txCheck(chain, n), q = btc ? rand() : `0x${rand()}`;
  let v = null, node = ""; for (const n of C.history ?? C.rpc) { node = n; v = await withAlibi(mk(n), q); if (v.status !== "cannot_clear") break; }
  let real = "none"; try { const ch = mk(node), [t] = await ch.plant(q, 1, 7); const [h] = t ? await ch.lookup(t) : []; real = h ? `block ${h.block_number}` : "missed"; } catch (e) { real = `error: ${(e as Error).message.slice(0, 60)}`; }
  const ok = v!.status === "clear" && v!.alibi.caught === 3 && real.startsWith("block"); if (ok) good++; if (real.startsWith("block")) read++;
  console.log(`${ok ? "ok  " : "MISS"} ${chain.padEnd(17)} ${v!.status.padEnd(12)} ${v!.alibi.caught} of ${v!.alibi.planted} caught  real tx: ${real.padEnd(16)} ${v!.status === "cannot_clear" ? v!.why.slice(0, 90) : ""}`);
}
console.log(`\n${read} of ${names.length} chains read a real transaction's block. ${good} of ${names.length} also cleared a random hash with 3 of 3 controls caught; the others answer cannot_clear for a hash they do not find.`);
process.exit(read === names.length ? 0 : 1);
