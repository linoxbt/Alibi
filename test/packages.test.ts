import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { dedupe, findVersion, packagesCheck, parseTarget, worst } from "../src/miners/packages.js";
test("targets are read in the common spellings", () => {
  expect(parseTarget("lodash@4.17.15")).toEqual({ eco: null, name: "lodash", version: "4.17.15" }); expect(parseTarget("requests==2.19.0")).toEqual({ eco: "PyPI", name: "requests", version: "2.19.0" });
  expect(parseTarget("pkg:npm/%40babel%2Ftraverse@7.23.2")).toEqual({ eco: "npm", name: "@babel/traverse", version: "7.23.2" }); expect(parseTarget("pypi:Django 3.0")).toEqual({ eco: "PyPI", name: "Django", version: "3.0" });
  expect(parseTarget("express")).toEqual({ eco: null, name: "express", version: null }); expect(parseTarget("https://example.com")).toBeNull(); });
test("the same flaw under several ids is counted once, and PyPI versions match with or without .0", () => {
  expect(dedupe([{ id: "GHSA-1", aliases: ["CVE-1"], severity: "HIGH", summary: "" }, { id: "PYSEC-1", aliases: ["CVE-1"], severity: null, summary: "" }, { id: "GHSA-2", aliases: [], severity: "LOW", summary: "" }]).length).toBe(2);
  expect(worst([{ id: "a", aliases: [], severity: "LOW", summary: "" }, { id: "b", aliases: [], severity: "CRITICAL", summary: "" }])).toBe("CRITICAL");
  expect(findVersion("PyPI", new Set(["2.2", "3.0.1"]), "2.2.0")).toBe("2.2"); expect(findVersion("npm", new Set(["2.2"]), "2.2.0")).toBeNull(); });
test("a lookup that finds nothing for every control, or fails, cannot clear", async () => {
  const c = packagesCheck(), p = { eco: "npm" as const, name: "x", version: "1.0.0" };
  expect((await withAlibi({ ...c, lookup: async () => [] }, p)).status).toBe("cannot_clear");
  expect((await withAlibi({ ...c, lookup: async () => { throw new Error("api.osv.dev answered HTTP 503"); } }, p)).status).toBe("cannot_clear"); });
