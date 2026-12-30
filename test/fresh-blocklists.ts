// 20 inputs not used while building the blocklist miner: 8 listed domains taken from the end of each list (the controls come from
// the start), 8 well-known clean sites, and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-blocklists.ts
import { blp, refreshBlp } from "../src/miners/blocklists.js"; import { lists, refresh } from "../src/miners/threat.js";
const BASE = process.env.BASE ?? "http://localhost:8787";
await refresh(); await refreshBlp();
const tail = (xs: string[], k: number) => xs.filter(x => /[a-z]/.test(x.split(".").at(-1)!) && !x.startsWith("www.")).slice(-200).sort(() => Math.random() - 0.5).slice(0, k);
const phish = tail([...lists.phish], 3), fromBlp = tail([...blp.domains.keys()], 3), sub = tail([...lists.phish], 2).map(d => `https://login.${d}/verify?id=1`);
type Case = { q: string; want: "flagged" | "safe" | "cannot" | "bad"; note: string };
const cases: Case[] = [
  ...phish.map(d => ({ q: `http://${d}/`, want: "flagged" as const, note: "on Phishing.Database" })),
  ...fromBlp.map(d => ({ q: `https://${d}`, want: "flagged" as const, note: "on Block List Project" })),
  ...sub.map(q => ({ q, want: "flagged" as const, note: "a page under a listed domain" })),
  ...["https://www.wikipedia.org/", "https://github.com/about", "https://www.nasa.gov", "https://www.python.org/downloads/", "https://www.gov.uk/", "https://www.mozilla.org/en-US/", "https://www.debian.org", "https://www.who.int/"]
    .map(q => ({ q, want: "safe" as const, note: "a well-known clean site" })),
  { q: "HTTPS://WWW.APACHE.ORG/Licenses/", want: "safe", note: "odd: upper case with a path" },
  { q: "www.openstreetmap.org", want: "safe", note: "odd: no scheme" },
  { q: "http://203.0.113.10/login", want: "cannot", note: "odd: an IP address, the lists hold names only" },
  { q: "this is not a url", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseSafe = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/blocklists?url=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "flagged" ? b.detections >= 1 : c.want === "safe" ? b.verdict === "Safe" && b.detections === 0 : b.verdict === "Unknown" && b.detections === null);
  if (c.want === "flagged" && b.verdict === "Safe") falseSafe++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} ${String(b.verdict).padEnd(10)} ${String(b.detections).padEnd(4)} ${c.q.slice(0, 50).padEnd(50)} ${c.note} | ${String(b.summary).slice(0, 120)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Listed domains called Safe: ${falseSafe}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseSafe === 0 ? 0 : 1);
