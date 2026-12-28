// A second set of 20 inputs not used while building, picked after the network rejected miner 7579: names with
// words around them, the way a question may carry a country, a date of birth or a question. 8 listed names
// (picked at random from the four lists), 8 that are not listed, and 4 odd inputs. Asks the live route.
//   BASE=http://localhost:8787 npx tsx test/fresh-sanctions-2.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { q: string; want: "listed" | "not_listed" | "odd"; note: string };
const cases: Case[] = [
  { q: "Qais al-Khazali, Iraq", want: "listed", note: "US SDN AL-KHAZALI, Qais, with a country" },
  { q: "Abdiqadir Mumin (Somalia)", want: "listed", note: "US SDN MUMIN, Abdiqadir, with a country in brackets" },
  { q: "Is Michel Rukunda sanctioned?", want: "listed", note: "UN list, inside a question" },
  { q: "JAMAAH ANSHARUT DAULAH, Indonesia", want: "listed", note: "UN list entity, with a country" },
  { q: "Sergey Nikolayevich Perminov, born 1968", want: "listed", note: "UK list, with a year of birth" },
  { q: "vladimir zalmanovich litvin russia", want: "listed", note: "UK list, lower case, country with no comma" },
  { q: "Anton Vladimirovich Shipulin, Russian Federation", want: "listed", note: "EU list, with a country" },
  { q: "Screen Nazir Mohammad Abdul Basir", want: "listed", note: "EU list, with a request word in front" },
  { q: "Nestle S.A., Switzerland", want: "not_listed", note: "ordinary company with a country" },
  { q: "Samsung Electronics Co., Ltd. (Korea)", want: "not_listed", note: "ordinary company with a country in brackets" },
  { q: "Is Unilever PLC on a sanctions list?", want: "not_listed", note: "ordinary company inside a question" },
  { q: "Priya Raman, India", want: "not_listed", note: "made-up person with a country" },
  { q: "Tomasz Wierzbicki, born 1981", want: "not_listed", note: "made-up person with a year of birth" },
  { q: "Harbourline Freight Ltd, Kenya", want: "not_listed", note: "made-up company with a country" },
  { q: "Olusegun Adeyemi-Clarke (Nigeria)", want: "not_listed", note: "made-up person, hyphenated, country in brackets" },
  { q: "Check Lumenvale Analytics GmbH", want: "not_listed", note: "made-up company with a request word in front" },
  { q: "KU, Sung Sop, DPRK", want: "odd", note: "US SDN written as on the list, with a country after a second comma" },
  { q: "Alexander Banakh", want: "odd", note: "UK list Alexander Sergeevich BANAKH, middle name dropped" },
  { q: "Mohammed Yusip Karim Mohammed Yusip Karim", want: "odd", note: "UN list name written twice" },
  { q: "Mr. Q", want: "odd", note: "a title and one letter" },
];
let right = 0, falseClears = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/sanctions?name=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  // A listed name must never come back "clear". A name that is not listed must not come back matched: true.
  const ok = c.want === "listed" ? b.status === "found" : c.want === "not_listed" ? b.matched !== true : c.q === "Mr. Q" ? r.status === 200 : b.status !== "clear";
  if (c.want !== "not_listed" && b.status === "clear" && c.q !== "Mr. Q") falseClears++;
  if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} matched=${String(b.matched).padEnd(5)} ${c.want.padEnd(10)} ${c.q.padEnd(44)} ${c.note} | ${b.matches?.[0] ?? b.possible_matches?.[0] ?? b.summary}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. False clears: ${falseClears}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseClears === 0 ? 0 : 1);
