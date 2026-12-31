import { expect, test } from "vitest";
import { withAlibi } from "../src/alibi.js";
import { drop, fromBig, inDrop, ipCheck, parseDrop, toBig } from "../src/miners/ip.js";
import { lists } from "../src/miners/threat.js";
import { attacks, ipFrom, loadAttacks, loadOwners, ownerOf } from "../src/miners/ipinfo.js";

test("addresses turn into numbers and back, IPv4 and IPv6", () => {
  expect(toBig("1.2.3.4")).toBe(0x01020304n); expect(fromBig(0x01020304n, false)).toBe("1.2.3.4");
  expect(toBig("::1")).toBe(1n); expect(toBig("2001:db8::")).toBe(0x20010db8n << 96n); expect(toBig("::ffff:1.2.3.4")).toBe((0xffffn << 32n) + 0x01020304n);
  expect(toBig("2001:0db8:0000:0000:0000:0000:0000:0001")).toBe(toBig("2001:db8::1")); expect(toBig("nope")).toBeNull();
});
test("DROP is matched by range, at both ends and not one past them", () => {
  drop.v4 = parseDrop('{"cidr":"10.20.0.0/16","sblid":"SBL1"}\n{"cidr":"192.0.2.0/24","sblid":"SBL2"}\n{"type":"metadata"}'); drop.v6 = parseDrop('{"cidr":"2001:db8::/32","sblid":"SBL3"}');
  expect(inDrop("10.20.0.0")?.sbl).toBe("SBL1"); expect(inDrop("10.20.255.255")?.sbl).toBe("SBL1"); expect(inDrop("10.21.0.0")).toBeNull(); expect(inDrop("10.19.255.255")).toBeNull();
  expect(inDrop("192.0.2.77")?.cidr).toBe("192.0.2.0/24"); expect(inDrop("2001:db8:ffff::9")?.sbl).toBe("SBL3"); expect(inDrop("2001:db9::")).toBeNull();
});
test("an unloaded list answers cannot_clear, never clean", async () => {
  lists.ipsum = new Map(); drop.v4 = []; lists.tor = new Set();
  const v = await withAlibi(ipCheck(), "203.0.113.9"); expect(v.status).toBe("cannot_clear");
});
test("with lists loaded, a listed address is found, a clean one is clear, and a list that drops the controls is refused", async () => {
  lists.ipsum = new Map(Array.from({ length: 50 }, (_, i) => [`198.51.100.${i + 1}`, 4])); lists.tor = new Set(["203.0.113.200", "203.0.113.201"]);
  loadAttacks({ ssh: "192.0.2.50\n192.0.2.51\n", mail: "192.0.2.51\n" });
  drop.v4 = parseDrop('{"cidr":"100.64.0.0/16","sblid":"SBL9"}'); drop.v6 = parseDrop('{"cidr":"2001:db8::/32","sblid":"SBL3"}');
  expect((await withAlibi(ipCheck(), "198.51.100.7")).status).toBe("found");
  expect((await withAlibi(ipCheck(), "100.64.3.3")).status).toBe("found");
  const clean = await withAlibi(ipCheck(), "203.0.113.9"); expect(clean.status).toBe("clear"); expect(clean.alibi.caught).toBe(3);
  const broken = { ...ipCheck(), lookup: async () => [] }; expect((await withAlibi(broken, "203.0.113.9")).status).toBe("cannot_clear");
});
test("blocklist.de names the attacks, and an empty blocklist.de copy is refused", async () => {
  lists.ipsum = new Map(Array.from({ length: 50 }, (_, i) => [`198.51.100.${i + 1}`, 4])); lists.tor = new Set(["203.0.113.200"]);
  drop.v4 = parseDrop('{"cidr":"100.64.0.0/16","sblid":"SBL9"}');
  loadAttacks({ ssh: "192.0.2.50\n192.0.2.51\n", mail: "192.0.2.51\n" });
  const v = await withAlibi(ipCheck(), "192.0.2.51"); expect(v.status).toBe("found");
  const hit = v.hits.find(h => h.source === "blocklist.de"); expect(hit?.weight).toBe("strong"); expect(hit?.detail).toContain("SSH attacks"); expect(hit?.detail).toContain("mail server attacks");
  attacks.byIp = new Map(); expect((await withAlibi(ipCheck(), "203.0.113.9")).status).toBe("cannot_clear");
});
test("the owner table finds the range an address falls in, IPv4 and IPv6, and says when it is not routed", () => {
  const four = Array.from({ length: 100_001 }, (_, i) => `${fromBig(BigInt(i) * 256n + 0x0b000000n, false)}\t${fromBig(BigInt(i) * 256n + 0x0b0000ffn, false)}\t${i % 2 ? 64500 : 0}\t${i % 2 ? "NL" : "None"}\t${i % 2 ? "EXAMPLE-AS Example BV" : "Not routed"}`);
  four.push("8.8.8.0\t8.8.8.255\t15169\tUS\tGOOGLE - Google LLC");
  const six = Array.from({ length: 20_001 }, (_, i) => `2001:db8:${i.toString(16)}::\t2001:db8:${i.toString(16)}:ffff:ffff:ffff:ffff:ffff\t64501\tDE\tSIX-AS`);
  loadOwners(four.join("\n"), six.join("\n"));
  expect(ownerOf("8.8.8.8")).toEqual({ asn: 15169, country: "US", name: "GOOGLE - Google LLC", range: "8.8.8.0 to 8.8.8.255" });
  expect(ownerOf("11.0.1.9")?.asn).toBe(64500); expect(ownerOf("11.0.0.9")?.asn).toBe(0); expect(ownerOf("11.0.0.9")?.country).toBeNull();
  expect(ownerOf("2001:db8:a::1")?.name).toBe("SIX-AS"); expect(ownerOf("9.9.9.9")).toBeNull();
});
test("the address is read from a parameter or from a question, and text without one has none", () => {
  expect(ipFrom(["  8.8.8.8 "]).ip).toBe("8.8.8.8"); expect(ipFrom([undefined, "[2001:DB8::1]"]).ip).toBe("2001:db8::1");
  expect(ipFrom(["Is 185.220.101.4 a malicious IP?"]).ip).toBe("185.220.101.4"); expect(ipFrom(["check (2001:db8::7), please"]).ip).toBe("2001:db8::7");
  expect(ipFrom(["traffic from 203.0.113.5:443 today"]).ip).toBe("203.0.113.5");
  expect(ipFrom(["what is a good IP"]).ip).toBeNull(); expect(ipFrom(["999.1.1.1"]).ip).toBeNull(); expect(ipFrom([undefined, ""]).raw).toBeNull();
});
