// One-off: picks control addresses for the balance miner. For each chain and asset, the 4 addresses with the largest balance
// among recent receivers (tokens: Transfer logs of the last blocks; coin: senders of the last blocks plus the wrapped-coin contract).
// Prints JSON for src/miners/balance-controls.json.   npx tsx scripts/find-balance-controls.mts
import { createPublicClient, http, parseAbi, parseAbiItem, type Address } from "viem";
import { CHAINS, TOKENS } from "../src/miners/balance-chains.js";
const inChunks = async <T, R>(xs: T[], f: (x: T) => Promise<R>) => { const r: R[] = []; for (let i = 0; i < xs.length; i += 5) r.push(...await Promise.all(xs.slice(i, i + 5).map(f))); return r; };
const erc20 = parseAbi(["function balanceOf(address) view returns (uint256)"]), xfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const out: Record<string, Record<string, string[]>> = {}, meta: Record<string, bigint> = {};
for (const [name, c] of Object.entries(CHAINS)) {
  const pub = createPublicClient({ transport: http(c.rpc[0], { retryCount: 3 }) }), head = await pub.getBlockNumber(); meta[name] = head; out[name] = {};
  // the coin: senders in the last 3 blocks, and the wrapped-coin contract
  const seen = new Set<Address>([c.wrapped]); for (let b = head - 2n; b <= head; b++) for (const t of (await pub.getBlock({ blockNumber: b, includeTransactions: true })).transactions) seen.add(t.from);
  const coin = await inChunks([...seen].slice(0, 30), async a => [a, await pub.getBalance({ address: a, blockNumber: head })] as const);
  out[name][c.symbol] = coin.sort((a, b) => (b[1] > a[1] ? 1 : -1)).slice(0, 4).map(x => x[0]);
  for (const [sym, t] of Object.entries(TOKENS[name] ?? {})) {
    let logs: any[] = []; for (const span of [50n, 10n]) { try { logs = await pub.getLogs({ address: t.address, event: xfer, fromBlock: head - span, toBlock: head }); break; } catch { } }
    const to = [...new Set(logs.map(l => l.args.to as Address))].slice(0, 25);
    const bal = await inChunks(to, async a => [a, await pub.readContract({ address: t.address, abi: erc20, functionName: "balanceOf", args: [a], blockNumber: head })] as const);
    out[name][sym] = bal.sort((a, b) => (b[1] > a[1] ? 1 : -1)).slice(0, 4).map(x => x[0]); console.error(name, sym, out[name][sym].length, "of", to.length);
  }
}
console.log(JSON.stringify({ picked: new Date().toISOString().slice(0, 10), at_block: Object.fromEntries(Object.entries(meta).map(([k, v]) => [k, Number(v)])), controls: out }, null, 1));
