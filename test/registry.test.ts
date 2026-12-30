import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { longForm, nameKey, registryCheck, whereOf } from "../src/miners/registry.js";
test("countries and US states are read in common spellings, with today's codes", () => {
  expect(whereOf("Germany")?.country).toBe("DE"); expect(whereOf("UK")?.country).toBe("GB"); expect(whereOf("no")?.country).toBe("NO");
  expect(whereOf("Delaware")).toMatchObject({ country: "US", region: "US-DE" }); expect(whereOf("Narnia")).toBeNull(); });
test("legal forms compare in either spelling", () => {
  expect(nameKey("Siemens Aktiengesellschaft")).toBe(nameKey("SIEMENS AG")); expect(nameKey("Apple Inc.")).toBe(nameKey("apple incorporated"));
  expect(nameKey("Équinor ASA")).toBe(nameKey("EQUINOR ALLMENNAKSJESELSKAP")); expect(longForm("Siemens AG")).toBe("Siemens Aktiengesellschaft"); });
test("a lookup that finds nothing, or a register that fails, cannot clear", async () => {
  const c = registryCheck(whereOf("Norway")!);
  expect((await withAlibi({ ...c, plant: async () => ["A AS", "B AS", "C AS"], lookup: async () => [] }, "Quillfern Optics AS")).status).toBe("cannot_clear");
  expect((await withAlibi({ ...c, plant: async () => ["A AS", "B AS", "C AS"], lookup: async () => { throw new Error("HTTP 503"); } }, "Quillfern Optics AS")).status).toBe("cannot_clear"); });
