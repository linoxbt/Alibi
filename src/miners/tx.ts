import { type Check, rng } from "../alibi.js";
export type TxHit = { hash: string; block_number: number; status: "confirmed" | "reverted" | "pending"; from: string; to: string | null; value_eth: number };
async function rpc<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`node answered HTTP ${r.status}`);
  const d = await r.json() as { result?: T; error?: { message: string } }; if (d.error) throw new Error(d.error.message); return d.result as T;
}
/** Controls are real transactions from three ages, because pruned nodes only forget the old ones. */
export function txCheck(url: string): Check<string, TxHit> {
  return { source: url, asOf: async () => String(parseInt(await rpc<string>(url, "eth_blockNumber", []), 16)),
    async lookup(hash) {
      const t = await rpc<Record<string, string> | null>(url, "eth_getTransactionByHash", [hash]); if (!t) return [];
      if (!t.blockNumber) return [{ hash, block_number: 0, status: "pending", from: t.from, to: t.to, value_eth: Number(BigInt(t.value)) / 1e18 }];
      const r = await rpc<Record<string, string> | null>(url, "eth_getTransactionReceipt", [hash]);
      if (!r) throw new Error("this node has the transaction but no longer has its receipt");
      return [{ hash, block_number: parseInt(t.blockNumber, 16), status: r.status === "0x0" ? "reverted" : "confirmed", from: t.from, to: t.to, value_eth: Number(BigInt(t.value)) / 1e18 }]; },
    async plant(_q, n, seed) {
      const h = parseInt(await rpc<string>(url, "eth_blockNumber", []), 16), r = rng(seed), out: string[] = [];
      for (const share of [0.0001, 0.05, 0.4].slice(0, n)) for (let k = 0; k < 6; k++) {
        const b = await rpc<{ transactions: string[] } | null>(url, "eth_getBlockByNumber", ["0x" + Math.floor(h * (1 - share) - r() * 500).toString(16), false]);
        if (b?.transactions?.length) { out.push(b.transactions[Math.floor(r() * b.transactions.length)]); break; } }
      return out; },
    async dud(_q, seed) { const r = rng(seed); return "0x" + Array.from({ length: 64 }, () => Math.floor(r() * 16).toString(16)).join(""); } };
}
