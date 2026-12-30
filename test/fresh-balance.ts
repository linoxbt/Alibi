// 20 inputs not used while building the balance miner: 8 wallets that hold the asset, 8 newly made addresses that hold nothing,
// and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-balance.ts
import { getAddress } from "viem";
const BASE = process.env.BASE ?? "http://localhost:8787";
const fresh = () => getAddress("0x" + [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, "0")).join(""));
type Case = { address: string; chain: string; token?: string; want: "held" | "empty" | "cannot" | "bad"; note: string };
const cases: Case[] = [
  { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", chain: "ethereum", want: "held", note: "a well-known personal wallet, ETH" },
  { address: "0x28C6c06298d514Db089934071355E5743bf21d60", chain: "ethereum", token: "USDT", want: "held", note: "an exchange hot wallet, USDT" },
  { address: "0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640", chain: "ethereum", token: "USDC", want: "held", note: "a USDC/WETH trading pool, USDC" },
  { address: "0x8315177aB297bA92A06054cE80a67Ed4DBd7ed3a", chain: "ethereum", want: "held", note: "the Arbitrum bridge on Ethereum, ETH" },
  { address: "0x489ee077994B6658eAfA855C308275EAd8097C4A", chain: "arbitrum", token: "WETH", want: "held", note: "a trading vault on Arbitrum, WETH" },
  { address: "0xF977814e90dA44bFA03b6295A0616a897441aceC", chain: "bnb", want: "held", note: "an exchange wallet, BNB" },
  { address: "0xA4D94019934D8333Ef880ABFFbF2FDd611C762BD", chain: "polygon", token: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", want: "held", note: "a lending pool's USDC on Polygon, token given by contract" },
  { address: "0x4e65fE4DbA92790696d040ac24Aa414708F5c0AB", chain: "base", token: "USDC", want: "held", note: "a lending pool's USDC on Base" },
  ...(["ethereum", "base", "arbitrum", "optimism", "polygon", "bnb", "ethereum", "arbitrum"] as const).map((chain, i) =>
    ({ address: fresh(), chain, token: [undefined, "USDC", "USDT", "WETH", "DAI", "USDT", "WBTC", undefined][i], want: "empty" as const, note: "a newly made address" })),
  { address: "vitalik.eth", chain: "eth", want: "held", note: "odd: an ENS name and a short chain name" },
  { address: "0xf977814e90da44bfa03b6295a0616a897441acec", chain: "BSC", token: "usdt", want: "held", note: "odd: lower case address, chain and token" },
  { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", chain: "solana", want: "cannot", note: "odd: a chain this miner does not read, must not say 0" },
  { address: "not-an-address", chain: "ethereum", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseZero = 0; const ms: number[] = [];
for (const c of cases) {
  const q = new URLSearchParams({ address: c.address, chain: c.chain, ...(c.token ? { token: c.token } : {}) });
  const t = Date.now(), r = await fetch(`${BASE}/balance?${q}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "held" ? b.status === "found" && b.balance > 0 : c.want === "empty" ? b.status === "clear" && b.balance === 0 : b.status === "cannot_clear" && b.balance === null);
  if (c.want === "held" && b.balance === 0) falseZero++; if (c.want === "cannot" && b.balance === 0) falseZero++;
  if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} ${String(b.balance).slice(0, 18).padEnd(18)} ${String(b.token_symbol).padEnd(6)} ${c.chain.padEnd(8)} ${c.note} | ${String(b.summary).slice(0, 140)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Wrong zeros: ${falseZero}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseZero === 0 ? 0 : 1);
