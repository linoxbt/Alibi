// 20 inputs not used while building the transaction miner: 8 real transactions read from blocks at ages the controls do not use
// (1%, 20% and 70% back), 8 made-up hashes, and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-tx.ts
import { rpc } from "../src/miners/tx.js"; import { CHAINS } from "../src/miners/balance-chains.js";
const BASE = process.env.BASE ?? "http://localhost:8787";
const madeUp = () => "0x" + [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
async function real(chain: string, share: number) { for (const n of CHAINS[chain].rpc) { try {
  const h = parseInt(await rpc<string>(n, "eth_blockNumber", []), 16), num = Math.floor(h * (1 - share));
  const b = await rpc<{ transactions: string[] }>(n, "eth_getBlockByNumber", ["0x" + num.toString(16), false]); if (b?.transactions?.length) return { hash: b.transactions.at(-1)!, block: num }; } catch { /* next node */ } }
  throw new Error(`no node gave a block on ${chain}`); }
type Case = { hash: string; chain: string; block?: number; want: "found" | "none" | "cannot" | "bad"; note: string };
const cases: Case[] = [];
for (const [chain, share] of [["ethereum", 0.01], ["ethereum", 0.3], ["base", 0.2], ["arbitrum", 0.2], ["optimism", 0.7], ["bnb", 0.2], ["polygon", 0.001], ["base", 0.01]] as const) {
  const r = await real(chain, share); cases.push({ hash: r.hash, chain, block: r.block, want: "found", note: `a real transaction ${share * 100}% back` }); }
for (const chain of ["ethereum", "base", "arbitrum", "optimism", "bnb", "ethereum", "base", "bnb"]) cases.push({ hash: madeUp(), chain, want: "none", note: "a made-up hash" });
const up = await real("arbitrum", 0.001);
cases.push({ hash: up.hash.toUpperCase().replace("0X", "0x"), chain: "Arbitrum One", block: up.block, want: "found", note: "odd: upper case hash and a long chain name" },
  { hash: madeUp(), chain: "polygon", want: "none", note: "odd: a made-up hash on polygon, read from a node that keeps history" },
  { hash: madeUp(), chain: "solana", want: "cannot", note: "odd: a chain this miner does not read" },
  { hash: "0x1234", chain: "ethereum", want: "bad", note: "odd: too short, must answer 400" });
let right = 0, falseNone = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/tx?${new URLSearchParams({ tx_hash: c.hash, chain: c.chain })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "found" ? b.alibi_status === "found" && b.block_number === c.block && ["confirmed", "reverted"].includes(b.status) : c.want === "none" ? b.alibi_status === "clear" && b.status === "not_found" : b.alibi_status === "cannot_clear" && b.status === null);
  if (c.want !== "none" && c.want !== "bad" && b.status === "not_found") falseNone++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.alibi_status).padEnd(12)} ${String(b.status).padEnd(10)} ${String(b.block_number).padEnd(10)} ${c.chain.padEnd(12)} ${c.note} | ${String(b.summary).slice(0, 130)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Real transactions answered not_found: ${falseNone}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseNone === 0 ? 0 : 1);
