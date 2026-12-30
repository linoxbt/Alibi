import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { cveCheck, cveId, pickScore, POOL } from "../src/miners/cve.js";
const scored = new Set(Object.values(POOL).flat());
const nvd = (body: (id: string) => any) => (async (u: string) => { const id = new URL(u).searchParams.get("cveId")!; return new Response(JSON.stringify(body(id)), { status: 200 }); }) as unknown as typeof fetch;
const one = (id: string, metrics: any, vulnStatus = "Analyzed") => ({ totalResults: 1, vulnerabilities: [{ cve: { id, vulnStatus, metrics } }] });
const v31 = (score: number, type = "Primary") => ({ cvssMetricV31: [{ source: type === "Primary" ? "nvd@nist.gov" : "cna@example.org", type, cvssData: { version: "3.1", baseScore: score } }] });
const real = nvd(id => scored.has(id) ? one(id, v31(7.5)) : id === "CVE-2024-1111" ? one(id, v31(9.8)) : id === "CVE-2024-2222" ? one(id, {}, "Awaiting Analysis") : { totalResults: 0, vulnerabilities: [] });
test("CVE identifiers are read in the forms people write them", () => { expect(cveId(" cve-2021-44228 ")).toBe("CVE-2021-44228"); expect(cveId("CVE 2021 44228")).toBe("CVE-2021-44228"); expect(cveId("log4shell")).toBeNull(); });
test("NVD's own score comes before the publisher's", () => expect(pickScore({ cvssMetricV31: [{ source: "x", type: "Secondary", cvssData: { version: "3.1", baseScore: 7 } }, { source: "nvd@nist.gov", type: "Primary", cvssData: { version: "3.1", baseScore: 9.8 } }] })?.score).toBe(9.8));
test("a scored CVE is found with its score", async () => { const v = await withAlibi(cveCheck(real), "CVE-2024-1111"); expect(v.status).toBe("found"); expect(v.hits[0].score).toBe(9.8); });
test("a CVE with no v3 score is clear, so the reply is null, never 0", async () => { const c = cveCheck(real), v = await withAlibi(c, "CVE-2024-2222"); expect(v.status).toBe("clear"); expect(v.hits).toEqual([]); expect(c.info.get("CVE-2024-2222")?.exists).toBe(true); });
test("NVD that cannot be reached gives cannot_clear", async () => expect((await withAlibi(cveCheck((async () => { throw new Error("down"); }) as unknown as typeof fetch), "CVE-2024-2222")).status).toBe("cannot_clear"));
test("NVD answering with a web page gives cannot_clear", async () => expect((await withAlibi(cveCheck((async () => new Response("<!DOCTYPE html>", { status: 200 })) as unknown as typeof fetch), "CVE-2024-2222")).status).toBe("cannot_clear"));
test("a parser that reads the wrong score field is refused", async () => {
  const moved = nvd(id => scored.has(id) ? one(id, { cvssMetricV40: v31(7.5).cvssMetricV31 }) : { totalResults: 0, vulnerabilities: [] });
  expect((await withAlibi(cveCheck(moved), "CVE-2024-2222")).status).toBe("cannot_clear"); });
test("a sixth call in 30 seconds waits, and gives up rather than answer late", async () => {
  const c = cveCheck(real, { wait: 200, fresh: 0 }); for (let i = 0; i < 5; i++) await c.lookup(`CVE-2024-${3000 + i}`);
  await expect(c.lookup("CVE-2024-4000")).rejects.toThrow(/rate limit/); });
test("when NVD cannot answer, the score is read from CVE.org", async () => {
  const f = (async (u: string) => {
    if (u.includes("services.nvd.nist.gov")) return new Response("busy", { status: 503 });
    const id = u.split("/").pop()!;
    if (scored.has(id) || id === "CVE-2024-1111") return new Response(JSON.stringify({ cveMetadata: { state: "PUBLISHED" }, containers: { cna: { providerMetadata: { shortName: "acme" }, metrics: [{ cvssV3_1: { version: "3.1", baseScore: id === "CVE-2024-1111" ? 8.1 : 7.5 } }] } } }), { status: 200 });
    return new Response(JSON.stringify({ message: "does not exist" }), { status: 404 }); }) as unknown as typeof fetch;
  const v = await withAlibi(cveCheck(f), "CVE-2024-1111"); expect(v.status).toBe("found"); expect(v.hits[0].score).toBe(8.1); expect(v.hits[0].scored_by).toBe("acme via CVE.org");
  expect((await withAlibi(cveCheck(f), "CVE-2024-5555")).status).toBe("clear"); });
test("a CVE.org record with no score is not taken as unscored while NVD cannot answer", async () => {
  const f = (async (u: string) => {
    if (u.includes("services.nvd.nist.gov")) return new Response("busy", { status: 503 });
    const id = u.split("/").pop()!, score = scored.has(id) ? [{ cvssV3_1: { version: "3.1", baseScore: 7.5 } }] : [];
    return new Response(JSON.stringify({ cveMetadata: { state: "PUBLISHED" }, containers: { cna: { providerMetadata: { shortName: "acme" }, metrics: score } } }), { status: 200 }); }) as unknown as typeof fetch;
  const v = await withAlibi(cveCheck(f), "CVE-2025-0108"); expect(v.status).toBe("cannot_clear"); expect(v.hits).toEqual([]); });
