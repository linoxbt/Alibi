import { expect, test, vi } from "vitest";
import { withAlibi } from "../src/alibi.js";
import { fiCheck, inShape, nameMatches, noCheck, parseVat, vatCheck, countryOf } from "../src/miners/vat.js";

test("check digits follow the Finnish and Norwegian rules", () => {
  expect(fiCheck("0112038")).toBe(9); expect(noCheck("92360901")).toBe(6);
  expect(parseVat("FI01120389")).toEqual({ country: "FI", id: "0112038-9", check_ok: true });
  expect(parseVat("FI01120388")?.check_ok).toBe(false);
  expect(parseVat("NO923609016MVA")).toEqual({ country: "NO", id: "923609016", check_ok: true });
});
test("every common way of writing a Finnish or Norwegian number is read, and others are left alone", () => {
  for (const s of ["FI 0112038-9", "fi01120389", "0112038-9", "VAT FI01120389", "FI-01120389"]) expect(parseVat(s)?.id).toBe("0112038-9");
  for (const s of ["NO 923 609 016 MVA", "no923609016mva", "923609016 MVA", "NO923609016"]) expect(parseVat(s)?.id).toBe("923609016");
  for (const s of ["DE811115368", "IE6388047V", "923609016", "FI0112038"]) expect(parseVat(s)).toBeNull();
  expect(countryOf("DE 811115368")).toBe("DE"); expect(countryOf("811115368")).toBeNull();
});
test("a control is written in the same shape as the question", () => {
  expect(inShape("NO 923 609 016 MVA", "987654325")).toBe("NO 987 654 325 MVA");
  expect(inShape("0112038-9", "27971253")).toBe("2797125-3");
});
test("names match without legal forms, case or accents, and a different company does not", () => {
  expect(nameMatches("Nokia", ["Nokia Oyj"])).toBe(true); expect(nameMatches("EQUINOR asa", ["EQUINOR ASA"])).toBe(true);
  expect(nameMatches("Nokia Networks", ["Nokia Oyj", "Nokia Networks"])).toBe(true); expect(nameMatches("Kesko", ["Nokia Oyj"])).toBe(false);
  expect(nameMatches("Oy", ["Nokia Oyj"])).toBe(false);
});
test("a broken lookup answers cannot_clear, never clear", async () => {
  vi.stubGlobal("fetch", (async () => new Response("down", { status: 503 })) as unknown as typeof fetch);
  try { for (const [cc, q] of [["FI", "FI01120389"], ["NO", "NO923609016MVA"], ["FI", "FI01120388"]] as const) {
    const v = await withAlibi(vatCheck(cc).check, q); expect(v.status).toBe("cannot_clear"); } }
  finally { vi.unstubAllGlobals(); }
});
test("a Finnish record is reused for as long as PRH's cache-control allows, and a 429 is retried once", async () => {
  const { prhGet } = await import("../src/miners/vat.js"); let calls = 0;
  vi.stubGlobal("fetch", (async () => { calls++; return calls === 1 ? new Response("slow down", { status: 429 })
    : new Response(JSON.stringify({ totalResults: 0, companies: [] }), { status: 200, headers: { "cache-control": "max-age=3600" } }); }) as unknown as typeof fetch);
  try { await prhGet("1234567-1"); await prhGet("1234567-1"); expect(calls).toBe(2); } finally { vi.unstubAllGlobals(); }
}, 10000);
