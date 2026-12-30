// 20 addresses not used while building: 8 safe pages, 8 unsafe (listed phishing domains drawn now, Cloudflare-blocked test names,
// EICAR copies at other paths), 4 odd. Asks the live route.   BASE=https://<host> npx tsx test/fresh-urlscan.ts
import { lists, refresh } from "../src/miners/threat.js";
const BASE = process.env.BASE ?? "http://localhost:8787"; await refresh();
const doms = [...lists.phish].filter(d => !d.startsWith("www.") && d.length < 40).sort(() => Math.random() - 0.5).slice(0, 5);
type Case = { q: string; want: true | false | null | "bad"; note: string };
const cases: Case[] = [
  ...["https://github.com/", "https://www.gov.uk/", "https://www.bbc.com/news", "https://developer.mozilla.org/en-US/", "https://www.rust-lang.org/", "https://archive.org/", "https://www.nasa.gov/", "https://www.who.int/"].map(q => ({ q, want: true as const, note: "a well-known page" })),
  ...doms.map(q => ({ q: `http://${q}/`, want: false as const, note: "a listed phishing domain, drawn now" })),
  { q: "https://malware.testcategory.com/download", want: false, note: "Cloudflare's malware test name, another path" },
  { q: "https://phishing.testcategory.com/login", want: false, note: "Cloudflare's phishing test name, another path" },
  { q: "http://malware.wicar.org/data/eicar.com", want: false, note: "the EICAR file over plain http" },
  { q: "GitHub.com/features", want: true, note: "odd: no scheme, capitals" },
  { q: "http://127.0.0.1.nip.io/", want: null, note: "odd: a public name pointing to 127.0.0.1, must not be fetched" },
  { q: "https://no-such-host.alibi-test.invalid/", want: null, note: "odd: does not exist, must not say safe" },
  { q: "javascript:alert(1)", want: "bad", note: "odd: not a web address, must answer 400" },
];
let right = 0, falseSafe = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/url-scan?url=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && b.safe === c.want; if (c.want !== true && b.safe === true) falseSafe++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} safe=${String(b.safe).padEnd(5)} ${String(b.status).padEnd(12)} ${c.q.slice(0, 44).padEnd(44)} ${c.note.padEnd(48)} | ${String(b.summary).slice(0, 110)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Unsafe or unchecked addresses called safe: ${falseSafe}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseSafe === 0 ? 0 : 1);
