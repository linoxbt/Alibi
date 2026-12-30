import { beforeAll, expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { blocklistCheck, blp, isStale } from "../src/miners/blocklists.js"; import { lists } from "../src/miners/threat.js";
// Cloudflare's resolver blocks only its own test names here.
const cf = (async (u: string) => new Response(JSON.stringify({ Status: 0, Answer: [{ data: u.includes("testcategory") ? "0.0.0.0" : "93.184.215.14" }] }))) as unknown as typeof fetch;
beforeAll(() => { lists.phish = new Set(Array.from({ length: 40 }, (_, i) => `phish${i}.example.net`)); lists.fetched.phish = new Date().toISOString();
  blp.domains = new Map(Array.from({ length: 40 }, (_, i) => [`scam${i}.example.org`, "scam"] as [string, string])); blp.modified = "2026-07-06T00:40:29Z"; });
test("a domain under a listed name is flagged, with the list that flags it", async () => {
  const v = await withAlibi(blocklistCheck(cf), "login.phish3.example.net"); expect(v.status).toBe("found"); expect(v.hits.map(h => h.list)).toEqual(["Phishing.Database"]); });
test("a clean domain is clear only after one control from each of the 3 lists was caught", async () => {
  const v = await withAlibi(blocklistCheck(cf), "good.example.com"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3);
  expect(v.alibi.controls.some(x => x.startsWith("phish"))).toBe(true); expect(v.alibi.controls.some(x => x.startsWith("scam"))).toBe(true); });
test("an empty list or a broken lookup cannot clear", async () => {
  const keep = blp.domains; blp.domains = new Map(); expect((await withAlibi(blocklistCheck(cf), "good.example.com")).status).toBe("cannot_clear"); blp.domains = keep;
  expect((await withAlibi({ ...blocklistCheck(cf), lookup: async () => [] }, "good.example.com")).status).toBe("cannot_clear"); });
test("a list older than 30 days is stale", () => { expect(isStale("2026-07-06T00:40:29Z")).toBe(true); expect(isStale(new Date().toISOString())).toBe(false); expect(isStale(null)).toBe(true); });
