import { formatEther } from "viem";
import { type Check, rng } from "../alibi.js"; import { CHAINS } from "./balance-chains.js";
const pn = (name: string) => [`https://${name}-rpc.publicnode.com`];
/** Chains the tx miner reads: the balance miner's six, then more EVM chains and test networks on PublicNode, then Bitcoin.
 *  Only this miner reads the extra ones, so the balance miner is unchanged. */
export const TX_CHAINS: Record<string, { id: number; symbol: string; rpc: string[]; history?: string[]; aliases: string[]; kind?: "bitcoin" }> = {
  ...Object.fromEntries(Object.entries(CHAINS).map(([k, c]) => [k, { id: c.id, symbol: c.symbol, rpc: c.rpc, history: c.history, aliases: c.aliases }])),
  sepolia: { id: 11155111, symbol: "ETH", rpc: pn("ethereum-sepolia"), aliases: ["ethereum sepolia", "sepolia testnet", "eth sepolia", "11155111"] },
  hoodi: { id: 560048, symbol: "ETH", rpc: pn("ethereum-hoodi"), aliases: ["ethereum hoodi", "hoodi testnet", "560048"] },
  "base sepolia": { id: 84532, symbol: "ETH", rpc: [...pn("base-sepolia"), "https://sepolia.base.org"], aliases: ["base testnet", "84532"] },
  "arbitrum sepolia": { id: 421614, symbol: "ETH", rpc: pn("arbitrum-sepolia"), aliases: ["arbitrum testnet", "421614"] },
  "optimism sepolia": { id: 11155420, symbol: "ETH", rpc: pn("optimism-sepolia"), aliases: ["op sepolia", "11155420"] },
  "polygon amoy": { id: 80002, symbol: "POL", rpc: pn("polygon-amoy-bor"), aliases: ["amoy", "80002"] },
  "bnb testnet": { id: 97, symbol: "BNB", rpc: pn("bsc-testnet"), aliases: ["bsc testnet", "bnb chain testnet", "97"] },
  "linea sepolia": { id: 59141, symbol: "ETH", rpc: pn("linea-sepolia"), aliases: ["59141"] },
  "avalanche fuji": { id: 43113, symbol: "AVAX", rpc: pn("avalanche-fuji-c-chain"), aliases: ["fuji", "avax fuji", "43113"] },
  "gnosis chiado": { id: 10200, symbol: "XDAI", rpc: pn("gnosis-chiado"), aliases: ["chiado", "10200"] },
  avalanche: { id: 43114, symbol: "AVAX", rpc: pn("avalanche-c-chain"), aliases: ["avax", "avalanche c chain", "c chain", "avalanche mainnet", "43114"] },
  gnosis: { id: 100, symbol: "XDAI", rpc: pn("gnosis"), aliases: ["xdai", "gnosis chain", "100"] },
  linea: { id: 59144, symbol: "ETH", rpc: pn("linea"), aliases: ["linea mainnet", "59144"] },
  scroll: { id: 534352, symbol: "ETH", rpc: pn("scroll"), aliases: ["scroll mainnet", "534352"] },
  celo: { id: 42220, symbol: "CELO", rpc: pn("celo"), aliases: ["celo mainnet", "42220"] },
  mantle: { id: 5000, symbol: "MNT", rpc: pn("mantle"), aliases: ["mantle mainnet", "5000"] },
  sonic: { id: 146, symbol: "S", rpc: pn("sonic"), aliases: ["sonic mainnet", "146"] },
  unichain: { id: 130, symbol: "ETH", rpc: pn("unichain"), aliases: ["130"] },
  opbnb: { id: 204, symbol: "BNB", rpc: pn("opbnb"), aliases: ["op bnb", "204"] },
  taiko: { id: 167000, symbol: "ETH", rpc: pn("taiko"), aliases: ["taiko mainnet", "167000"] },
  "arbitrum nova": { id: 42170, symbol: "ETH", rpc: pn("arbitrum-nova"), aliases: ["nova", "42170"] },
  kava: { id: 2222, symbol: "KAVA", rpc: pn("kava-evm"), aliases: ["kava evm", "2222"] },
  pulsechain: { id: 369, symbol: "PLS", rpc: pn("pulsechain"), aliases: ["pulse", "369"] },
  berachain: { id: 80094, symbol: "BERA", rpc: pn("berachain"), aliases: ["bera", "80094"] },
  soneium: { id: 1868, symbol: "ETH", rpc: pn("soneium"), aliases: ["1868"] },
  fraxtal: { id: 252, symbol: "FRXETH", rpc: pn("fraxtal"), aliases: ["252"] },
  metis: { id: 1088, symbol: "METIS", rpc: pn("metis"), aliases: ["metis andromeda", "1088"] },
  bitcoin: { id: 0, symbol: "BTC", rpc: pn("bitcoin"), aliases: ["btc", "bitcoin mainnet"], kind: "bitcoin" },
};
export function txChainOf(s: string): string | null { const k = s.trim().toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " "), id = k.match(/^(?:eip155:|chain id |chainid )?(\d+)$/)?.[1];
  return Object.entries(TX_CHAINS).find(([n, c]) => n === k || c.aliases.includes(k) || (id !== undefined && !c.kind && c.id === Number(id)))?.[0] ?? null; }
