// Second run, after the 31 December fix: 20 new claims picked live from the latest blocks. It covers what the fix added: no chain named
// (the miner must find it), a claimed sender, other parameter names (txid, network, recipient, sender, value, token), and a token given
// apart from the amount. 8 true, 8 false, 4 odd.   BASE=http://localhost:8787 npx tsx test/fresh-transfer.ts
import { formatUnits } from "viem"; import { rpc, TX_CHAINS } from "../src/miners/tx.js";
const BASE = process.env.BASE ?? "http://localhost:8787", T = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const hex = (n: number) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const url = (c: string) => TX_CHAINS[c].rpc[0];
async function stable(chain: string, token: string, decimals: number, sym: string) { const u = url(chain), h = parseInt(await rpc<string>(u, "eth_blockNumber", []), 16);
  for (let back = 3; back < 40; back += 3) { const logs = await rpc<{ transactionHash: string; topics: string[]; data: string }[]>(u, "eth_getLogs", [{ fromBlock: "0x" + (h - back).toString(16), toBlock: "0x" + (h - back + 2).toString(16), address: token, topics: [T] }]);
    const l = logs.filter(x => x.topics.length === 3 && BigInt(x.data) > 0n)[Math.floor(Math.random() * 5)] ?? logs[0];
    if (l) return { hash: l.transactionHash, from: "0x" + l.topics[1].slice(26), to: "0x" + l.topics[2].slice(26), amount: formatUnits(BigInt(l.data), decimals), sym }; } throw new Error(`no ${sym} transfer on ${chain}`); }
async function native(chain: string) { const u = url(chain), b = await rpc<{ transactions: { hash: string; to: string | null; value: string }[] }>(u, "eth_getBlockByNumber", ["latest", true]);
  const t = (b.transactions as any[]).find(x => x.to && BigInt(x.value) > 10n ** 15n)!; return { hash: t.hash, from: t.from as string, to: t.to!, amount: formatUnits(BigInt(t.value), 18), sym: TX_CHAINS[chain].symbol }; }
const btcCall = async (m: string, p: unknown[]) => (await (await fetch(TX_CHAINS.bitcoin.rpc[0], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method: m, params: p }) })).json() as any).result;
const bb = await btcCall("getblock", [await btcCall("getbestblockhash", []), 1]); let bt: any = null;
for (const id of bb.tx.slice(1, 40)) { const t = await btcCall("getrawtransaction", [id, true]); if (t?.vout.some((o: any) => o.scriptPubKey.address && o.value > 0.001)) { bt = t; break; } }
const bo = bt.vout.find((o: any) => o.scriptPubKey.address && o.value > 0.001);
const [eu, eT, bu, au, pu, bnbT, en] = await Promise.all([stable("ethereum", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", 6, "USDC"), stable("ethereum", "0xdAC17F958D2ee523a2206206994597C13D831ec7", 6, "USDT"),
  stable("base", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", 6, "USDC"), stable("arbitrum", "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", 6, "USDC"), stable("optimism", "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", 6, "USDC"),
  stable("bnb", "0x55d398326f99059fF775485246999027B3197955", 18, "USDT"), native("ethereum")]);
type Case = { p: Record<string, string>; want: "yes" | "no" | "cannot" | "bad"; note: string };
const op = pu; // USDC on Optimism
const cases: Case[] = [
  { p: { tx_hash: eu.hash, to: eu.to, amount: `${eu.amount} USDC` }, want: "yes", note: "USDC on Ethereum, no chain named" },
  { p: { txid: bu.hash, recipient: bu.to, value: bu.amount, token: "USDC" }, want: "yes", note: "USDC on Base, no chain, other names" },
  { p: { tx_hash: au.hash, network: "arbitrum", from: au.from, to: au.to, amount: au.amount }, want: "yes", note: "USDC on Arbitrum, sender checked" },
  { p: { transaction_hash: op.hash, chain: "optimism", sender: op.from, amount: `${op.amount} USDC` }, want: "yes", note: "USDC on Optimism, sender only" },
  { p: { tx_hash: bnbT.hash, chain: "bsc", to: bnbT.to, amount: bnbT.amount, asset: "USDT" }, want: "yes", note: "USDT on BNB Chain, token apart" },
  { p: { tx_hash: eT.hash, to: eT.to, amount: eT.amount }, want: "yes", note: "USDT on Ethereum, no chain, no token" },
  { p: { tx_hash: en.hash, chain: "ethereum", from: en.from, to: en.to, amount: `${en.amount} ETH` }, want: "yes", note: "native ETH with sender" },
  { p: { tx_hash: bt.txid, chain: "bitcoin", to: bo.scriptPubKey.address, amount: bo.value.toFixed(8) }, want: "yes", note: "Bitcoin output" },
  { p: { tx_hash: au.hash, chain: "arbitrum", from: "0x" + hex(40), to: au.to, amount: au.amount }, want: "no", note: "wrong sender" },
  { p: { tx_hash: eu.hash, to: eu.to, amount: (Number(eu.amount) * 10 + 1).toFixed(2) }, want: "no", note: "wrong amount, no chain named" },
  { p: { txid: bu.hash, recipient: "0x" + hex(40), value: bu.amount }, want: "no", note: "wrong recipient, other names" },
  { p: { tx_hash: op.hash, chain: "optimism", to: op.to, amount: op.amount, token: "USDT" }, want: "no", note: "wrong token, given apart" },
  { p: { tx_hash: "0x" + hex(64), to: eu.to, amount: "100" }, want: "no", note: "hash nobody made, no chain named" },
  { p: { tx_hash: op.hash, chain: "base", to: op.to, amount: op.amount }, want: "no", note: "real hash, wrong chain named" },
  { p: { tx_hash: bnbT.hash, chain: "bnb", to: bnbT.to, amount: (Number(bnbT.amount) * 1e12).toFixed(0) }, want: "no", note: "amount in raw units" },
  { p: { tx_hash: en.hash, chain: "ethereum", from: en.to, to: en.from, amount: en.amount }, want: "no", note: "sender and recipient swapped" },
  { p: { hash: eu.hash.slice(2).toUpperCase(), network: "Ethereum Mainnet", recipient: eu.to.toUpperCase().replace(/^0X/, "0x") }, want: "yes", note: "odd: no 0x, upper case, alias names" },
  { p: { tx_hash: bu.hash }, want: "yes", note: "odd: hash alone, no chain, nothing claimed" },
  { p: { tx_hash: eu.hash, chain: "solana" }, want: "cannot", note: "odd: a chain not covered" },
  { p: { tx_hash: "not-a-hash" }, want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseYes = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/transfer?${new URLSearchParams(c.p)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "yes" ? b.verified === true : c.want === "no" ? b.verified === false : b.verified === null && b.status === "cannot_clear");
  if (c.want === "no" && b.verified === true) falseYes++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} ${String(Date.now() - t).padStart(5)} ms HTTP ${r.status} ${String(b.status).padEnd(12)} verified=${String(b.verified).padEnd(5)} ${c.note.padEnd(38)} | ${String(b.summary).slice(0, 160)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. False claims confirmed: ${falseYes}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseYes === 0 ? 0 : 1);
