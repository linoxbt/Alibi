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

import { combine, readText, RULES, textCheck } from "../src/miners/txrisk.js";
test("every red-flag rule fires on its own examples, and only on words, not on a plain sentence", () => {
  for (const r of RULES) for (const e of r.examples) expect(readText(e).map(h => h.rule), `${r.id}: ${e}`).toContain(r.id);
  for (const p of ["A payment was made on Tuesday afternoon.", "The transfer went out from the business account. It was 120 dollars for office chairs."]) expect(readText(p)).toEqual([]);
});
test("a negation just before a match stops the rule", () => {
  expect(readText("no mixer was used and the wallet is not new").map(h => h.rule)).not.toContain("mixer");
  expect(readText("the funds went through a mixer").map(h => h.rule)).toContain("mixer");
});
test("a threshold named in the text is not read as the amount moved", () => {
  expect(readText("a wire just under $10,000").some(h => h.rule === "large_amount")).toBe(false);
  expect(readText("a wire of $250,000").find(h => h.rule === "large_amount")?.weight).toBe(0.2);
});
test("weights combine without passing 1", () => { expect(combine([])).toBe(0); expect(combine([0.5, 0.5])).toBeCloseTo(0.75); expect(combine([0.97, 0.9, 0.9])).toBeLessThan(1); });
test("the description check clears only with its planted red flags caught, and a broken reader is refused", async () => {
  const ok = await withAlibi(textCheck(), "Paid the rent for March to the landlord."); expect(ok.status).toBe("clear"); expect(ok.alibi.caught).toBe(3);
  const broken = { ...textCheck(), lookup: async () => [] }; expect((await withAlibi(broken, "Paid the rent for March.")).status).toBe("cannot_clear");
  const thrown = { ...textCheck(), lookup: async () => { throw new Error("rules not loaded"); } }; expect((await withAlibi(thrown, "Paid the rent.")).status).toBe("cannot_clear");
});