/** A transaction hash as a chain writes it: 0x and 64 hex for EVM chains, 64 hex for Bitcoin. A missing or extra 0x is fixed. */
export function txHashFor(chain: string, s: string): string | null { const h = s.trim().toLowerCase().replace(/^0x/, "");
  return /^[0-9a-f]{64}$/.test(h) ? (TX_CHAINS[chain]?.kind === "bitcoin" ? h : `0x${h}`) : null; }
export type TxHit = { hash: string; block_number: number | null; status: "confirmed" | "reverted" | "pending" | "unknown"; from: string; to: string | null; value_eth: number; value_exact: string };
export async function rpc<T>(url: string, method: string, params: unknown[], ms = 3000): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`the node answered HTTP ${r.status}`);
  const d = await r.json() as { result?: T; error?: { message: string } }; if (d.error) throw new Error(`the node said: ${d.error.message}`); return d.result as T;
}
export const isTxHash = (s: string) => /^0x[0-9a-f]{64}$/.test(s);

/** Controls are real transactions from three ages: new, 5% back and 40% back in the chain. A node that has dropped old history misses the old one,
 *  so its "not found" is not trusted. The head is read once per question and every read is made against that one node. */
export function txCheck(chain: string, url: string): Check<string, TxHit> {
  let head: Promise<number> | null = null; const headOf = () => head ??= (async () => {
    const id = parseInt(await rpc<string>(url, "eth_chainId", []), 16); if (id !== TX_CHAINS[chain].id) throw new Error(`the node at ${url} serves chain ${id}, not ${chain}`);
    return parseInt(await rpc<string>(url, "eth_blockNumber", []), 16); })();
  return { source: `${url} (${chain})`, asOf: async () => `block ${await headOf()}`,
    async lookup(hash) {
      const t = await rpc<Record<string, string> | null>(url, "eth_getTransactionByHash", [hash]); if (!t) return [];
      if (t.hash?.toLowerCase() !== hash) throw new Error(`the node answered for ${t.hash}, not ${hash}`);
      const value_exact = formatEther(BigInt(t.value)), base = { hash, from: t.from, to: t.to ?? null, value_eth: Number(value_exact), value_exact };
      if (!t.blockNumber) return [{ ...base, block_number: null, status: "pending" }];
      const r = await rpc<Record<string, string> | null>(url, "eth_getTransactionReceipt", [hash]);
      // Some free nodes keep old transactions but drop their receipts. The block is then known, and whether it succeeded is not.
      if (!r) return [{ ...base, block_number: parseInt(t.blockNumber, 16), status: "unknown" }];
      return [{ ...base, block_number: parseInt(t.blockNumber, 16), status: r.status === "0x0" ? "reverted" : "confirmed" }]; },
    async plant(q, n, seed) {
      const h = await headOf(), r = rng(seed);
      // A node that cannot read an old block gives one control fewer, which blocks a "not found" but not a "found".
      const pick = async (share: number) => { for (let k = 0; k < 4; k++) {
        const b = await rpc<{ transactions: string[] } | null>(url, "eth_getBlockByNumber", ["0x" + Math.max(1, Math.floor(h * (1 - share) - 50 - r() * 500)).toString(16), false]).catch(() => null);
        const txs = (b?.transactions ?? []).filter(x => x.toLowerCase() !== q); if (txs.length) return txs[Math.floor(r() * txs.length)].toLowerCase(); }
        return null; };
      return (await Promise.all([0.0001, 0.05, 0.4].slice(0, n).map(pick))).filter((x): x is string => !!x); },
    async dud(_q, seed) { const r = rng(seed); return "0x" + Array.from({ length: 64 }, () => Math.floor(r() * 16).toString(16)).join(""); } };
}

