import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { BROKEN, target, tlsCheck, type Problem } from "../src/miners/tls.js";
const info = { subject: "x", issuer: "y", valid_from: null, valid_to: null, days_left: 90, at: 0 };
const honest = async (h: string) => ({ problems: (BROKEN.includes(h) || h === "bad.test" ? [{ problem: "expired", detail: "test" }] : []) as Problem[], info });
test("host names are read from the forms people write them", () => {
  expect(target("https://GitHub.com/login")).toEqual({ host: "github.com", port: 443 }); expect(target("example.com:8443")).toEqual({ host: "example.com", port: 8443 });
  expect(target("github.com.")).toEqual({ host: "github.com", port: 443 }); expect(target("not a host")).toBeNull(); });
test("a good certificate is valid only when the known-bad ones were caught", async () => { const v = await withAlibi(tlsCheck(honest), "good.test"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("a bad certificate is found", async () => expect((await withAlibi(tlsCheck(honest), "bad.test")).status).toBe("found"));
test("a network that re-signs everything makes every certificate look good, and is refused", async () =>
  expect((await withAlibi(tlsCheck(async () => ({ problems: [], info })), "good.test")).status).toBe("cannot_clear"));
test("a host that cannot be reached is cannot_clear, not invalid", async () =>
  expect((await withAlibi(tlsCheck(async h => { if (h === "down.test") throw new Error("ENOTFOUND"); return honest(h); }), "down.test")).status).toBe("cannot_clear"));
