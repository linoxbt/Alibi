import { readFileSync } from "node:fs";
import { type Check, rng } from "../alibi.js"; import { csv } from "./sanctions.js"; import { rpc, TX_CHAINS } from "./tx.js";

/** A crypto address OFAC lists, with the currency the file names for it and the entry it belongs to. */
export type Listed = { address: string; currency: string; entry_id: string; list: string; holder: string };
export type Kind = "evm" | "tron" | "btc" | "other";
export type AddrHit = Listed & { party: string };

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/** EVM and bech32 addresses are not case sensitive, so they are kept in lower case. Base58 addresses are, so they are kept as written. */
export const norm = (a: string) => /^0x[0-9a-f]{40}$/i.test(a) || /^(bc1|ltc1|tb1)/i.test(a) ? a.toLowerCase() : a;
export function kindOf(a: string): Kind {
  if (/^0x[0-9a-f]{40}$/i.test(a)) return "evm";
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)) return "tron";
  if (/^bc1[a-z0-9]{25,62}$/i.test(a) || /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a)) return "btc";
  return "other";
}

/** Every "Digital Currency Address - XXX addr" in the remarks of OFAC's SDN and non-SDN files. */
export function loadListed(dir: string): Listed[] {
  const out: Listed[] = [];
  for (const [f, list] of [["sdn.csv", "US OFAC SDN"], ["cons_prim.csv", "US OFAC non-SDN"]] as const)
    for (const r of csv(readFileSync(`${dir}/${f}`, "latin1")))
      for (const [, cur, a] of (r[11] ?? "").matchAll(/Digital Currency Address - ([A-Za-z0-9]+) ([A-Za-z0-9]{20,})/g))
        out.push({ address: norm(a), currency: cur, entry_id: r[0], list, holder: r[1] });
  return out;
}

/** Pulls what can be checked out of free text: transaction hashes, then addresses. */
export function partsOf(text: string): { hashes: string[]; addresses: string[] } {
  const hashes = [...new Set([...text.matchAll(/(?<![0-9a-zA-Z])(0x)?([0-9a-fA-F]{64})(?![0-9a-zA-Z])/g)].map(m => (m[1] ? "0x" : "") + m[2].toLowerCase()))];
  const rest = text.replace(/(0x)?[0-9a-fA-F]{64}/g, " ");
  const addresses = [...new Set([...rest.matchAll(/[A-Za-z0-9]{25,100}/g)].map(m => m[0])
    .filter(t => /^0x[0-9a-f]{40}$/i.test(t) || kindOf(t) !== "other" || (/\d/.test(t) && /[a-z]/i.test(t) && t.length >= 26)).map(norm))];
  return { hashes, addresses };
}

