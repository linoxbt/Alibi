// 20 indicators not used while building: 8 listed (drawn at random from the lists as downloaded now), 8 not listed, 4 odd.
// Asks the live route.   BASE=https://<host> npx tsx test/fresh-indicator.ts
import { lists, refresh } from "../src/miners/threat.js";
const BASE = process.env.BASE ?? "http://localhost:8787"; await refresh();
const draw = <T>(xs: T[], n: number) => xs.sort(() => Math.random() - 0.5).slice(0, n);
const ips = draw([...lists.ipsum].filter(([, c]) => c >= 3).map(([ip]) => ip), 3), doms = draw([...lists.phish].filter(d => !d.startsWith("www.") && d.length < 40), 3);
const cves = draw(["CVE-2023-4966", "CVE-2024-3400", "CVE-2021-26855", "CVE-2023-34362"].filter(c => lists.kev.has(c)), 2);
type Case = { q: string; want: true | false | null | "bad"; note: string };
const cases: Case[] = [
  ...ips.map(q => ({ q, want: true as const, note: "listed address, drawn from IPsum" })), ...doms.map(q => ({ q, want: true as const, note: "listed domain, drawn from Phishing.Database" })),
  ...cves.map(q => ({ q, want: true as const, note: "on the CISA exploited list" })),
  ...["4.2.2.2", "149.112.112.112", "76.76.2.0"].filter(q => !lists.ipsum.has(q)).map(q => ({ q, want: false as const, note: "public resolver address" })),
  ...["github.com", "cloudflare.com", "apple.com"].map(q => ({ q, want: false as const, note: "well-known domain" })),
  ...["CVE-2023-38000", "CVE-2019-10000"].filter(q => !lists.kev.has(q)).map(q => ({ q, want: false as const, note: "not on the CISA list" })),
  { q: `https://${doms[0]}/login?next=1`, want: true, note: "odd: a listed domain as a full link" },
  { q: "d41d8cd98f00b204e9800998ecf8427e", want: null, note: "odd: a file hash, not covered, must not say false" },
  { q: "Lazarus Group", want: null, note: "odd: an actor name, not covered" }, { q: "%%%", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseClean = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/indicator?indicator=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && b.malicious === c.want; if (c.want === true && b.malicious === false) falseClean++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} malicious=${String(b.malicious).padEnd(5)} ${String(b.status).padEnd(12)} ${c.q.slice(0, 42).padEnd(42)} ${c.note.padEnd(44)} | ${String(b.summary).slice(0, 100)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Listed indicators called clean: ${falseClean}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseClean === 0 ? 0 : 1);
