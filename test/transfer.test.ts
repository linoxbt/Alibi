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
