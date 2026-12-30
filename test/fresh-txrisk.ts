// 20 inputs not used while building alibi-txrisk, picked live: 8 that must be graded CRITICAL (OFAC-listed addresses, picked at random
// from the file, some inside a sentence), 8 real transactions or unlisted addresses that must be graded with no sanctions hit, and 4 odd inputs.
//   BASE=http://localhost:8787 npx tsx test/fresh-txrisk.ts
import { kindOf, loadListed } from "../src/miners/txrisk.js";
const BASE = process.env.BASE ?? "http://localhost:8787";
const pick = <T>(xs: T[], k: number) => [...xs].sort(() => Math.random() - 0.5).slice(0, k);
const listed = loadListed("data"), by = (k: string) => listed.filter(x => kindOf(x.address) === k).map(x => x.address);
const call = async (url: string, method: string, params: unknown[], v = "2.0") => (await (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: v, id: 1, method, params }) })).json() as any).result;
const evmTx = async (url: string, back: number) => { const h = parseInt(await call(url, "eth_blockNumber", []), 16), b = await call(url, "eth_getBlockByNumber", ["0x" + (h - back).toString(16), false]); return pick(b.transactions as string[], 1)[0]; };
const btcBest = await call("https://bitcoin-rpc.publicnode.com", "getblock", [await call("https://bitcoin-rpc.publicnode.com", "getbestblockhash", [], "1.0"), 1], "1.0");
const hex = (n: number) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const [e1, e2, e3, base1, bnb1, e4] = await Promise.all([evmTx("https://ethereum-rpc.publicnode.com", 3), evmTx("https://ethereum-rpc.publicnode.com", 2000), evmTx("https://ethereum-rpc.publicnode.com", 50000),
  evmTx("https://base-rpc.publicnode.com", 5), evmTx("https://bsc-rpc.publicnode.com", 5), evmTx("https://ethereum-rpc.publicnode.com", 9)]);
const [ev1, ev2, ev3] = pick(by("evm"), 3), [tr1, tr2] = pick(by("tron"), 2), [bt1, bt2] = pick(by("btc"), 2), [ot1] = pick(by("other"), 1), ev4 = pick(by("evm"), 1)[0];
type Case = { q: string; want: "hit" | "clean" | "cannot"; note: string };
const cases: Case[] = [
  { q: ev1, want: "hit", note: "listed EVM address" }, { q: `is it safe to pay ${ev2}?`, want: "hit", note: "listed EVM address in a sentence" },
  { q: ev3, want: "hit", note: "listed EVM address" }, { q: tr1, want: "hit", note: "listed Tron address" },
  { q: `send USDT to ${tr2} on tron`, want: "hit", note: "listed Tron address in a sentence" }, { q: bt1, want: "hit", note: "listed Bitcoin address" },
  { q: bt2, want: "hit", note: "listed Bitcoin address" }, { q: ot1, want: "hit", note: "listed address of another coin" },
  { q: e1, want: "clean", note: "new Ethereum transaction" }, { q: e2, want: "clean", note: "Ethereum transaction 2,000 blocks back" },
  { q: e3, want: "clean", note: "Ethereum transaction 50,000 blocks back" }, { q: `${base1} on base`, want: "clean", note: "Base transaction, chain named" },
  { q: `bsc tx ${bnb1}`, want: "clean", note: "BNB Chain transaction, chain named" }, { q: pick(btcBest.tx.slice(1) as string[], 1)[0], want: "clean", note: "new Bitcoin transaction" },
  { q: "0x" + hex(40), want: "clean", note: "unused EVM address" }, { q: `wallet 0x${hex(40)} wants 2 ETH`, want: "clean", note: "unused EVM address in a sentence" },
  { q: ev4.toUpperCase().replace(/^0X/, "0x"), want: "hit", note: "odd: listed EVM address in upper case" },
  { q: `${e4.slice(2)} on ethereum`, want: "clean", note: "odd: Ethereum hash without 0x" },
  { q: `${e1} on polygon`, want: "cannot", note: "odd: real hash, wrong chain named" },
  { q: "is this transfer risky? the guy seemed nice", want: "cannot", note: "odd: no hash or address" },
];
let right = 0, falseClear = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/tx-risk?${new URLSearchParams({ transaction: c.q })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = r.status === 200 && (c.want === "hit" ? b.risk_level === "CRITICAL" && b.status === "found" : c.want === "clean" ? b.status === "clear" && ["LOW", "MEDIUM"].includes(b.risk_level) : b.status === "cannot_clear" && b.risk_level === null);
  if (c.want === "hit" && b.status === "clear") falseClear++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} ${String(b.risk_level).padEnd(8)} ${c.note.padEnd(42)} | ${String(b.summary).slice(0, 170)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Listed addresses graded clear: ${falseClear}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseClear === 0 ? 0 : 1);
