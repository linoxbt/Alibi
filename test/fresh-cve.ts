// 20 inputs not used while building the CVE miner: 8 CVEs that should carry a CVSS v3 score, 8 that should not
// (made-up numbers, CVEs too old for v3), and 4 odd inputs. Asks the live route.  BASE=http://localhost:8787 npx tsx test/fresh-cve.ts
// Goes slowly (one question every 7 seconds) to stay inside NVD's limit without a key.
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { q: string; want: "scored" | "none" | "bad"; note: string };
const cases: Case[] = [
  { q: "CVE-2021-44228", want: "scored", note: "Log4Shell" },
  { q: "CVE-2014-0160", want: "scored", note: "Heartbleed, from 2014 but rescored with v3" },
  { q: "CVE-2017-5638", want: "scored", note: "Apache Struts" },
  { q: "CVE-2019-0708", want: "scored", note: "BlueKeep" },
  { q: "CVE-2023-4863", want: "scored", note: "libwebp" },
  { q: "CVE-2024-3094", want: "scored", note: "xz backdoor" },
  { q: "CVE-2022-22965", want: "scored", note: "Spring4Shell" },
  { q: "CVE-2020-1472", want: "scored", note: "Zerologon" },
  { q: "CVE-2015-99999", want: "none", note: "number never assigned" },
  { q: "CVE-2024-999999", want: "none", note: "number never assigned" },
  { q: "CVE-2031-0001", want: "none", note: "a future year" },
  { q: "CVE-2019-88888", want: "none", note: "number never assigned" },
  { q: "CVE-1999-0001", want: "none", note: "1999, before CVSS v3 existed" },
  { q: "CVE-2002-0001", want: "none", note: "2002, before CVSS v3 existed" },
  { q: "CVE-2023-77777", want: "none", note: "number never assigned" },
  { q: "CVE-2025-66666", want: "none", note: "number never assigned" },
  { q: "cve-2018-11776", want: "scored", note: "odd: lower case" },
  { q: "CVE 2016 5195", want: "scored", note: "odd: spaces instead of dashes (Dirty COW)" },
  { q: "Log4Shell, CVE-2021-45046", want: "scored", note: "odd: a name before the identifier" },
  { q: "not-a-cve", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, wrongNull = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/cve?cve_id=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "scored" ? typeof b.cvss_score === "number" : b.cvss_score === null && b.status === "clear");
  if (c.want === "scored" && b.status === "clear") wrongNull++;
  if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} score=${String(b.cvss_score).padEnd(5)} ${c.q.padEnd(28)} ${c.note} | ${b.summary}`);
  await new Promise(f => setTimeout(f, 7000));
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Scored CVEs answered as unscored: ${wrongNull}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && wrongNull === 0 ? 0 : 1);
