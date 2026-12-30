import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { askOf, dmarcPolicy, mailCheck } from "../src/miners/mail.js";
test("SPF and DMARC are read as TXT records at the right names", () => {
  expect(askOf({ domain: "a.com", type: "DMARC" }).name).toBe("_dmarc.a.com"); expect(askOf({ domain: "a.com", type: "SPF" }).keep('"v=spf1 -all"')).toBe(true);
  expect(askOf({ domain: "a.com", type: "SPF" }).keep('"google-site-verification=x"')).toBe(false); expect(dmarcPolicy("v=DMARC1; p=Quarantine; rua=x")).toBe("quarantine"); expect(dmarcPolicy(null)).toBeNull(); });
test("a resolver that answers nothing for everyone, or fails, cannot clear", async () => {
  const c = mailCheck("https://x.invalid");
  expect((await withAlibi({ ...c, lookup: async () => [] }, { domain: "a.com", type: "MX" })).status).toBe("cannot_clear");
  expect((await withAlibi({ ...c, lookup: async () => { throw new Error("resolver answered HTTP 503"); } }, { domain: "a.com", type: "MX" })).status).toBe("cannot_clear"); });
test("a SERVFAIL on the asked name is a failed lookup, kept as an answer when the known domains were answered", async () => {
  const { vi } = await import("vitest");
  vi.stubGlobal("fetch", async (u: string) => { const name = new URL(u).searchParams.get("name")!;
    const body = name === "broken.test" ? { Status: 2 } : name.endsWith(".invalid") ? { Status: 3 } : { Status: 0, Answer: [{ type: 15, data: `10 mx.${name}.` }] };
    return new Response(JSON.stringify(body), { status: 200 }); });
  try {
    const c = mailCheck("https://r.test/q"), v = await withAlibi(c, { domain: "broken.test", type: "MX" });
    expect(v.status).toBe("clear"); expect(c.last.get("MX broken.test")?.status).toBe(2);
    const c2 = mailCheck("https://r.test/q"), v2 = await withAlibi({ ...c2, lookup: async q => q.domain === "gmail.com" ? [] : c2.lookup(q) }, { domain: "broken.test", type: "MX" as const }, 4);
    expect(v2.status).toBe("cannot_clear");
  } finally { vi.unstubAllGlobals(); } });
