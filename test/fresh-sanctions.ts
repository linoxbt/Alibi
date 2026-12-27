// 20 inputs not used while building the sanctions miner: 8 listed names written differently from the list,
// 8 names that are not listed, and 4 odd inputs. Asks the live route, so it checks the reply too.
//   BASE=http://localhost:8787 npx tsx test/fresh-sanctions.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { q: string; want: "listed" | "not_listed" | "odd"; note: string };
const cases: Case[] = [
  { q: "Vladimir Vladimirovich Putin", want: "listed", note: "US SDN lists it as PUTIN, Vladimir Vladimirovich" },
  { q: "Open Joint Stock Company Rosneft Oil Company", want: "listed", note: "US SDN, hyphen dropped, title case" },
  { q: "Aleksandr Grigorievitch Maloletko", want: "listed", note: "UK list, surname moved to the end" },
  { q: "Administradora de Inmuebles Vida SA de CV", want: "listed", note: "US SDN, comma and dots dropped" },
  { q: "tropic tours gmbh", want: "listed", note: "US SDN, lower case" },
  { q: "Ascotec Holding G.m.b.H.", want: "listed", note: "US SDN, legal form written with dots" },
  { q: "Ramil Rachmatullovic Ibatullin", want: "listed", note: "EU list, accent removed" },
  { q: "Atlant Aero LLC", want: "listed", note: "EU list, quotes dropped, legal form moved" },
  { q: "Microsoft Corporation", want: "not_listed", note: "ordinary company" },
  { q: "Toyota Motor Corporation", want: "not_listed", note: "ordinary company" },
  { q: "Siemens AG", want: "not_listed", note: "ordinary company" },
  { q: "Maria Garcia", want: "not_listed", note: "common name" },
  { q: "Jane Smith", want: "not_listed", note: "common name" },
  { q: "Nordwind Backhaus GmbH", want: "not_listed", note: "made-up company" },
  { q: "Kestrel Valley Farms LLC", want: "not_listed", note: "made-up company" },
  { q: "Amara Okonkwo-Bassey", want: "not_listed", note: "made-up person, hyphenated" },
  { q: "Владимир Путин", want: "odd", note: "a listed person written in Cyrillic" },
  { q: "0x252a8bd2319d8a555b872990601221b3a2053bce", want: "odd", note: "a wallet address that OFAC lists" },
  { q: "Rosneft", want: "odd", note: "one word, part of a listed name" },
  { q: "X", want: "odd", note: "one letter" },
];
let right = 0, falseClears = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/sanctions?name=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  // A listed name must never come back "clear". A name that is not listed must not come back matched: true.
  const ok = c.want === "listed" ? b.status === "found" : c.want === "not_listed" ? b.matched !== true : c.q === "X" ? r.status === 200 : b.status !== "clear";
  if (c.want !== "not_listed" && b.status === "clear" && c.q !== "X") falseClears++;
  if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} matched=${String(b.matched).padEnd(5)} ${c.want.padEnd(10)} ${c.q.padEnd(44)} ${c.note} | ${b.matches?.[0] ?? b.possible_matches?.[0] ?? b.summary}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. False clears: ${falseClears}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseClears === 0 ? 0 : 1);
