import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { uptimeCheck, UP_SITES } from "../src/miners/uptime.js";
// A fake network: the up sites answer 200, the target named "down" refuses, everything else does not exist.
const net = (o: { offline?: boolean } = {}) => async (u: URL) => {
  if (o.offline) throw Object.assign(new Error("getaddrinfo EAI_AGAIN"), { code: "EAI_AGAIN" });
  if (UP_SITES.some(s => new URL(s).hostname === u.hostname) || u.hostname === "up.example.com" || u.hostname === "flaky.example.com") return { http_status: 200, response_ms: 50, url: u.href };
  if (u.hostname === "down.example.com") throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
  throw Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }); };
test("a site that answers is found, and one that refuses is down after 3 of 3 up sites answered", async () => {
  expect((await withAlibi(uptimeCheck(net()), "https://up.example.com/")).status).toBe("found");
  const v = await withAlibi(uptimeCheck(net()), "https://down.example.com/"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("when the checker itself is offline, nothing is called down", async () => {
  expect((await withAlibi(uptimeCheck(net({ offline: true })), "https://down.example.com/")).status).toBe("cannot_clear");
  expect((await withAlibi({ ...uptimeCheck(net()), lookup: async () => [] }, "https://down.example.com/")).status).toBe("cannot_clear"); });
test("a server that takes the connection and then goes quiet is not called down", async () => {
  const quiet = async (u: URL) => u.hostname === "quiet.example.com" ? Promise.reject(Object.assign(new Error("socket hang up"), { code: "ECONNRESET", connected: true })) : net()(u);
  const v = await withAlibi(uptimeCheck(quiet), "https://quiet.example.com/"); expect(v.status).toBe("cannot_clear"); expect(v.why).toMatch(/took the connection/); });
test("a failure seen once and not again is not called down", async () => {
  let n = 0; const flaky = async (u: URL) => u.hostname === "flaky.example.com" && n++ === 0 ? Promise.reject(Object.assign(new Error("connect ECONNRESET"), { code: "ECONNRESET" })) : net()(u);
  expect((await withAlibi(uptimeCheck(flaky), "https://flaky.example.com/")).status).not.toBe("clear"); });
test("a host whose IPv6 address has no route and whose IPv4 address is slow is not called down", async () => {
  const v6 = async (u: URL) => u.hostname === "slow.example.com" ? Promise.reject(Object.assign(new AggregateError([Object.assign(new Error("connect ENETUNREACH 2001:db8::1:443"), { code: "ENETUNREACH", address: "2001:db8::1" }), Object.assign(new Error("connect ETIMEDOUT 192.0.2.1:443"), { code: "ETIMEDOUT", address: "192.0.2.1" })], ""), { code: "ETIMEDOUT" })) : net()(u);
  expect((await withAlibi(uptimeCheck(v6), "https://slow.example.com/")).status).toBe("cannot_clear"); });
