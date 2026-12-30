import { afterEach, expect, test, vi } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { txCheck } from "../src/miners/tx.js";
// A fake Base node: every block holds one transaction named after its number. `forget` makes it answer null for every transaction, as a pruned or broken node does.
const h = (n: number) => "0x" + n.toString(16).padStart(64, "0");
function node(o: { forget?: boolean; noReceipt?: boolean; chain?: number } = {}) {
  return (async (_u: string, init: { body: string }) => { const { method, params } = JSON.parse(init.body); const ok = (result: unknown) => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
    if (method === "eth_chainId") return ok("0x" + (o.chain ?? 8453).toString(16)); if (method === "eth_blockNumber") return ok("0xf4240");
    if (method === "eth_getBlockByNumber") return ok({ transactions: [h(parseInt(params[0], 16))] });
    const n = parseInt(params[0], 16), real = n > 0 && n <= 1_000_000;
    if (method === "eth_getTransactionByHash") return ok(o.forget || !real ? null : { hash: params[0], blockNumber: "0x" + n.toString(16), from: "0xaa", to: "0xbb", value: "0xde0b6b3a7640000" });
    if (method === "eth_getTransactionReceipt") return ok(o.noReceipt ? null : { status: n % 2 ? "0x1" : "0x0" });
    return ok(null); }) as unknown as typeof fetch; }
afterEach(() => vi.unstubAllGlobals());
test("a real transaction is found with its block, and a made-up one is not_found after 3 of 3 controls", async () => {
  vi.stubGlobal("fetch", node()); const f = await withAlibi(txCheck("base", "x"), h(999_001));
  expect(f.status).toBe("found"); expect(f.hits[0]).toMatchObject({ block_number: 999_001, status: "confirmed", value_eth: 1 });
  const v = await withAlibi(txCheck("base", "x"), "0x" + "ab".repeat(32)); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("a node that has forgotten transactions cannot say not_found", async () => {
  vi.stubGlobal("fetch", node({ forget: true })); expect((await withAlibi(txCheck("base", "x"), "0x" + "ab".repeat(32))).status).toBe("cannot_clear"); });
test("a node that serves another chain is refused", async () => {
  vi.stubGlobal("fetch", node({ chain: 1 })); expect((await withAlibi(txCheck("base", "x"), h(5))).status).toBe("cannot_clear"); });
test("without a receipt the block is given and success is unknown", async () => {
  vi.stubGlobal("fetch", node({ noReceipt: true })); const f = await withAlibi(txCheck("base", "x"), h(12));
  expect(f.hits[0]).toMatchObject({ block_number: 12, status: "unknown" }); });
test("chains are found by name, alias, number or eip155 id, and hashes are written the way each chain writes them", async () => {
  const { txChainOf, txHashFor } = await import("../src/miners/tx.js");
  expect(txChainOf("Ethereum-Sepolia")).toBe("sepolia"); expect(txChainOf("eip155:11155111")).toBe("sepolia"); expect(txChainOf("8453")).toBe("base");
  expect(txChainOf("AVAX")).toBe("avalanche"); expect(txChainOf("BTC")).toBe("bitcoin"); expect(txChainOf("solana")).toBeNull();
  const h = "ab".repeat(32);
  expect(txHashFor("ethereum", h)).toBe(`0x${h}`); expect(txHashFor("ethereum", `0X${h.toUpperCase()}`)).toBe(`0x${h}`); expect(txHashFor("bitcoin", `0x${h}`)).toBe(h); expect(txHashFor("ethereum", "0x1234")).toBeNull(); });
