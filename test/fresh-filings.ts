// 20 inputs not used while building the filings miner: 8 entities the Federal Register names in the period, 8 made-up names,
// and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-filings.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { entity: string; period: string; want: "some" | "none" | "bad"; note: string };
const cases: Case[] = [
  ...[["Pfizer", "last 12 months"], ["Airbus", "2026"], ["Duke Energy", "last 12 months"], ["Pacific Gas and Electric", "2026-Q2"], ["Amtrak", "2026"], ["Medicare", "last 3 months"], ["Exxon Mobil", "last 12 months"], ["Nasdaq", "2026-11"]]
    .map(([entity, period]) => ({ entity, period, want: "some" as const, note: "named in the Federal Register" })),
  ...[["Quillfern Lumber Group 77", "last 12 months"], ["Pellmoor Optics 2210", "2026"], ["Varnholt Textiles Holdings 9", "2025"], ["Ostrevane Ceramics 31", "2026-Q1"],
    ["Brackenwyn Freight 640", "last 6 months"], ["Tessaline Audio 18", "2024"], ["Morrowgate Lumber 5", "2026-07"], ["Elvenbrook Optics 402", "last 30 days"]]
    .map(([entity, period]) => ({ entity, period, want: "none" as const, note: "a made-up name" })),
  { entity: "boeing", period: "LAST 12 MONTHS", want: "some", note: "odd: lower case name, upper case period" },
  { entity: "Federal Aviation Administration", period: "2026-01-01 to 2026-03-31", want: "some", note: "odd: an agency and a date range" },
  { entity: "Tesla", period: "Q3 2026", want: "some", note: "odd: quarter written the other way round" },
  { entity: "Pfizer", period: "sometime soon", want: "some", note: "odd: a period it cannot read, answered for the last 12 months with a note" },
];
let right = 0, falseZero = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/filings?${new URLSearchParams({ entity: c.entity, period: c.period })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "some" ? b.status === "found" && b.filing_count > 0 : b.status === "clear" && b.filing_count === 0);
  if (c.want === "some" && b.filing_count === 0) falseZero++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} count=${String(b.filing_count).padEnd(5)} ${c.entity.padEnd(32)} ${c.period.padEnd(24)} ${c.note} | ${String(b.summary).slice(0, 100)}`);
  await new Promise(f => setTimeout(f, 300));
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Named entities answered 0: ${falseZero}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseZero === 0 ? 0 : 1);
