import { formatEther } from "viem";
import { type Check, rng } from "../alibi.js"; import { CHAINS } from "./balance-chains.js";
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
    const id = parseInt(await rpc<string>(url, "eth_chainId", []), 16); if (id !== CHAINS[chain].id) throw new Error(`the node at ${url} serves chain ${id}, not ${chain}`);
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
      const pick = async (share: number) => { for (let k = 0; k < 4; k++) {
        const b = await rpc<{ transactions: string[] } | null>(url, "eth_getBlockByNumber", ["0x" + Math.max(1, Math.floor(h * (1 - share) - 50 - r() * 500)).toString(16), false]);
        const txs = (b?.transactions ?? []).filter(x => x.toLowerCase() !== q); if (txs.length) return txs[Math.floor(r() * txs.length)].toLowerCase(); }
        return null; };
      return (await Promise.all([0.0001, 0.05, 0.4].slice(0, n).map(pick))).filter((x): x is string => !!x); },
    async dud(_q, seed) { const r = rng(seed); return "0x" + Array.from({ length: 64 }, () => Math.floor(r() * 16).toString(16)).join(""); } };
}
