import { expect, test } from "vitest"; import { loadUk, loadEu, sanctionsCheck } from "../src/miners/sanctions.js"; import { withAlibi } from "../src/alibi.js";
const uk = loadUk("test/fixtures"), eu = loadEu("test/fixtures");
test("UK rows join Name 1 to 5 before the surname in Name 6, drop repeats and empty names", () => {
  expect(uk.map(e => [e.id, e.name, e.alias, e.person])).toEqual([["TST0001", "Miroslav RADIC", false, true], ["TST0001", "Miro RADICH", true, true], ["TST0002", "PALEA D.O.O.", false, false]]); });
test("EU primary name is the untagged Latin name with a surname, not the first alias", () => {
  expect(eu.filter(e => !e.alias).map(e => e.name)).toEqual(["Ivan Testović", "VELINVESTMENT D.O.O."]); expect(eu.filter(e => e.alias).map(e => e.name)).toEqual(["Abu Test", "Иван Тестович"]); });
test("UK and EU names are found with dots, case and accents changed", async () => {
  const c = sanctionsCheck([...uk, ...eu], "test");
  for (const q of ["radic miroslav", "PALEA DOO", "ivan testovic", "Velinvestment d o o"]) expect((await c.lookup(q)).length).toBeGreaterThan(0); });
test("a reply names every list it read", async () => {
  const c = sanctionsCheck([...uk, ...eu], "test"); expect(c.source).toBe("UK Sanctions List, EU Financial Sanctions"); expect((await withAlibi(c, "PALEA DOO")).status).not.toBe("clear"); });
