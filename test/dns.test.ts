import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { dnsCheck, hostOf } from "../src/miners/dns.js";
test("a URL, an email address and a trailing dot all become the bare host", () => {
  expect(hostOf("https://Example.com:8443/path?q=1", "A")).toBe("example.com"); expect(hostOf("mail@Example.com.", "MX")).toBe("example.com"); expect(hostOf("example.com", "A")).toBe("example.com"); });
test("an IPv4 address asked for PTR becomes its reverse name", () => expect(hostOf("8.8.4.4", "PTR")).toBe("4.4.8.8.in-addr.arpa"));
test("a resolver that cannot be reached gives cannot_clear, never has_record false", async () => {
  const v = await withAlibi(dnsCheck("http://127.0.0.1:9/dns-query"), { name: "example.com", type: "A" }); expect(v.status).toBe("cannot_clear"); });
