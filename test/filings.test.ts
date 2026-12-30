import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { filingsCheck, periodOf, phrase } from "../src/miners/filings.js";
const now = new Date("2026-12-30T12:00:00Z");
test("periods are read in common forms, and nonsense is refused", () => {
  expect(periodOf("last 12 months", now)).toMatchObject({ from: "2025-12-30", to: "2026-12-30" }); expect(periodOf("past 30 days", now)?.from).toBe("2026-11-30");
  expect(periodOf("2026-Q3", now)).toMatchObject({ from: "2026-07-01", to: "2026-09-30" }); expect(periodOf("Q1 2025", now)).toMatchObject({ from: "2025-01-01", to: "2025-03-31" });
  expect(periodOf("2026-02", now)).toMatchObject({ from: "2026-02-01", to: "2026-02-28" }); expect(periodOf("2024", now)).toMatchObject({ from: "2024-01-01", to: "2024-12-31" });
  expect(periodOf("2026-01-01 to 2026-06-30", now)).toMatchObject({ from: "2026-01-01", to: "2026-06-30" }); expect(periodOf("2026-06-30 to 2026-01-01", now)).toBeNull();
  expect(periodOf("nonsense", now)).toBeNull(); expect(periodOf("2026-13", now)).toBeNull(); });
test("a name is searched as one exact phrase", () => { expect(phrase(' Acme  "Corp" ')).toBe('"Acme Corp"'); });
test("a lookup that finds nothing, or a source that fails, cannot clear", async () => {
  const c = filingsCheck(periodOf("2026", now)!), plant = async () => ["a", "b", "c"];
  expect((await withAlibi({ ...c, plant, lookup: async () => [] }, "Acme")).status).toBe("cannot_clear");
  expect((await withAlibi({ ...c, plant, lookup: async () => { throw new Error("HTTP 503"); } }, "Acme")).status).toBe("cannot_clear"); });
