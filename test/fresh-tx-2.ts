// 20 new inputs after adding chains: 8 real transactions from chains added today, each read from a block whose number is known,
// 8 random hashes, and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-tx-2.ts
import { rpc } from "../src/miners/tx.js";
const BASE = process.env.BASE ?? "http://localhost:8787";
const rand = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
async function evmTx(chain: string, node: string, back: number) { const h = parseInt(await rpc<string>(node, "eth_blockNumber", []), 16);
  for (let k = 0; k < 6; k++) { const n = h - back - k * 7, b = await rpc<{ transactions: string[] }>(node, "eth_getBlockByNumber", ["0x" + n.toString(16), false]); if (b?.transactions.length) return { chain, hash: b.transactions[0], block: n }; }
  throw new Error(`no transaction found near the head of ${chain}`); }
async function btcTx(back: number) { const call = async (m: string, p: unknown[]) => (await (await fetch("https://bitcoin-rpc.publicnode.com", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method: m, params: p }) })).json()).result;
  const h = await call("getblockcount", []) - back, b = await call("getblock", [await call("getblockhash", [h]), 1]); return { chain: "bitcoin", hash: b.tx[1], block: h }; }
const pn = (n: string) => `https://${n}-rpc.publicnode.com`;
const real = [await evmTx("sepolia", pn("ethereum-sepolia"), 40), await evmTx("base sepolia", pn("base-sepolia"), 300), await evmTx("avalanche", pn("avalanche-c-chain"), 200), await evmTx("gnosis", pn("gnosis"), 100),
  await evmTx("linea", pn("linea"), 500), await evmTx("scroll", pn("scroll"), 800), await evmTx("celo", pn("celo"), 2000), await btcTx(30)];
type Case = { chain: string; q: string; want: "found" | "not_found" | "cannot" | "bad"; block?: number; note: string };
const cases: Case[] = [
  ...real.map(r => ({ chain: r.chain, q: r.hash, want: "found" as const, block: r.block, note: `a real transaction in block ${r.block}` })),
  ...["sepolia", "hoodi", "optimism sepolia", "bnb testnet", "linea", "celo", "unichain"].map(chain => ({ chain, q: `0x${rand()}`, want: "not_found" as const, note: "random, should not exist" })),
  { chain: "bitcoin", q: rand(), want: "not_found", note: "random, should not exist" },
  { chain: "eip155:11155111", q: real[0].hash.slice(2).toUpperCase(), want: "found", block: real[0].block, note: "odd: chain as eip155 id, hash in capitals without 0x" },
  { chain: "AVAX", q: real[2].hash, want: "found", block: real[2].block, note: "odd: chain as a ticker" },
  { chain: "solana", q: `0x${rand()}`, want: "cannot", note: "odd: a chain this miner does not read" },
  { chain: "ethereum", q: "0xabc", want: "bad", note: "odd: too short, must answer 400" },
];
let right = 0, falseNo = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/tx?${new URLSearchParams({ tx_hash: c.q, chain: c.chain })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "found" ? b.block_number === c.block : c.want === "not_found" ? b.status === "not_found" && b.alibi_status === "clear" : b.alibi_status === "cannot_clear" && b.block_number === null);
  if (c.want === "found" && b.status === "not_found") falseNo++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.alibi_status ?? b.status).padEnd(12)} ${String(b.status).padEnd(10)} block=${String(b.block_number).padEnd(10)} ${c.chain.padEnd(16)} ${c.note} | ${String(b.summary).slice(0, 110)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Real transactions answered not_found: ${falseNo}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseNo === 0 ? 0 : 1);
