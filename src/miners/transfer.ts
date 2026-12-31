import { formatUnits } from "viem";
import { type Check, rng } from "../alibi.js"; import { rpc, TX_CHAINS } from "./tx.js";

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
/** A claim to check: this transaction moved `amount` (whole tokens, optional) to `to` (optional). */
export type Claim = { hash: string; to?: string; from?: string; amount?: string; token?: string };
export type Moved = { token: string; symbol: string; decimals: number; from: string; to: string; amount: string; raw: string; kind: "native" | "erc20" };

const meta = new Map<string, Promise<{ symbol: string; decimals: number }>>();
/** A token's symbol and decimals, read from the token contract itself. A token that will not say its decimals is not guessed at. */
export function tokenMeta(url: string, token: string) {
  const k = `${url}|${token}`; let m = meta.get(k);
  if (!m) { m = (async () => {
    const d = await rpc<string>(url, "eth_call", [{ to: token, data: "0x313ce567" }, "latest"]); if (!d || d === "0x") throw new Error(`token ${token} gave no decimals`);
    const s = await rpc<string>(url, "eth_call", [{ to: token, data: "0x95d89b41" }, "latest"]).catch(() => "0x");
    return { decimals: Number(BigInt(d)), symbol: decodeSymbol(s) || token.slice(0, 10) }; })(); meta.set(k, m); m.catch(() => meta.delete(k)); }
  return m;
}
function decodeSymbol(hex: string): string {
  const h = hex.replace(/^0x/, ""); if (!h) return "";
  if (h.length >= 192) { const len = parseInt(h.slice(64, 128), 16); return Buffer.from(h.slice(128, 128 + len * 2), "hex").toString("utf8").replace(/[^\x20-\x7e]/g, ""); }
  return Buffer.from(h.slice(0, 64), "hex").toString("utf8").replace(/[^\x20-\x7e]/g, "");
}

/** Every value the transaction moved: its own native value, then each ERC-20 Transfer log, read with the token's real decimals.
 *  Returns null when the node does not have the transaction; throws when the node cannot answer. */
export async function movedBy(chain: string, url: string, hash: string): Promise<{ moved: Moved[]; status: "confirmed" | "reverted" | "pending"; block: number | null } | null> {
  const t = await rpc<Record<string, string> | null>(url, "eth_getTransactionByHash", [hash]); if (!t) return null;
  if (t.hash?.toLowerCase() !== hash) throw new Error(`the node answered for ${t.hash}, not ${hash}`);
  const C = TX_CHAINS[chain], moved: Moved[] = [];
  if (BigInt(t.value) > 0n && t.to) moved.push({ token: "native", symbol: C.symbol, decimals: 18, from: t.from.toLowerCase(), to: t.to.toLowerCase(), amount: formatUnits(BigInt(t.value), 18), raw: BigInt(t.value).toString(), kind: "native" });
  if (!t.blockNumber) return { moved, status: "pending", block: null };
  const rc = await rpc<{ status: string; logs: { address: string; topics: string[]; data: string }[] } | null>(url, "eth_getTransactionReceipt", [hash]);
  if (!rc) throw new Error("the node has the transaction but not its receipt, so its token transfers cannot be read");
  for (const l of rc.logs) if (l.topics[0] === TRANSFER && l.topics.length === 3 && l.data.length >= 66) {
    const m = await tokenMeta(url, l.address).catch(() => null); if (!m) continue;
    const raw = BigInt(l.data.slice(0, 66));
    moved.push({ token: l.address.toLowerCase(), symbol: m.symbol, decimals: m.decimals, from: "0x" + l.topics[1].slice(26).toLowerCase(), to: "0x" + l.topics[2].slice(26).toLowerCase(), amount: formatUnits(raw, m.decimals), raw: raw.toString(), kind: "erc20" }); }
  // A reverted transaction moved nothing, whatever its logs or value say.
  return { moved: rc.status === "0x0" ? [] : moved, status: rc.status === "0x0" ? "reverted" : "confirmed", block: parseInt(t.blockNumber, 16) };
}

/** True when the claimed amount equals the real one. A claim with two or more decimals is read at the precision it was written in
 *  ("1234.57" matches 1234.5678); a whole number or one decimal must match exactly, so "1" does not pass for 1.49. */
