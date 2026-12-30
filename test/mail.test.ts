import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { askOf, dmarcPolicy, mailCheck } from "../src/miners/mail.js";
test("SPF and DMARC are read as TXT records at the right names", () => {
  expect(askOf({ domain: "a.com", type: "DMARC" }).name).toBe("_dmarc.a.com"); expect(askOf({ domain: "a.com", type: "SPF" }).keep('"v=spf1 -all"')).toBe(true);
  expect(askOf({ domain: "a.com", type: "SPF" }).keep('"google-site-verification=x"')).toBe(false); expect(dmarcPolicy("v=DMARC1; p=Quarantine; rua=x")).toBe("quarantine"); expect(dmarcPolicy(null)).toBeNull(); });
test("a resolver that answers nothing for everyone, or fails, cannot clear", async () => {
  const c = mailCheck("https://x.invalid");
  expect((await withAlibi({ ...c, lookup: async () => [] }, { domain: "a.com", type: "MX" })).status).toBe("cannot_clear");
  expect((await withAlibi({ ...c, lookup: async () => { throw new Error("resolver answered HTTP 503"); } }, { domain: "a.com", type: "MX" })).status).toBe("cannot_clear"); });
