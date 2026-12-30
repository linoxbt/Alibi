import { expect, test } from "vitest";
import { withAlibi } from "../src/alibi.js";
import { chainHint, kindOf, levelOf, type Listed, norm, partsOf, txriskCheck } from "../src/miners/txrisk.js";

const L = (address: string, currency = "ETH"): Listed => ({ address: norm(address), currency, entry_id: "1", list: "US OFAC SDN", holder: "TEST" });
const listed = [L("0x" + "ab".repeat(20)), L("0x" + "cd".repeat(20)), L("0x" + "ef".repeat(20)), L("0x" + "12".repeat(20)),
  L("T" + "A".repeat(33), "TRX"), L("T" + "B".repeat(33), "TRX"), L("T" + "C".repeat(33), "TRX")];

test("hashes and addresses are pulled out of free text, and a chain name is noticed", () => {
  const h = "0x" + "a1".repeat(32), a = "0x" + "Bc".repeat(20);
  expect(partsOf(`please check ${h} sent to ${a}`)).toEqual({ hashes: [h], addresses: [a.toLowerCase()] });
  expect(partsOf("a1".repeat(32)).hashes).toEqual(["a1".repeat(32)]);
  expect(partsOf("hello there, nothing to see").addresses).toEqual([]);
  expect(chainHint("tx on Base please")).toBe("base"); expect(chainHint("BSC transfer")).toBe("bnb"); expect(chainHint("no chain here")).toBeNull();
  expect(kindOf("T" + "A".repeat(33))).toBe("tron"); expect(kindOf("bc1q" + "q".repeat(38))).toBe("btc"); expect(kindOf(a)).toBe("evm");
});
test("a listed party is found in any case, an unlisted set is cleared only with every control caught", async () => {
  const c = txriskCheck(() => listed, () => "2026-12-30");
  const hit = await withAlibi(c, ["0x" + "99".repeat(20), "0x" + "AB".repeat(20)]);
  expect(hit.status).toBe("found"); expect(hit.hits[0].party).toBe("0x" + "AB".repeat(20));
  const ok = await withAlibi(c, ["0x" + "99".repeat(20)]); expect(ok.status).toBe("clear"); expect(ok.alibi.caught).toBe(3);
  const tron = await withAlibi(c, ["T" + "D".repeat(33)]); expect(tron.status).toBe("clear");
});
test("a broken or empty list answers cannot_clear, never clear", async () => {
  const broken = txriskCheck(() => { throw new Error("the OFAC file is out of date"); }, () => null);
  expect((await withAlibi(broken, ["0x" + "99".repeat(20)])).status).toBe("cannot_clear");
  expect((await withAlibi(txriskCheck(() => [], () => null), ["0x" + "99".repeat(20)])).status).toBe("cannot_clear");
  // Too few listed addresses of the question's kind to plant three controls: no clear.
  expect((await withAlibi(txriskCheck(() => listed, () => null), ["bc1q" + "q".repeat(38)])).status).toBe("cannot_clear");
});
test("scores map to the contract's four grades", () => {
  expect(levelOf(0.05)).toBe("LOW"); expect(levelOf(0.4)).toBe("MEDIUM"); expect(levelOf(0.84)).toBe("HIGH"); expect(levelOf(0.97)).toBe("CRITICAL");
});
