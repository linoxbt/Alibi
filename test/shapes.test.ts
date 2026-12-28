import { expect, test } from "vitest"; import { withAlibi } from "../src/alibi.js"; import { sanctionsCheck, type Entry } from "../src/miners/sanctions.js"; import { fold, scriptOf, addrFormat } from "../src/names.js";
const e = (name: string, person: boolean, extra: Partial<Entry> = {}): Entry => ({ id: name, name, list: "test", person, alias: false, ...extra });
const L: Entry[] = [
  e("KADYROV, Ramzan Akhmatovich", true), e("PETROV, Ivan Sergeyevich", true), e("SIDOROV, Oleg Nikolayevich", true), e("VOLKOV, Pavel Andreyevich", true), e("GARCIA LOPEZ, Maria", true),
  e("Рамзан Ахматович Кадыров", true, { alias: true }), e("Иван Сергеевич Петров", true, { alias: true }), e("Олег Николаевич Сидоров", true, { alias: true }), e("Павел Андреевич Волков", true, { alias: true }),
  ...["0x252a8bd2319d8a555b872990601221b3a2053bce", "0x1CAb8177ACe78b1B6B1c393371F4f2dCAE40CbEB", "0x7F367cC41522cE07553e823bf3be79A889DEbe1B", "0x8589427373D6D84E98730D7795D8f6f8731FDA16"].map(a => e(a, false, { alias: true, addr: true })),
  ...["ALPHA TRADING D.O.O.", "BETA METAL D.O.O.", "GAMMA SHIPPING D.O.O."].map(n => e(n, false)),
];
const good = sanctionsCheck(L, "test"), broken = sanctionsCheck(L, "test", s => fold(s).trim(), false);
test("a person written without a middle name is matched", async () => { const v = await withAlibi(good, "Ramzan Kadyrov"); expect(v.status).toBe("found"); expect(v.hits[0]).toMatchObject({ how: "one_word_more", middle: true, person: true }); });
test("a missing first or last word is only a possible match", async () => { const v = await withAlibi(good, "Maria Garcia"); expect(v.status).toBe("found"); expect(v.hits[0]).toMatchObject({ how: "one_word_more", middle: false }); });
test("a short question gets a control with a middle word removed", async () => { const v = await withAlibi(good, "Quinn Ardley"); expect(v.status).toBe("clear"); expect(v.alibi.controls.some(c => c.split(" ").length === 2 && !c.includes(","))).toBe(true); });
test("a matcher that cannot handle a missing middle name is refused", async () => expect((await withAlibi(broken, "Quinn Ardley")).status).toBe("cannot_clear"));
test("a Cyrillic name is found, and its controls are Cyrillic", async () => {
  expect((await withAlibi(good, "Рамзан Кадыров")).status).toBe("found");
  const v = await withAlibi(good, "Арсений Безымянный"); expect(v.status).toBe("clear"); expect(v.alibi.controls.every(c => scriptOf(c) === "Cyrillic")).toBe(true); });
test("a wallet address is screened against listed addresses of the same format", async () => {
  expect((await withAlibi(good, "0x252A8BD2319D8A555B872990601221B3A2053BCE")).status).toBe("found");
  const v = await withAlibi(good, "0x000000000000000000000000000000000000dead"); expect(v.status).toBe("clear"); expect(v.alibi.controls.every(c => addrFormat(c) === "evm")).toBe(true); });
test("an address with too few listed addresses of its format to test against is refused", async () => expect((await withAlibi(good, "bc1qa5wkgaew2dkv56kfvj49j0av5nml45x9ek9hz6")).status).toBe("cannot_clear"));
test("a listed name with words around it is matched", async () => {
  for (const q of ["Ivan Sergeyevich Petrov, Russia", "Ramzan Akhmatovich Kadyrov (Chechnya)", "Is Oleg Nikolayevich Sidorov listed?", "PETROV, Ivan Sergeyevich, born 1970"]) { const v = await withAlibi(good, q); expect(v.status).toBe("found"); expect(v.hits[0]).toMatchObject({ how: "within" }); expect(v.hits[0].span).toBeGreaterThanOrEqual(2); } });
test("a question with words around the name gets a control of that shape", async () => {
  const v = await withAlibi(good, "Quinn Ardley, Norway"); expect(v.status).toBe("clear"); expect(v.alibi.controls.some(c => c.includes("Quinn Ardley, Norway"))).toBe(true); });
test("a matcher that cannot find a name among other words is refused", async () => expect((await withAlibi(broken, "Quinn Ardley, Norway")).status).toBe("cannot_clear"));
test("a listed one-word name inside a longer name is not a match", async () => {
  const one = sanctionsCheck([...L, e("KADYROV", false, { alias: true })], "test"), v = await withAlibi(one, "Ramzan Kadyrov");
  expect(v.hits[0]).toMatchObject({ how: "one_word_more", middle: true }); expect((await one.lookup("Kadyrov Bakery Ltd")).length).toBe(0); });
