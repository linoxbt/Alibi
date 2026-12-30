import { expect, test } from "vitest";
import { withAlibi } from "../src/alibi.js";
import { drop, fromBig, inDrop, ipCheck, parseDrop, toBig } from "../src/miners/ip.js";
import { lists } from "../src/miners/threat.js";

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
  drop.v4 = parseDrop('{"cidr":"100.64.0.0/16","sblid":"SBL9"}'); drop.v6 = parseDrop('{"cidr":"2001:db8::/32","sblid":"SBL3"}');
  expect((await withAlibi(ipCheck(), "198.51.100.7")).status).toBe("found");
  expect((await withAlibi(ipCheck(), "100.64.3.3")).status).toBe("found");
  const clean = await withAlibi(ipCheck(), "203.0.113.9"); expect(clean.status).toBe("clear"); expect(clean.alibi.caught).toBe(3);
  const broken = { ...ipCheck(), lookup: async () => [] }; expect((await withAlibi(broken, "203.0.113.9")).status).toBe("cannot_clear");
});
