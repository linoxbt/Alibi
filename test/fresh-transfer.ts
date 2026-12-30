// 20 claims not used while building alibi-transfer, picked live from the latest blocks: 8 true (stablecoin and native transfers on five chains,
// read from Transfer logs found with eth_getLogs, plus a Bitcoin output), 8 false (wrong amount, wrong recipient, wrong token, a hash nobody
// made, a real hash on the wrong chain), and 4 odd.   BASE=http://localhost:8787 npx tsx test/fresh-transfer.ts
import { formatUnits } from "viem"; import { rpc, TX_CHAINS } from "../src/miners/tx.js";
const BASE = process.env.BASE ?? "http://localhost:8787", T = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const hex = (n: number) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const url = (c: string) => TX_CHAINS[c].rpc[0];
async function stable(chain: string, token: string, decimals: number, sym: string) { const u = url(chain), h = parseInt(await rpc<string>(u, "eth_blockNumber", []), 16);
  for (let back = 3; back < 40; back += 3) { const logs = await rpc<{ transactionHash: string; topics: string[]; data: string }[]>(u, "eth_getLogs", [{ fromBlock: "0x" + (h - back).toString(16), toBlock: "0x" + (h - back + 2).toString(16), address: token, topics: [T] }]);
    const l = logs.filter(x => x.topics.length === 3 && BigInt(x.data) > 0n)[Math.floor(Math.random() * 5)] ?? logs[0];
    if (l) return { hash: l.transactionHash, to: "0x" + l.topics[2].slice(26), amount: formatUnits(BigInt(l.data), decimals), sym }; } throw new Error(`no ${sym} transfer on ${chain}`); }
async function native(chain: string) { const u = url(chain), b = await rpc<{ transactions: { hash: string; to: string | null; value: string }[] }>(u, "eth_getBlockByNumber", ["latest", true]);
  const t = b.transactions.find(x => x.to && BigInt(x.value) > 10n ** 15n)!; return { hash: t.hash, to: t.to!, amount: formatUnits(BigInt(t.value), 18), sym: TX_CHAINS[chain].symbol }; }
const btcCall = async (m: string, p: unknown[]) => (await (await fetch(TX_CHAINS.bitcoin.rpc[0], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method: m, params: p }) })).json() as any).result;
const bb = await btcCall("getblock", [await btcCall("getbestblockhash", []), 1]); let bt: any = null;
for (const id of bb.tx.slice(1, 40)) { const t = await btcCall("getrawtransaction", [id, true]); if (t?.vout.some((o: any) => o.scriptPubKey.address && o.value > 0.001)) { bt = t; break; } }
const bo = bt.vout.find((o: any) => o.scriptPubKey.address && o.value > 0.001);
const [eu, eT, bu, au, pu, bnbT, en] = await Promise.all([stable("ethereum", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", 6, "USDC"), stable("ethereum", "0xdAC17F958D2ee523a2206206994597C13D831ec7", 6, "USDT"),
  stable("base", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", 6, "USDC"), stable("arbitrum", "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", 6, "USDC"), stable("polygon", "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", 6, "USDC"),
  stable("bnb", "0x55d398326f99059fF775485246999027B3197955", 18, "USDT"), native("ethereum")]);
type Case = { p: Record<string, string>; want: "yes" | "no" | "cannot" | "bad"; note: string };
const yes = (x: { hash: string; to: string; amount: string; sym: string }, chain: string, note: string, withSym = true): Case => ({ p: { tx_hash: x.hash, chain, to: x.to, amount: withSym ? `${x.amount} ${x.sym}` : x.amount }, want: "yes", note });
const cases: Case[] = [
  yes(eu, "ethereum", "USDC on Ethereum"), yes(eT, "ethereum", "USDT on Ethereum", false), yes(bu, "base", "USDC on Base"), yes(au, "arbitrum", "USDC on Arbitrum"),
  yes(pu, "polygon", "USDC on Polygon"), yes(bnbT, "bnb", "USDT on BNB Chain, 18 decimals"), yes(en, "ethereum", "native ETH"),
  { p: { tx_hash: bt.txid, chain: "bitcoin", to: bo.scriptPubKey.address, amount: bo.value.toFixed(8) }, want: "yes", note: "Bitcoin output" },
  { p: { tx_hash: eu.hash, chain: "ethereum", to: eu.to, amount: (Number(eu.amount) * 10 + 1).toFixed(2) }, want: "no", note: "wrong amount" },
  { p: { tx_hash: bu.hash, chain: "base", to: "0x" + hex(40), amount: bu.amount }, want: "no", note: "wrong recipient" },
  { p: { tx_hash: au.hash, chain: "arbitrum", to: au.to, amount: `${au.amount} DAI` }, want: "no", note: "wrong token" },
  { p: { tx_hash: "0x" + hex(64), chain: "ethereum", to: eu.to, amount: "100" }, want: "no", note: "hash nobody made" },
  { p: { tx_hash: pu.hash, chain: "base", to: pu.to, amount: pu.amount }, want: "no", note: "real hash, wrong chain" },
  { p: { tx_hash: bnbT.hash, chain: "bnb", to: bnbT.to, amount: (Number(bnbT.amount) / 1000).toFixed(6) }, want: "no", note: "decimals misread by 1000" },
  { p: { tx_hash: en.hash, chain: "ethereum", to: en.to, amount: `${en.amount} WETH` }, want: "no", note: "native ETH claimed as WETH" },
  { p: { tx_hash: bt.txid, chain: "bitcoin", to: bo.scriptPubKey.address, amount: (bo.value + 0.01).toFixed(8) }, want: "no", note: "Bitcoin output, wrong amount" },
  { p: { tx_hash: eu.hash.slice(2).toUpperCase(), chain: "Ethereum Mainnet", to: eu.to.toUpperCase().replace(/^0X/, "0x") }, want: "yes", note: "odd: no 0x, upper case, chain alias" },
  { p: { tx_hash: bu.hash, chain: "8453" }, want: "yes", note: "odd: chain id, no recipient or amount" },
  { p: { tx_hash: eu.hash, chain: "solana" }, want: "cannot", note: "odd: a chain not covered" },
  { p: { tx_hash: "not-a-hash", chain: "ethereum" }, want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseYes = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/transfer?${new URLSearchParams(c.p)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "yes" ? b.verified === true : c.want === "no" ? b.verified === false : b.verified === null && b.status === "cannot_clear");
  if (c.want === "no" && b.verified === true) falseYes++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} verified=${String(b.verified).padEnd(5)} ${c.note.padEnd(38)} | ${String(b.summary).slice(0, 160)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. False claims confirmed: ${falseYes}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseYes === 0 ? 0 : 1);
