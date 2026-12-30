import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { balanceCheck, chainOf, CONTROLS, type At } from "../src/miners/balance.js";
const held = new Set(Object.values(CONTROLS).flatMap(a => Object.values(a).flat()).map(a => a.toLowerCase()));
const fakeAt = (getBalance: (a: string) => Promise<bigint>): At => ({ client: { getBalance: ({ address }: { address: string }) => getBalance(address) } as any, block: 100n, time: "2026-12-30T00:00:00.000Z", rpc: "fake" });
const coin = { kind: "coin" as const, symbol: "ETH", decimals: 18 };
test("chain names are read in the forms people write them", () => { expect(chainOf("Ethereum")).toBe("ethereum"); expect(chainOf("BSC")).toBe("bnb"); expect(chainOf("arbitrum-one")).toBe("arbitrum"); expect(chainOf("8453")).toBe("base"); expect(chainOf("solana")).toBeNull(); });
test("a balance is read in whole coins, not wei", async () => {
  const v = await withAlibi(balanceCheck("ethereum", coin, fakeAt(async a => held.has(a.toLowerCase()) ? 10n ** 18n : a === "0x1111111111111111111111111111111111111111" ? 2500000000000000000n : 0n)), "0x1111111111111111111111111111111111111111" as any);
  expect(v.status).toBe("found"); expect(v.hits[0].balance).toBe(2.5); expect(v.hits[0].balance_exact).toBe("2.5"); });
test("an empty wallet is clear only when the controls are caught", async () => {
  const v = await withAlibi(balanceCheck("ethereum", coin, fakeAt(async a => held.has(a.toLowerCase()) ? 1n : 0n)), "0x2222222222222222222222222222222222222222" as any);
  expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("a node that reads 0 for everyone cannot clear a wallet", async () => expect((await withAlibi(balanceCheck("ethereum", coin, fakeAt(async () => 0n)), "0x2222222222222222222222222222222222222222" as any)).status).toBe("cannot_clear"));
test("a node that fails cannot clear a wallet", async () => expect((await withAlibi(balanceCheck("ethereum", coin, fakeAt(async () => { throw new Error("down"); })), "0x2222222222222222222222222222222222222222" as any)).status).toBe("cannot_clear"));
test("a token contract the miner does not list has no controls, so a zero is not cleared", async () => {
  const t = { kind: "token" as const, symbol: "XYZ", decimals: 18, address: "0x3333333333333333333333333333333333333333" as const };
  const at = { ...fakeAt(async () => 0n), client: { readContract: async () => 0n } as any };
  expect((await withAlibi(balanceCheck("ethereum", t, at), "0x2222222222222222222222222222222222222222" as any)).status).toBe("cannot_clear"); });
