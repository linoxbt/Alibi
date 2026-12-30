import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { CONTROLS, hashCheck, hashIn } from "../src/miners/hash.js";
// A fake resolver that lists the control hashes and nothing else, the way the registry answers: TXT "<time> <percent>" or NXDOMAIN.
const listed = new Set(CONTROLS.flatMap(c => [c.md5, c.sha1, c.sha256]));
const resolver = (o: { down?: boolean } = {}) => (async (u: string) => { if (o.down) return new Response("busy", { status: 503 });
  const name = new URL(u).searchParams.get("name")!.replace(".hash.cymru.com", "").replace(".", "");
  return new Response(JSON.stringify(listed.has(name) ? { Status: 0, Answer: [{ type: 16, data: "\"1798400666 100\"" }] } : { Status: 3 })); }) as unknown as typeof fetch;
test("a control hash is found, split into two labels when it is a SHA-256", async () => {
  const v = await withAlibi(hashCheck("https://r.test/q", resolver()), CONTROLS[0].sha256); expect(v.status).toBe("found"); expect(v.hits[0].detection_pct).toBe(100); });
test("an unlisted hash is clear only after 3 of 3 controls of the same form", async () => {
  for (const h of ["a".repeat(32), "b".repeat(40), "c".repeat(64)]) { const v = await withAlibi(hashCheck("https://r.test/q", resolver()), h);
    expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); expect(v.alibi.controls.every(x => x.length === h.length)).toBe(true); } });
test("a resolver that fails cannot clear, and neither can a lookup that finds nothing", async () => {
  expect((await withAlibi(hashCheck("https://r.test/q", resolver({ down: true })), "c".repeat(64))).status).toBe("cannot_clear");
  expect((await withAlibi({ ...hashCheck("https://r.test/q", resolver()), lookup: async () => [] }, "c".repeat(64))).status).toBe("cannot_clear"); });

const h = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
test("hashIn reads a hash written with a prefix, quotes, capitals or a file name", () => {
  for (const s of [h, h.toUpperCase(), `sha256:${h}`, `SHA-256: ${h}`, `sha256=${h}`, `0x${h}`, `"${h}"`, `${h}  empty.txt`, `hash ${h}`]) expect(hashIn(s)).toBe(h);
  expect(hashIn(`md5:${h.slice(0, 32)}`)).toBe(h.slice(0, 32)); });
test("hashIn gives null for no hash or two different hashes", () => {
  for (const s of ["not a hash", "example.com", "1.2.3.4", `${h} ${"a".repeat(64)}`, h.slice(0, 50)]) expect(hashIn(s)).toBeNull(); });