/** Bitcoin through a node with a full transaction index: an unknown transaction is answered "No such mempool or blockchain transaction".
 *  Controls are transactions from blocks of three ages, read from the same node. block_number is the height of the block that holds it. */
export function btcCheck(url: string): Check<string, TxHit> {
  const call = async <T>(method: string, params: unknown[]) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method, params }), signal: AbortSignal.timeout(4000) });
    const d = await r.json().catch(() => null) as { result?: T; error?: { code: number; message: string } | null } | null; if (!d) throw new Error(`the node answered HTTP ${r.status}`);
    if (d.error) { if (d.error.code === -5 && /blockchain transaction/.test(d.error.message)) return null; throw new Error(`the node said: ${d.error.message}`); } return d.result as T; };
  let head: Promise<number> | null = null; const headOf = () => head ??= call<number>("getblockcount", []).then(n => { if (!n) throw new Error("the node gave no block height"); return n; });
  return { source: `${url} (bitcoin)`, asOf: async () => `block ${await headOf()}`,
    async lookup(hash) {
      const t = await call<{ txid: string; blockhash?: string; vout: { value: number }[] } | null>("getrawtransaction", [hash, true]); if (!t) return [];
      if (t.txid !== hash) throw new Error(`the node answered for ${t.txid}, not ${hash}`);
      const sats = t.vout.reduce((a, o) => a + Math.round(o.value * 1e8), 0), value_exact = (sats / 1e8).toFixed(8), base = { hash, from: "", to: null, value_eth: Number(value_exact), value_exact };
      if (!t.blockhash) return [{ ...base, block_number: null, status: "pending" as const }];
      const b = await call<{ height: number }>("getblockheader", [t.blockhash, true]); if (!b) throw new Error("the node gave no block header");
      return [{ ...base, block_number: b.height, status: "confirmed" as const }]; },
    async plant(q, n, seed) {
      const h = await headOf(), r = rng(seed);
      const pick = async (share: number) => { const bh = await call<string>("getblockhash", [Math.max(1, Math.floor(h * (1 - share) - 5 - r() * 50))]);
        const b = await call<{ tx: string[] }>("getblock", [bh, 1]), txs = (b?.tx ?? []).slice(1).filter(x => x !== q); return txs.length ? txs[Math.floor(r() * txs.length)] : null; };
      return (await Promise.all([0.0005, 0.05, 0.4].slice(0, n).map(pick))).filter((x): x is string => !!x); },
    async dud(_q, seed) { const r = rng(seed); return Array.from({ length: 64 }, () => Math.floor(r() * 16).toString(16)).join(""); } };
}