export function sameAmount(claim: string, raw: string, decimals: number): boolean {
  const c = claim.trim().replace(/[,_ ]/g, "").replace(/^\+/, ""); if (!/^\d+(\.\d+)?$/.test(c)) return false;
  const [i, f0 = ""] = c.split("."), f = f0.length > decimals ? f0.replace(/0+$/, "") : f0; if (f.length > decimals) return false;
  const unit = 10n ** BigInt(decimals - f.length), want = BigInt(i + f) * unit, have = BigInt(raw);
  return have === want || (f.length >= 2 && (have + unit / 2n) / unit * unit === want);
}

/** One check: does the transaction move the claimed amount to the claimed recipient? The lookup returns the matching movements.
 *  Controls are real transfers from blocks of three ages, claimed with their true recipient and amount. The dud is one of those
 *  transfers with its amount changed, which must not match. */
/** A token named in the claim matches by symbol (case ignored, "WETH" is not "ETH") or by contract address. */
export const tokenIs = (t: string, v: Moved) => t.toLowerCase() === v.token || t.toUpperCase() === v.symbol.toUpperCase();
const realKept = new Map<string, { at: number; claims: Promise<Claim[]> }>();
export function transferCheck(chain: string, url: string): Check<Claim, Moved> {
  let head: Promise<number> | null = null; const headOf = () => head ??= (async () => {
    const id = parseInt(await rpc<string>(url, "eth_chainId", []), 16); if (id !== TX_CHAINS[chain].id) throw new Error(`the node at ${url} serves chain ${id}, not ${chain}`);
    return parseInt(await rpc<string>(url, "eth_blockNumber", []), 16); })();
  const real = async (share: number, r: () => number, not: string): Promise<Claim | null> => { const h = await headOf();
    for (let k = 0; k < 4; k++) { const b = await rpc<{ transactions: { hash: string; to: string | null; value: string }[] } | null>(url, "eth_getBlockByNumber", ["0x" + Math.max(1, Math.floor(h * (1 - share) - 50 - r() * 500)).toString(16), true]).catch(() => null);
      const txs = (b?.transactions ?? []).filter(x => x.hash.toLowerCase() !== not && x.to);
      for (let j = 0; j < 6 && txs.length; j++) { const t = txs.splice(Math.floor(r() * txs.length), 1)[0], m = await movedBy(chain, url, t.hash.toLowerCase()).catch(() => null);
        const x = m?.moved.find(v => BigInt(v.raw) > 0n); if (x) return { hash: t.hash.toLowerCase(), to: x.to, from: x.from, amount: x.amount }; } }
    return null; };
  return { source: `${url} (${chain})`, asOf: async () => `block ${await headOf()}`,
    async lookup(q) { const m = await movedBy(chain, url, q.hash); if (!m) return [];
      return m.moved.filter(v => (!q.to || v.to === q.to.toLowerCase()) && (!q.from || v.from === q.from.toLowerCase()) && (!q.amount || sameAmount(q.amount, v.raw, v.decimals)) && (!q.token || tokenIs(q.token, v))); },
    async plant(q, n, seed) { const r = rng(seed), k = `${chain}|${url}`, c = realKept.get(k);
      // Real transfers read for the controls are kept for 10 minutes per chain and node, then read again. A read that found fewer than 3 is not kept.
      const got = c && Date.now() - c.at < 600_000 ? c.claims : Promise.all([0.0001, 0.05, 0.4].map(s => real(s, r, q.hash))).then(xs => xs.filter((x): x is Claim => !!x));
      if (got !== c?.claims) { realKept.set(k, { at: Date.now(), claims: got }); got.then(xs => { if (xs.length < 3) realKept.delete(k); }, () => realKept.delete(k)); }
      return (await got).filter(x => x.hash !== q.hash).slice(0, n).map(c => ({ hash: c.hash, ...(q.to ? { to: c.to } : {}), ...(q.from && c.from ? { from: c.from } : {}), ...(q.amount ? { amount: c.amount } : {}) })); },
    async dud(q, seed) { return dudOf(q, seed, (await this.plant(q, 3, seed))[0], async h => (await movedBy(chain, url, h))?.moved.find(v => BigInt(v.raw) > 0n) ?? null, "0x"); } };
}

/** The harmless control, written the way the question is: with an amount, a real transfer claimed at twice its amount plus a bit; with only a
 *  recipient, a real transaction claimed to pay a random address; with neither, a transaction hash nobody made. */
