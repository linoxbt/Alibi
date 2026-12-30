import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { uptimeCheck, UP_SITES } from "../src/miners/uptime.js";
// A fake network: the up sites answer 200, the target named "down" refuses, everything else does not exist.
const net = (o: { offline?: boolean } = {}) => async (u: URL) => {
  if (o.offline) throw Object.assign(new Error("getaddrinfo EAI_AGAIN"), { code: "EAI_AGAIN" });
  if (UP_SITES.some(s => new URL(s).hostname === u.hostname) || u.hostname === "up.example.com") return { http_status: 200, response_ms: 50, url: u.href };
  if (u.hostname === "down.example.com") throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
  throw Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }); };
test("a site that answers is found, and one that refuses is down after 3 of 3 up sites answered", async () => {
  expect((await withAlibi(uptimeCheck(net()), "https://up.example.com/")).status).toBe("found");
  const v = await withAlibi(uptimeCheck(net()), "https://down.example.com/"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("when the checker itself is offline, nothing is called down", async () => {
  expect((await withAlibi(uptimeCheck(net({ offline: true })), "https://down.example.com/")).status).toBe("cannot_clear");
  expect((await withAlibi({ ...uptimeCheck(net()), lookup: async () => [] }, "https://down.example.com/")).status).toBe("cannot_clear"); });
