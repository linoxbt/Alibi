import { beforeAll, expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { blocklistCheck, blp, isStale } from "../src/miners/blocklists.js"; import { lists } from "../src/miners/threat.js";
// Cloudflare's resolver blocks only its own test names here, and Quad9 only its own: NXDOMAIN with no authority record, which Google resolves.
const q9 = async (h: string) => { const a = new Uint8Array(12); a[3] = h === "isitblocked.org" ? 3 : 0; return a; };
const cf = (async (u: string) => new Response(JSON.stringify({ Status: 0, Answer: [{ data: u.includes("testcategory") ? "0.0.0.0" : "93.184.215.14" }] }))) as unknown as typeof fetch;
beforeAll(() => { lists.phish = new Set(Array.from({ length: 40 }, (_, i) => `phish${i}.example.net`)); lists.fetched.phish = new Date().toISOString();
  blp.domains = new Map(Array.from({ length: 40 }, (_, i) => [`scam${i}.example.org`, "scam"] as [string, string])); blp.modified = "2026-07-06T00:40:29Z"; });
test("a domain under a listed name is flagged, with the list that flags it", async () => {
  const v = await withAlibi(blocklistCheck(cf, undefined, q9), "login.phish3.example.net"); expect(v.status).toBe("found"); expect(v.hits.map(h => h.list)).toEqual(["Phishing.Database"]); });
test("a clean domain is clear only after 3 controls, each from a different source, were caught", async () => {
  for (let i = 0; i < 4; i++) { const v = await withAlibi(blocklistCheck(cf, undefined, q9), "good.example.com"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3);
    const from = [v.alibi.controls.some(x => x.startsWith("phish")), v.alibi.controls.some(x => x.startsWith("scam")), v.alibi.controls.some(x => x.includes("testcategory")), v.alibi.controls.includes("isitblocked.org")];
    expect(from.filter(Boolean).length).toBe(3); } });
test("Quad9's block is counted as a fourth source", async () => {
  const v = await withAlibi(blocklistCheck(cf, undefined, q9), "isitblocked.org"); expect(v.hits.map(h => h.list)).toEqual(["Quad9"]); });
test("an empty list or a broken lookup cannot clear", async () => {
  const keep = blp.domains; blp.domains = new Map(); expect((await withAlibi(blocklistCheck(cf, undefined, q9), "good.example.com")).status).toBe("cannot_clear"); blp.domains = keep;
  expect((await withAlibi({ ...blocklistCheck(cf, undefined, q9), lookup: async () => [] }, "good.example.com")).status).toBe("cannot_clear"); });
test("a list older than 30 days is stale", () => { expect(isStale("2026-07-06T00:40:29Z")).toBe(true); expect(isStale(new Date().toISOString())).toBe(false); expect(isStale(null)).toBe(true); });
test("DNS4EU's block page address counts as a block, and an ordinary address does not", async () => {
  const { dns4euBlocks } = await import("../src/miners/blocklists.js");
  const answer = (ip: number[]) => { const q = [7, ...Buffer.from("example"), 3, ...Buffer.from("com"), 0, 0, 1, 0, 1];
    return new Uint8Array([0, 0, 0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0, ...q, 0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, ...ip]); };
  const fake = (ip: number[]) => (async () => new Response(answer(ip), { status: 200 })) as unknown as typeof fetch;
  expect(await dns4euBlocks("example.com", fake([51, 15, 69, 11]))).toBe(true);
  expect(await dns4euBlocks("example.com", fake([93, 184, 216, 34]))).toBe(false);
  await expect(dns4euBlocks("example.com", (async () => new Response("no", { status: 503 })) as unknown as typeof fetch)).rejects.toThrow("HTTP 503"); });
