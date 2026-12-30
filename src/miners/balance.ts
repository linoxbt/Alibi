import { createPublicClient, formatUnits, getAddress, http, isAddress, parseAbi, type Address, type PublicClient } from "viem";
import { normalize } from "viem/ens"; import { mainnet } from "viem/chains";
import { type Check, rng } from "../alibi.js"; import { CHAINS, TOKENS } from "./balance-chains.js";
import picked from "./balance-controls.json" with { type: "json" };
/** Control addresses: on each chain and asset, the 4 largest holders among recent receivers on the day in `picked`. See scripts/find-balance-controls.mts. */
export const CONTROLS = picked.controls as Record<string, Record<string, string[]>>;
const erc20 = parseAbi(["function balanceOf(address) view returns (uint256)", "function decimals() view returns (uint8)", "function symbol() view returns (string)"]);

export function chainOf(s: string): string | null { const k = s.trim().toLowerCase().replace(/[-_]/g, " ");
  return Object.entries(CHAINS).find(([n, c]) => n === k || c.aliases.includes(k))?.[0] ?? null; }

export type Asset = { kind: "coin"; symbol: string; decimals: number } | { kind: "token"; symbol: string; decimals: number; address: Address };
export type At = { client: PublicClient; block: bigint; time: string; rpc: string };

/** A node is used only if it says it serves the chain asked about. Reads are pinned to one block, a few behind the head. */
export async function connect(chain: string, rpc: string): Promise<At> {
  const client = createPublicClient({ transport: http(rpc, { timeout: 3500, retryCount: 1 }) }) as PublicClient;
  const id = await client.getChainId(); if (id !== CHAINS[chain].id) throw new Error(`the node at ${rpc} serves chain ${id}, not ${chain}`);
  const block = (await client.getBlockNumber()) - 3n, b = await client.getBlock({ blockNumber: block });
  return { client, block, time: new Date(Number(b.timestamp) * 1000).toISOString(), rpc };
}

/** The coin, a token symbol this miner knows, or a contract address. A contract is trusted only after it answers symbol() and decimals(). */
export async function assetOf(chain: string, token: string | undefined, at: At): Promise<Asset> {
  const t = (token ?? "").trim(), c = CHAINS[chain];
  if (!t || t.toUpperCase() === c.symbol || ["native", "coin"].includes(t.toLowerCase())) return { kind: "coin", symbol: c.symbol, decimals: c.decimals };
  const address = isAddress(t, { strict: false }) ? getAddress(t) : TOKENS[chain]?.[t.toUpperCase()]?.address;
  if (!address) throw new Error(`${t} is not a token this miner knows on ${chain}; give its contract address`);
  const [symbol, decimals] = await Promise.all([at.client.readContract({ address, abi: erc20, functionName: "symbol", blockNumber: at.block }),
    at.client.readContract({ address, abi: erc20, functionName: "decimals", blockNumber: at.block })]).catch(() => { throw new Error(`${address} does not answer as a token on ${chain}`); });
  return { kind: "token", symbol, decimals: Number(decimals), address };
}

/** ENS names are read on Ethereum, whatever chain the balance is asked on. */
export async function resolveAddress(s: string): Promise<Address> {
  const t = s.trim(); if (isAddress(t, { strict: false })) return getAddress(t);
  if (!/\.[a-z]{2,}$/i.test(t)) throw new Error(`${t} is not an address or a name`);
  const ens = createPublicClient({ chain: mainnet, transport: http(CHAINS.ethereum.rpc[0], { timeout: 4000 }) });
  const a = await ens.getEnsAddress({ name: normalize(t) }); if (!a) throw new Error(`${t} does not point to an address`); return a;
}

export type BalanceHit = { balance: number; balance_exact: string; raw: string };
/** Controls are listed by the asset's symbol on that chain. A contract the miner does not list has no controls, so a zero there cannot be cleared. */
export function balanceCheck(chain: string, asset: Asset, at: At): Check<Address, BalanceHit> {
  // Controls are keyed by the symbol this miner lists, not by the contract's own symbol(), which some tokens change (USDT on Arbitrum reads "USD₮0").
  const key = asset.kind === "coin" ? asset.symbol : Object.entries(TOKENS[chain] ?? {}).find(([, t]) => t.address === asset.address)?.[0], known = !!key;
  return { source: `${at.rpc} at block ${at.block}`, asOf: async () => at.time,
    async lookup(addr) {
      const raw = asset.kind === "coin" ? await at.client.getBalance({ address: addr, blockNumber: at.block })
        : await at.client.readContract({ address: asset.address, abi: erc20, functionName: "balanceOf", args: [addr], blockNumber: at.block });
      if (raw === 0n) return []; const exact = formatUnits(raw, asset.decimals); return [{ balance: Number(exact), balance_exact: exact, raw: raw.toString() }]; },
    async plant(addr, n, seed) { const r = rng(seed); return known ? [...(CONTROLS[chain]?.[key!] ?? [])].filter(a => a.toLowerCase() !== addr.toLowerCase()).sort(() => r() - 0.5).slice(0, n).map(a => getAddress(a)) : []; },
    async dud(_addr, seed) { const r = rng(seed); return getAddress("0x" + Array.from({ length: 40 }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("")); } };
}
