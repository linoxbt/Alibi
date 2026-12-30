// 20 inputs not used while building the registry miner: 8 well-known active companies, 8 made-up names, and 4 odd inputs.
// Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-registry.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { company: string; jurisdiction: string; want: "active" | "absent" | "bad"; note: string };
const cases: Case[] = [
  { company: "Telenor ASA", jurisdiction: "Norway", want: "active", note: "Norwegian telecom, Brreg" },
  { company: "DNB Bank ASA", jurisdiction: "Norway", want: "active", note: "Norwegian bank, Brreg" },
  { company: "Bayer AG", jurisdiction: "Germany", want: "active", note: "short legal form, GLEIF has the long one" },
  { company: "BP p.l.c.", jurisdiction: "United Kingdom", want: "active", note: "dots in the legal form" },
  { company: "Unilever PLC", jurisdiction: "UK", want: "active", note: "UK as a short name" },
  { company: "Microsoft Corporation", jurisdiction: "Washington", want: "active", note: "a US state" },
  { company: "Nestlé S.A.", jurisdiction: "Switzerland", want: "active", note: "an accent" },
  { company: "Sony Group Corporation", jurisdiction: "Japan", want: "active", note: "English name of a company registered in Japanese" },
  ...[["Pellmoor Freight AS 2210", "Norway"], ["Varnholt Optics AG 310", "Germany"], ["Ostrevane Audio Ltd 77", "United Kingdom"], ["Tessaline Ceramics SAS 9", "France"],
    ["Brackenwyn Textiles Inc 64", "Delaware"], ["Quillfern Lumber BV 15", "Netherlands"], ["Varnholt Ceramics AB 8", "Sweden"], ["Pellmoor Optics SpA 4", "Italy"]]
    .map(([company, jurisdiction]) => ({ company, jurisdiction, want: "absent" as const, note: "a made-up name" })),
  { company: "923 609 016", jurisdiction: "NO", want: "active", note: "odd: a Norwegian org number with spaces" },
  { company: "HWUPKR0MPOU8FGXBT394", jurisdiction: "US", want: "active", note: "odd: an LEI instead of a name" },
  { company: "  telenor asa  ", jurisdiction: "norway", want: "active", note: "odd: lower case with spaces" },
  { company: "Apple Inc.", jurisdiction: "Atlantis", want: "bad", note: "odd: a place that does not exist, must answer 400" },
];
let right = 0, falseInactive = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/registry?${new URLSearchParams({ company: c.company, jurisdiction: c.jurisdiction })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "active" ? b.status === "found" && b.active === true : b.status === "clear" && b.legal_name === null);
  if (c.want === "active" && b.active === false) falseInactive++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} active=${String(b.active).padEnd(5)} ${c.company.trim().padEnd(26)} ${c.jurisdiction.padEnd(14)} ${c.note} | ${String(b.summary).slice(0, 110)}`);
  await new Promise(f => setTimeout(f, 500));
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Active companies called not active: ${falseInactive}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseInactive === 0 ? 0 : 1);