async function dudOf(q: Claim, seed: number, p: Claim | undefined, first: (h: string) => Promise<Moved | null>, prefix: string): Promise<Claim> {
  const r = rng(seed ^ 0x51ed27), hex = (n: number) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");
  if (!q.to && !q.amount && !q.from) return { hash: prefix + hex(64) };
  if (!p) throw new Error("no real transfer could be read for the harmless control");
  const x = await first(p.hash); if (!x) throw new Error("the transfer picked for the harmless control could not be read again");
  if (!q.amount && !q.to) return { hash: p.hash, from: prefix === "0x" ? "0x" + hex(40) : "" };
  if (!q.amount) return { hash: p.hash, to: prefix === "0x" ? "0x" + hex(40) : "bc1q" + hex(38) };
  return { hash: p.hash, ...(q.to ? { to: x.to } : {}), ...(q.from && x.from ? { from: x.from } : {}), amount: formatUnits(BigInt(x.raw) * 2n + 7n * 10n ** BigInt(Math.max(0, x.decimals - 2)), x.decimals) };
}

/** Bitcoin: the claim is checked against the transaction's outputs. Controls are outputs of real transactions from blocks of three ages. */
export function btcTransferCheck(url: string): Check<Claim, Moved> {
  const call = async <T>(method: string, params: unknown[]) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method, params }), signal: AbortSignal.timeout(5000) });
    const d = await r.json().catch(() => null) as { result?: T; error?: { code: number; message: string } | null } | null; if (!d) throw new Error(`the node answered HTTP ${r.status}`);
    if (d.error) { if (d.error.code === -5) return null; throw new Error(`the node said: ${d.error.message}`); } return d.result as T; };
  type Tx = { txid: string; vout: { value: number; scriptPubKey: { address?: string } }[] };
  const outs = (t: Tx): Moved[] => t.vout.filter(o => o.scriptPubKey.address).map(o => { const sats = BigInt(Math.round(o.value * 1e8));
    return { token: "native", symbol: "BTC", decimals: 8, from: "", to: o.scriptPubKey.address!, amount: formatUnits(sats, 8), raw: sats.toString(), kind: "native" as const }; });
  let head: Promise<number> | null = null; const headOf = () => head ??= call<number>("getblockcount", []).then(n => { if (!n) throw new Error("the node gave no height"); return n; });
  let plants: Promise<Claim[]> | null = null;
  return { source: `${url} (bitcoin)`, asOf: async () => `block ${await headOf()}`,
    async lookup(q) { const t = await call<Tx | null>("getrawtransaction", [q.hash, true]); if (!t) return [];
      return outs(t).filter(v => (!q.to || v.to === q.to) && (!q.amount || sameAmount(q.amount, v.raw, 8))); },
    plant(q, n, seed) { const r = rng(seed); return plants ??= (async () => { const h = await headOf(), out: Claim[] = [];
      for (const s of [0.0005, 0.05, 0.4].slice(0, n)) { const bh = await call<string>("getblockhash", [Math.floor(h * (1 - s) - r() * 50)]), b = await call<{ tx: string[] }>("getblock", [bh, 1]);
        const id = b!.tx.slice(1)[Math.floor(r() * (b!.tx.length - 1))], t = await call<Tx>("getrawtransaction", [id, true]), o = t ? outs(t).find(v => BigInt(v.raw) > 0n) : null;
        if (o && id !== q.hash) out.push({ hash: id, ...(q.to ? { to: o.to } : {}), ...(q.amount ? { amount: o.amount } : {}) }); }
      return out; })(); },
    async dud(q, seed) { return dudOf(q, seed, (await this.plant(q, 3, seed))[0], async h => { const t = await call<Tx>("getrawtransaction", [h, true]); return t ? outs(t).find(v => BigInt(v.raw) > 0n) ?? null : null; }, ""); } };
}

/** Which covered chain holds this hash, when the question names none. Mainnets are asked at once, each through its first node.
 *  The first that has the transaction wins. Null when none of them has it or none answered. */
export async function findChain(hash: string, ms = 2000): Promise<{ chain: string | null; asked: string[]; answered: number }> {
  const names = Object.entries(TX_CHAINS).filter(([n, c]) => !c.kind && !/sepolia|hoodi|testnet|holesky|amoy|fuji|chapel/.test(n)).map(([n]) => n);
  let answered = 0, left = names.length;
  // Stops at the first chain that has the transaction; otherwise waits for every answer, each at most `ms`.
  const chain = await new Promise<string | null>(done => { for (const n of names) rpc<{ hash?: string } | null>(TX_CHAINS[n].rpc[0], "eth_getTransactionByHash", [hash], ms)
    .then(t => { answered++; if (t?.hash?.toLowerCase() === hash) done(n); }, () => undefined).finally(() => { if (--left === 0) done(null); }); });
  return { chain, asked: names, answered };
}

