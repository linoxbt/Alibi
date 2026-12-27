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
import { staleLists, oldest } from "../src/lists.js";
const now = Date.parse("2026-12-27T12:00:00Z"), meta = { "a.csv": { fetched_at: "2026-12-27T06:00:00Z", last_modified: "Fri, 18 Dec 2026 16:32:31 GMT" }, "b.xml": { fetched_at: "2026-12-24T06:00:00Z", last_modified: "Wed, 16 Dec 2026 17:00:58 GMT" } };
test("a list is in date for 72 hours after its last good download", () => { expect(staleLists(meta, ["a.csv"], now)).toEqual([]); expect(staleLists(meta, ["b.xml"], now)).toEqual(["b.xml was last downloaded 78 hours ago"]); });
test("a list that was never downloaded counts as down", () => expect(staleLists(meta, ["c.csv"], now)).toEqual(["c.csv was never downloaded"]));
test("the source date is the oldest list", () => { expect(oldest(meta, ["a.csv", "b.xml"])).toBe("Wed, 16 Dec 2026 17:00:58 GMT"); expect(oldest(meta, ["a.csv", "c.csv"])).toBeNull(); });
