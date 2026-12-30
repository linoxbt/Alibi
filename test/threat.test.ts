import { beforeAll, expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { indicatorCheck, kindOf, lists } from "../src/miners/threat.js";
const noCf = (async () => new Response(JSON.stringify({ Status: 0, Answer: [] }), { status: 200 })) as unknown as typeof fetch;
const cf = (async (u: string) => new Response(JSON.stringify({ Status: 0, Answer: u.includes("testcategory") ? [{ data: "0.0.0.0" }] : [{ data: "93.184.215.14" }] }), { status: 200 })) as unknown as typeof fetch;
beforeAll(() => { lists.ipsum = new Map(Array.from({ length: 50 }, (_, i) => [`203.0.113.${i}`, 6] as [string, number])); lists.ipsum.set("198.51.100.7", 1);
  lists.tor = new Set(["203.0.113.5"]); lists.phish = new Set(Array.from({ length: 50 }, (_, i) => `bad${i}.example.net`)); lists.kev = new Set(["CVE-2021-44228", "CVE-2023-4863", "CVE-2024-3094", "CVE-2019-0708"]); });
test("indicators are sorted by kind", () => { expect(kindOf("8.8.8.8")?.kind).toBe("ip"); expect(kindOf("cve-2021-44228")).toEqual({ kind: "cve", value: "CVE-2021-44228" });
  expect(kindOf("https://www.Example.com/x")).toEqual({ kind: "domain", value: "example.com" }); expect(kindOf("d41d8cd98f00b204e9800998ecf8427e")?.kind).toBe("hash"); expect(kindOf("Lazarus Group")?.kind).toBe("actor"); });
test("a listed address is flagged and a clean one is clear", async () => {
  expect((await withAlibi(indicatorCheck("ip"), "203.0.113.9")).status).toBe("found");
  const v = await withAlibi(indicatorCheck("ip"), "192.0.2.1"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("an address on one list only is not counted as flagged", async () => expect((await withAlibi(indicatorCheck("ip"), "198.51.100.7")).status).toBe("clear"));
test("a domain is clear only when Cloudflare's resolver also caught its test name", async () => {
  expect((await withAlibi(indicatorCheck("domain", cf), "good.example.org")).status).toBe("clear");
  expect((await withAlibi(indicatorCheck("domain", noCf), "good.example.org")).status).toBe("cannot_clear"); });
test("an empty list cannot clear anything", async () => { const keep = lists.kev; lists.kev = new Set(); expect((await withAlibi(indicatorCheck("cve"), "CVE-2020-0001")).status).toBe("cannot_clear"); lists.kev = keep; });
