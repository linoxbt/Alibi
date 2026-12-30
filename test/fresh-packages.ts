// 20 inputs not used while building the packages miner: 8 versions with known advisories, 8 with none, and 4 odd inputs
// (a misspelled name, a version never published, a web address, a nonsense string). Asks the live route.
//   BASE=http://localhost:8787 npx tsx test/fresh-packages.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { q: string; want: "some" | "none" | "cannot"; note: string };
const cases: Case[] = [
  ...["handlebars@4.0.10", "moment@2.18.1", "underscore@1.12.0", "tar@4.4.1", "pypi:flask==0.12", "pypi:cryptography==2.0", "pypi:numpy==1.16.0", "pypi:werkzeug==0.14"].map(q => ({ q, want: "some" as const, note: "known advisories" })),
  ...["npm:is-even@1.0.0", "npm:has-flag@4.0.0", "npm:color-name@1.1.4", "npm:camelcase@6.3.0", "pypi:tomli==2.0.2", "pypi:pluggy==1.5.0", "pypi:wheel-filename==1.4.1", "pypi:typing-extensions==4.12.2"].map(q => ({ q, want: "none" as const, note: "no advisory expected" })),
  { q: "lodahs@4.17.15", want: "cannot", note: "odd: a misspelled name, must not be called clean" },
  { q: "react@99.0.0", want: "cannot", note: "odd: a version never published" },
  { q: "https://github.com/expressjs/express", want: "cannot", note: "odd: a web address, not a package" },
  { q: "pkg:npm/minimist@0.0.8", want: "some", note: "odd: a package URL" },
];
let right = 0, falseClean = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/packages?${new URLSearchParams({ target: c.q })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = r.status === 200 && (c.want === "some" ? b.status === "found" && b.vulnerability_count > 0 : c.want === "none" ? b.status === "clear" && b.vulnerability_count === 0 : b.status === "cannot_clear" && b.vulnerability_count === null);
  if (c.want !== "none" && b.vulnerability_count === 0) falseClean++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} count=${String(b.vulnerability_count).padEnd(4)} ${String(b.verdict).padEnd(13)} ${c.q.padEnd(38)} ${c.note} | ${String(b.summary).slice(0, 100)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Flawed or unknown packages called clean: ${falseClean}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseClean === 0 ? 0 : 1);
