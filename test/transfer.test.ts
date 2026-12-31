import { expect, test, vi } from "vitest";
import { withAlibi } from "../src/alibi.js";
import { factsOf, sameAmount, tokenIs, transferCheck } from "../src/miners/transfer.js";

test("amounts match at the precision they were written in, and whole numbers must be exact", () => {
  expect(sameAmount("250", "250000000", 6)).toBe(true); expect(sameAmount("250.00", "250000000", 6)).toBe(true);
  expect(sameAmount("1,234.57", "1234567800", 6)).toBe(true); expect(sameAmount("1234.5678", "1234567800", 6)).toBe(true);
  expect(sameAmount("1", "1490000", 6)).toBe(false); expect(sameAmount("1.5", "1490000", 6)).toBe(false);
  expect(sameAmount("0.0000001", "0", 6)).toBe(false); expect(sameAmount("abc", "1", 6)).toBe(false);
  expect(sameAmount("0.5", "500000000000000000", 18)).toBe(true);
});
test("a token is named by symbol or contract, and WETH is not ETH", () => {
  const m = { token: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", symbol: "WETH", decimals: 18, from: "", to: "", amount: "1", raw: "1", kind: "erc20" as const };
  expect(tokenIs("weth", m)).toBe(true); expect(tokenIs("ETH", m)).toBe(false); expect(tokenIs("0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", m)).toBe(true);
});
test("a broken node answers cannot_clear, never 'not paid'", async () => {
  vi.stubGlobal("fetch", (async () => new Response("down", { status: 503 })) as unknown as typeof fetch);
  try { for (const q of [{ hash: "0x" + "ab".repeat(32) }, { hash: "0x" + "ab".repeat(32), to: "0x" + "11".repeat(20), amount: "5" }])
    expect((await withAlibi(transferCheck("ethereum", "https://node.invalid"), q)).status).toBe("cannot_clear"); }
  finally { vi.unstubAllGlobals(); }
});
test("a claimed sender must match, and the chain finder reports a hash no chain has", async () => {
  const A = "0x" + "aa".repeat(20), B = "0x" + "bb".repeat(20), H = "0x" + "cd".repeat(32);
  const fake = (async (_u: string, init: { body: string }) => { const { method, params } = JSON.parse(init.body);
    const result = method === "eth_getTransactionByHash" ? (params[0] === H ? { hash: H, from: A, to: B, value: "0xde0b6b3a7640000", blockNumber: "0x10" } : null)
      : method === "eth_getTransactionReceipt" ? { status: "0x1", logs: [] } : null;
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result })); }) as unknown as typeof fetch;
  vi.stubGlobal("fetch", fake);
  try { const { findChain } = await import("../src/miners/transfer.js"), chk = transferCheck("ethereum", "https://node.invalid");
    expect(await chk.lookup({ hash: H, from: A, to: B, amount: "1" })).toHaveLength(1);
    expect(await chk.lookup({ hash: H, from: B, to: B, amount: "1" })).toHaveLength(0);
    expect((await findChain("0x" + "ef".repeat(32), 500)).chain).toBeNull(); }
  finally { vi.unstubAllGlobals(); }
});
test("the facts give status, confirmations, the fee paid and the burned base fee, and a failed one says failed", async () => {
  const H = "0x" + "ab".repeat(32);
  const node = (status: string) => vi.fn(async (_u: unknown, init?: { body?: string }) => { const { method } = JSON.parse(init!.body!); const result = ({
    eth_getTransactionByHash: { hash: H, from: "0xAAAA000000000000000000000000000000000001", to: "0xbbbb000000000000000000000000000000000002", nonce: "0x7", blockNumber: "0x64", gasPrice: "0x1" },
    eth_getTransactionReceipt: { status, gasUsed: "0x5208", effectiveGasPrice: "0x4a817c800" },
    eth_getBlockByNumber: { timestamp: "0x6553f100", baseFeePerGas: "0x3b9aca00" },
    eth_blockNumber: "0x6d" } as Record<string, unknown>)[method]; return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result })); });
  vi.stubGlobal("fetch", node("0x1"));
  const f = await factsOf("ethereum", "http://node", H);
  expect(f).toMatchObject({ status: "succeeded", block: 100, confirmations: 10, sender: "0xaaaa000000000000000000000000000000000001", nonce: 7, gas_used: "21000", gas_price_gwei: "20", fee: "0.00042", burned: "0.000021", symbol: "ETH" });
  expect(f?.time).toBe("2023-11-14T22:13:20.000Z");
  vi.stubGlobal("fetch", node("0x0")); expect((await factsOf("ethereum", "http://node", H))?.status).toBe("failed");
  vi.stubGlobal("fetch", node("0x1")); expect((await factsOf("base", "http://node", H))?.burned).toBeNull();
  vi.unstubAllGlobals();
});