/** A chain named in the text ("on base", "BSC"), if any. */
export function chainHint(text: string): string | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9 ]/g, " ")} `;
  for (const [k, c] of Object.entries(TX_CHAINS)) for (const n of [k, ...c.aliases]) if (!/^\d+$/.test(n) && t.includes(` ${n} `)) return k;
  return /\bbsc\b/.test(t) ? "bnb" : /\beth\b/.test(t) ? "ethereum" : null;
}

function randomOf(kind: Kind, r: () => number): string {
  const pick = (s: string, n: number) => Array.from({ length: n }, () => s[Math.floor(r() * s.length)]).join("");
  return kind === "evm" ? "0x" + pick("0123456789abcdef", 40) : kind === "tron" ? "T" + pick(B58, 33)
    : kind === "btc" ? "bc1q" + pick("023456789acdefghjklmnpqrstuvwxyz", 38) : pick(B58, 40);
}

/** The question is the set of parties to a transaction. One lookup checks every one against OFAC's addresses.
 *  Controls are sets of the same size and kind holding one listed address among random ones; the dud holds random addresses only. */
export function txriskCheck(listed: () => Listed[], asOf: () => string | null): Check<string[], AddrHit> {
  let idx: Map<string, Listed[]> | null = null, from: Listed[] | null = null;
  const index = () => { const l = listed(); if (l !== from) { idx = new Map(); for (const x of l) idx.set(x.address, [...(idx.get(x.address) ?? []), x]); from = l; } return idx!; };
  const kindFor = (q: string[]) => kindOf(q[0] ?? "0x0000000000000000000000000000000000000000");
  return { source: "US OFAC SDN and non-SDN digital currency addresses", asOf: async () => asOf(),
    async lookup(q) { const m = index(); if (!m.size) throw new Error("the OFAC address list is empty");
      return q.flatMap(p => (m.get(norm(p)) ?? []).map(x => ({ ...x, party: p }))); },
    async plant(q, n, seed) {
      const k = kindFor(q), r = rng(seed), pool = [...new Set(listed().filter(x => kindOf(x.address) === k && !q.includes(x.address)).map(x => x.address))];
      if (!pool.length) return [];
      return Array.from({ length: Math.min(n, pool.length) }, () => {
        const set = Array.from({ length: Math.max(0, q.length - 1) }, () => randomOf(k, r)), at = Math.floor(r() * (set.length + 1));
        set.splice(at, 0, pool.splice(Math.floor(r() * pool.length), 1)[0]); return set; }); },
    async dud(q, seed) { const r = rng(seed ^ 0x2545f491), k = kindFor(q); return Array.from({ length: Math.max(1, q.length) }, () => randomOf(k, r)); } };
}

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export type Resolved = { chain: string; parties: string[]; signals: string[]; extra: number; status: "confirmed" | "reverted" | "pending" };

/** Finds an EVM transaction on one chain and lists its parties: sender, recipient, and both sides of every token Transfer log.
 *  Returns null when the node says it does not have it; throws when the node cannot answer. */
export async function resolveEvm(chain: string, hash: string): Promise<Resolved | null> {
  const C = TX_CHAINS[chain], url = (C.history ?? C.rpc)[0];
  const t = await rpc<Record<string, string> | null>(url, "eth_getTransactionByHash", [hash]); if (!t) return null;
  const parties = new Set<string>([t.from.toLowerCase(), ...(t.to ? [t.to.toLowerCase()] : [])]), signals: string[] = []; let extra = 0;
  const value = Number(BigInt(t.value)) / 1e18;
  if (!t.blockNumber) return { chain, parties: [...parties], signals: ["The transaction is not in a block yet."], extra: 0, status: "pending" };
  const [rc, code, sent] = await Promise.all([
    rpc<{ status: string; logs: { topics: string[] }[] } | null>(url, "eth_getTransactionReceipt", [hash]).catch(() => null),
    t.to ? rpc<string>(url, "eth_getCode", [t.to, "latest"]).catch(() => null) : Promise.resolve(null),
    t.to ? rpc<string>(url, "eth_getTransactionCount", [t.to, "latest"]).catch(() => null) : Promise.resolve(null)]);
  for (const l of (rc?.logs ?? []).slice(0, 40)) if (l.topics[0] === TRANSFER && l.topics.length >= 3)
    for (const tp of l.topics.slice(1, 3)) parties.add("0x" + tp.slice(26).toLowerCase());
  const status = rc?.status === "0x0" ? "reverted" : "confirmed";
  if (status === "reverted") signals.push("The transaction reverted, so it moved nothing.");
  if (value >= 100) { extra += 0.2; signals.push(`It moved ${value.toFixed(2)} ${C.symbol}, a large amount.`); }
  if (code === "0x" && sent === "0x0" && t.to) { extra += 0.15; signals.push(`The recipient ${t.to.toLowerCase()} has never sent a transaction.`); }
  if (code && code !== "0x") signals.push(`The recipient ${t.to!.toLowerCase()} is a contract.`);
  if (!rc) signals.push("The node did not return the receipt, so token transfers inside it were not read.");
  return { chain, parties: [...parties].filter(p => p !== "0x0000000000000000000000000000000000000000"), signals, extra, status };
}

/** Finds a Bitcoin transaction and lists the addresses it paid and up to 8 it spent from. */
export async function resolveBtc(hash: string): Promise<Resolved | null> {
  const url = TX_CHAINS.bitcoin.rpc[0];
  const call = async <T>(method: string, params: unknown[]) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "1.0", id: 1, method, params }), signal: AbortSignal.timeout(4000) });
    const d = await r.json().catch(() => null) as { result?: T; error?: { code: number; message: string } | null } | null; if (!d) throw new Error(`the node answered HTTP ${r.status}`);
    if (d.error) { if (d.error.code === -5) return null; throw new Error(`the node said: ${d.error.message}`); } return d.result as T; };
  type Tx = { txid: string; blockhash?: string; vin: { txid?: string; vout?: number }[]; vout: { value: number; scriptPubKey: { address?: string } }[] };
  const t = await call<Tx | null>("getrawtransaction", [hash, true]); if (!t) return null;
  const parties = new Set(t.vout.map(o => o.scriptPubKey.address).filter((a): a is string => !!a));
  const prev = await Promise.all(t.vin.filter(i => i.txid).slice(0, 8).map(i => call<Tx | null>("getrawtransaction", [i.txid, true]).then(p => p?.vout[i.vout!]?.scriptPubKey.address).catch(() => undefined)));
  for (const a of prev) if (a) parties.add(a);
  const signals = t.vin.length > 8 ? [`Only 8 of its ${t.vin.length} inputs were traced back to an address.`] : [];
  const btc = t.vout.reduce((a, o) => a + o.value, 0); let extra = 0;
  if (btc >= 10) { extra += 0.2; signals.push(`It moved ${btc.toFixed(4)} BTC, a large amount.`); }
  return { chain: "bitcoin", parties: [...parties].map(norm), signals, extra, status: t.blockhash ? "confirmed" : "pending" };
}

export const LEVELS = [[0.3, "LOW"], [0.6, "MEDIUM"], [0.85, "HIGH"], [Infinity, "CRITICAL"]] as const;
export const levelOf = (s: number) => LEVELS.find(([t]) => s < t)![1];
