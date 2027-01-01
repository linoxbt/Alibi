import { expect, test } from "vitest"; import { withAlibi, type Check } from "../src/alibi.js"; import { norm, key, restyle, styleOf } from "../src/names.js"; import { sanctionsCheck, type Entry } from "../src/miners/sanctions.js"; import { fold } from "../src/names.js";
const L: Entry[] = ["MERIDEIS D.O.O.", "PALEA D.O.O.", "VELINVESTMENT D.O.O.", "ROBNA KUCA METAL D.O.O.", "RAD D.O.O.", "RADIC, Miroslav", "AL-ZAWRAQI, Yusuf", "TOSE-E DONYA CO."].map((name, i) => ({ id: String(i), name, list: "test", person: name.includes(", "), alias: false }));
const good = sanctionsCheck(L, "test"), exactOnly = sanctionsCheck(L, "test", s => fold(s).trim(), false);
const fake = (over: Partial<Check<string, string>>): Check<string, string> => ({ source: "t", asOf: async () => "t", lookup: async q => q.startsWith("bad") ? [q] : [], plant: async () => ["bad1", "bad2", "bad3"], dud: async () => "fine", ...over });
test("dots, case and order do not matter", () => { expect(key("MERIDEIS D.O.O.")).toBe(key("merideis doo")); expect(key("RADIC, Miroslav")).toBe(key("Miroslav Radic")); expect(norm("A & B Ltd.")).toEqual(["a", "and", "b", "ltd"]); });
test("a control copies the query's habits", () => expect(restyle("PALEA D.O.O.", styleOf("merideis doo"))).toBe("palea doo"));
test("finds a listed name with its dots removed", async () => expect((await withAlibi(good, "MERIDEIS DOO")).status).toBe("found"));
test("clears a made-up name and shows 3 of 3", async () => { const v = await withAlibi(good, "Quillfern Bakery DOO"); expect(v.status).toBe("clear"); expect(v.alibi.caught).toBe(3); });
test("a broken matcher is never allowed to clear", async () => { for (const q of ["MERIDEIS DOO", "Quillfern Bakery DOO", "quillfern doo"]) expect((await withAlibi(exactOnly, q)).status).toBe("cannot_clear"); });
test("a matcher that says yes to everything is refused", async () => expect((await withAlibi(fake({ lookup: async q => [q] }), "x")).status).toBe("cannot_clear"));
test("a dead source is refused, not cleared", async () => expect((await withAlibi(fake({ lookup: async () => { throw new Error("HTTP 503"); } }), "x")).status).toBe("cannot_clear"));
test("one missed control is enough to refuse", async () => expect((await withAlibi(fake({ lookup: async q => q === "bad1" || q === "bad2" ? [q] : [] }), "x")).status).toBe("cannot_clear"));
test("too few controls is a refusal", async () => expect((await withAlibi(fake({ plant: async () => ["bad1"] }), "x")).status).toBe("cannot_clear"));
test("the same question gets the same controls", async () => { const a = await withAlibi(good, "Quillfern DOO"), b = await withAlibi(good, "Quillfern DOO"); expect(a.alibi.controls).toEqual(b.alibi.controls); });
test("a control drops dotted initials whole", () => { expect(restyle("STELLAR WAVE L.L.C.", styleOf("Toronto Dominion Bank"))).toBe("Stellar Wave Llc"); expect(restyle("VIDA, S.A. DE C.V.", styleOf("vida sa de cv"))).toBe("sa de cv vida"); });

test("an error with no message is a refusal, not an empty answer", async () => {
  const silent = { source: "test", asOf: async () => "today", plant: async () => ["a", "b", "c"], dud: async () => "zz",
    lookup: async (q: string) => { if (q === "target") throw Object.assign(new AggregateError([], ""), { code: "ETIMEDOUT" }); return ["a", "b", "c"].includes(q) ? [q] : []; } };
  const v = await withAlibi(silent, "target"); expect(v.status).toBe("cannot_clear"); expect(v.why).toMatch(/ETIMEDOUT/); });
