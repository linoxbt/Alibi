import { expect, test, vi } from "vitest";
import { withAlibi } from "../src/alibi.js";
import { sameAmount, tokenIs, transferCheck } from "../src/miners/transfer.js";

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