/** The transaction's own facts, beside the transfers: status, block, confirmations, time, sender and target, and the fee.
 *  The fee is gas used times the price actually paid per unit of gas, plus the L1 data fee on rollups that report one.
 *  The burned part is the base fee times gas used, on chains that burn it (Ethereum and Polygon PoS). Read for context:
 *  the verdict still comes from the transfers. Null when the node does not have the transaction. */
export type Facts = { status: "succeeded" | "failed" | "pending"; block: number | null; confirmations: number | null; time: string | null;
  sender: string | null; target: string | null; nonce: number | null; gas_used: string | null; gas_price_gwei: string | null; fee: string | null; burned: string | null; symbol: string };
const BURNS = new Set(["ethereum", "polygon", "sepolia", "hoodi"]);
export async function factsOf(chain: string, url: string, hash: string): Promise<Facts | null> {
  const C = TX_CHAINS[chain];
  if (C.kind === "bitcoin") {
    const call = async <T>(method: string, params: unknown[]) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method, params }), signal: AbortSignal.timeout(5000) });
      const d = await r.json() as { result?: T; error?: { code: number; message: string } | null }; if (d.error) { if (d.error.code === -5) return null; throw new Error(d.error.message); } return d.result as T; };
    const t = await call<{ confirmations?: number; blocktime?: number; blockhash?: string; fee?: number } | null>("getrawtransaction", [hash, 2]); if (!t) return null;
    const height = t.blockhash ? (await call<{ height: number }>("getblockheader", [t.blockhash]))?.height ?? null : null;
    return { status: t.confirmations ? "succeeded" : "pending", block: height, confirmations: t.confirmations ?? 0, time: t.blocktime ? new Date(t.blocktime * 1000).toISOString() : null,
      sender: null, target: null, nonce: null, gas_used: null, gas_price_gwei: null, fee: typeof t.fee === "number" ? t.fee.toFixed(8).replace(/\.?0+$/, "") : null, burned: null, symbol: "BTC" };
  }
  const t = await rpc<Record<string, string> | null>(url, "eth_getTransactionByHash", [hash]); if (!t) return null;
  const base = { sender: t.from?.toLowerCase() ?? null, target: t.to?.toLowerCase() ?? null, nonce: t.nonce ? parseInt(t.nonce, 16) : null, symbol: C.symbol };
  if (!t.blockNumber) return { status: "pending", block: null, confirmations: 0, time: null, gas_used: null, gas_price_gwei: null, fee: null, burned: null, ...base };
  const [rc, b, head] = await Promise.all([rpc<Record<string, string> | null>(url, "eth_getTransactionReceipt", [hash]), rpc<Record<string, string> | null>(url, "eth_getBlockByNumber", [t.blockNumber, false]), rpc<string>(url, "eth_blockNumber", [])]);
  const block = parseInt(t.blockNumber, 16), gas = rc?.gasUsed ? BigInt(rc.gasUsed) : null, price = rc?.effectiveGasPrice ? BigInt(rc.effectiveGasPrice) : t.gasPrice ? BigInt(t.gasPrice) : null;
  const fee = gas !== null && price !== null ? gas * price + (rc?.l1Fee ? BigInt(rc.l1Fee) : 0n) : null, baseFee = b?.baseFeePerGas ? BigInt(b.baseFeePerGas) : null;
  const trim = (s: string) => s.includes(".") ? s.replace(/\.?0+$/, "") : s;
  return { status: !rc ? "pending" : rc.status === "0x0" ? "failed" : "succeeded", block, confirmations: Math.max(0, parseInt(head, 16) - block + 1), time: b?.timestamp ? new Date(parseInt(b.timestamp, 16) * 1000).toISOString() : null,
    gas_used: gas?.toString() ?? null, gas_price_gwei: price !== null ? trim(formatUnits(price, 9)) : null, fee: fee !== null ? trim(formatUnits(fee, 18)) : null,
    burned: gas !== null && baseFee !== null && BURNS.has(chain) ? trim(formatUnits(gas * baseFee, 18)) : null, ...base };
}
