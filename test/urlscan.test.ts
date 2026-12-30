import { beforeAll, expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { lists } from "../src/miners/threat.js"; import { EICAR, isPrivate, urlCheck, urlOf, type Fetched } from "../src/miners/urlscan.js";
const cf = (async (u: string) => new Response(JSON.stringify({ Status: 0, Answer: u.includes("testcategory") ? [{ data: "0.0.0.0" }] : [{ data: "93.184.215.14" }] }), { status: 200 })) as unknown as typeof fetch;
const page = (body: string): Fetched => ({ status: 200, finalUrl: "", hops: [], body: Buffer.from(body), type: "text/html" });
const web = async (u: URL) => page(u.hostname.includes("eicar") ? EICAR : "<html>hello</html>");
beforeAll(() => { lists.phish = new Set(Array.from({ length: 50 }, (_, i) => `bad${i}.example.net`)); });
test("addresses are read and private ones refused", () => {
  expect(urlOf("Example.com/x")?.href).toBe("https://example.com/x"); expect(urlOf("ftp://example.com")).toBeNull(); expect(urlOf("http://127.0.0.1/")).toBeNull();
  expect(urlOf("http://[::1]/")).toBeNull(); expect(urlOf("http://169.254.169.254/latest/")).toBeNull(); expect(isPrivate("10.1.2.3")).toBe(true); expect(urlOf("http://[::ffff:127.0.0.1]/")).toBeNull(); expect(isPrivate("::ffff:7f00:1")).toBe(true); expect(isPrivate("8.8.8.8")).toBe(false); });
test("a clean page is safe only when all three kinds of control were caught", async () => { const v = await withAlibi(urlCheck(cf, web), "https://good.example.org/"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("a listed domain is not safe", async () => expect((await withAlibi(urlCheck(cf, web), "https://bad3.example.net/login")).status).toBe("found"));
test("a scanner that never reads the page content cannot clear anything", async () =>
  expect((await withAlibi(urlCheck(cf, async () => page("")), "https://good.example.org/")).status).toBe("cannot_clear"));
test("a page that cannot be fetched is cannot_clear, not safe", async () =>
  expect((await withAlibi(urlCheck(cf, async u => { if (u.hostname === "down.example.org") throw new Error("ENOTFOUND"); return web(u); }), "https://down.example.org/")).status).toBe("cannot_clear"));
