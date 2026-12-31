// Third run, after the second rejection: the intent asks for "on-chain transaction status, gas fee burn, sender/recipient addresses,
// and block confirmations". 20 new transactions picked live: 8 that must verify and carry status, fee and confirmations, 8 that must
// not verify (one a failed transaction), and 4 odd. Questions are sent as named parameters, as plain text and as a POST body.
//   BASE=http://localhost:8787 npx tsx test/fresh-transfer-3.ts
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
const [eu, eT, bu, au, pu, bnbT, en, pol] = await Promise.all([stable("ethereum", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", 6, "USDC"), stable("ethereum", "0xdAC17F958D2ee523a2206206994597C13D831ec7", 6, "USDT"),
  stable("base", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", 6, "USDC"), stable("arbitrum", "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", 6, "USDC"), stable("optimism", "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", 6, "USDC"),
  stable("bnb", "0x55d398326f99059fF775485246999027B3197955", 18, "USDT"), native("ethereum"), stable("polygon", "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", 6, "USDC")]);
// A failed transaction: the latest Ethereum blocks are searched for a receipt with status 0.
async function failed(): Promise<string | null> { const u = url("ethereum"), h = parseInt(await rpc<string>(u, "eth_blockNumber", []), 16);
  for (let back = 2; back < 12; back++) { const rs = await rpc<{ status: string; transactionHash: string }[] | null>(u, "eth_getBlockReceipts", ["0x" + (h - back).toString(16)], 8000).catch(() => null);
    const f = rs?.find(r => r.status === "0x0"); if (f) return f.transactionHash; } return null; }
const fx = await failed(); if (!fx) { console.log("no failed transaction found in the last 10 Ethereum blocks; stopping"); process.exit(1); }
type Case = { p: Record<string, string>; post?: boolean; want: "yes" | "no" | "cannot" | "bad"; burn?: boolean; note: string };
const cases: Case[] = [
  { p: { tx_hash: eu.hash }, want: "yes", burn: true, note: "USDC on Ethereum, hash alone" },
  { p: { question: `Verify transaction ${bu.hash} on Base: did it succeed, what fee was paid, and how many confirmations does it have?` }, want: "yes", note: "plain question, Base" },
  { p: { tx_hash: au.hash, chain: "arbitrum" }, post: true, want: "yes", note: "POST body, Arbitrum" },
  { p: { tx_hash: pu.hash, chain: "optimism", to: pu.to, amount: `${pu.amount} USDC` }, want: "yes", note: "USDC claim on Optimism" },
  { p: { tx_hash: bnbT.hash, chain: "bnb", from: bnbT.from, to: bnbT.to, amount: bnbT.amount, token: "USDT" }, want: "yes", note: "USDT claim on BNB Chain, sender too" },
  { p: { question: `Check ${en.hash}` }, want: "yes", burn: true, note: "plain question, ETH, no chain" },
  { p: { tx_hash: bt.txid, chain: "bitcoin" }, want: "yes", note: "Bitcoin, hash alone" },
  { p: { tx_hash: pol.hash, chain: "polygon" }, want: "yes", burn: true, note: "USDC on Polygon, hash alone" },
  { p: { tx_hash: "0x" + hex(64) }, want: "no", note: "hash nobody made, no chain named" },
  { p: { tx_hash: "0x" + hex(64), chain: "ethereum" }, want: "no", note: "hash nobody made, Ethereum" },
  { p: { tx_hash: eT.hash, to: eT.to, amount: (Number(eT.amount) * 3 + 2).toFixed(2) }, want: "no", note: "wrong amount, USDT on Ethereum" },
  { p: { tx_hash: bu.hash, chain: "base", recipient: "0x" + hex(40) }, want: "no", note: "wrong recipient on Base" },
  { p: { tx_hash: fx }, want: "no", note: "a failed transaction, hash alone" },
  { p: { tx_hash: en.hash, chain: "ethereum", from: en.to, to: en.from, amount: en.amount }, want: "no", note: "sender and recipient swapped" },
  { p: { tx_hash: pol.hash, chain: "polygon", amount: `${pol.amount} USDT` }, want: "no", note: "wrong token on Polygon" },
  { p: { tx_hash: au.hash, chain: "optimism" }, want: "no", note: "real hash, wrong chain named" },
  { p: { question: "Did my payment go through yesterday?" }, want: "bad", note: "odd: question with no hash, must answer 400" },
  { p: { hash: eT.hash.slice(2).toUpperCase(), network: "Ethereum Mainnet" }, want: "yes", burn: true, note: "odd: no 0x, upper case, alias names" },
  { p: { tx_hash: eu.hash, chain: "solana" }, want: "cannot", note: "odd: a chain not covered" },
  { p: { tx_hash: "not-a-hash" }, want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseYes = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = c.post ? await fetch(`${BASE}/transfer`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c.p) }) : await fetch(`${BASE}/transfer?${new URLSearchParams(c.p)}`);
  const b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const facts = b.tx_status === "succeeded" && b.confirmations > 0 && (b.chain === "bitcoin" || (b.fee !== null && b.sender && b.recipient)) && (!c.burn || b.burned_fee !== null);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "yes" ? b.verified === true && facts : c.want === "no" ? b.verified === false : b.verified === null && b.status === "cannot_clear");
  if (c.want === "no" && b.verified === true) falseYes++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} ${String(Date.now() - t).padStart(5)} ms HTTP ${r.status} ${String(b.status).padEnd(12)} verified=${String(b.verified).padEnd(5)} ${String(b.tx_status).padEnd(9)} conf=${String(b.confirmations).padEnd(7)} fee=${String(b.fee).padEnd(22)} ${c.note.padEnd(38)} | ${String(b.summary).slice(0, 260)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. False claims confirmed: ${falseYes}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(0);
