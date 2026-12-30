import { expect, test } from "vitest"; import { lists, refresh, snapshot } from "../src/miners/threat.js";
test("the dated copy of Phishing.Database loads, and is used only when the download fails", async () => {
  const c = snapshot(); expect(c.date).toMatch(/^\d{4}-\d{2}-\d{2}T/); expect(c.text.split("\n").length).toBeGreaterThan(100000);
  lists.phish = new Set(); const down = (async (u: string) => { if (u.includes("phish.co.za")) throw new TypeError("fetch failed"); return new Response("x".repeat(2e6)); }) as unknown as typeof fetch;
  const bad = await refresh(down); expect(bad.some(b => b.includes("loaded the copy"))).toBe(true); expect(lists.fetched.phish).toBe(c.date); expect(lists.phish.size).toBeGreaterThan(100000); });
