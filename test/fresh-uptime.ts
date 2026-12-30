// 20 inputs not used while building the uptime miner: 8 sites that are up, 8 that are not (names that do not exist, closed ports),
// and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-uptime.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { q: string; want: "up" | "down" | "cannot" | "bad"; note: string };
const cases: Case[] = [
  ...["https://www.nasa.gov/", "https://www.bbc.com/", "https://www.rust-lang.org/", "https://nodejs.org/en", "https://www.openstreetmap.org/", "https://www.who.int/", "https://archive.org/", "https://www.gnu.org/"]
    .map(q => ({ q, want: "up" as const, note: "a site that is up" })),
  ...["https://alibi-fresh-1.invalid/", "https://no-site-here.example/", "http://does-not-exist.alibi-fresh.test/", "https://qqq-gone.invalid/status", "https://alibi-z.invalid/", "https://nothing.alibi-fresh.invalid/"]
    .map(q => ({ q, want: "down" as const, note: "a name that does not exist" })),
  { q: "https://github.com:81/", want: "down", note: "a port nothing listens on" },
  { q: "http://example.com:9/", want: "down", note: "the discard port, closed" },
  { q: "www.iana.org", want: "up", note: "odd: no scheme" },
  { q: "HTTPS://WWW.W3.ORG/STATUS", want: "up", note: "odd: upper case, a page that may not exist (any HTTP answer is up)" },
  { q: "http://192.168.1.1/", want: "cannot", note: "odd: a private address, not checked" },
  { q: "not a host at all", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseDown = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/uptime?target=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "up" ? b.reachable === true : c.want === "down" ? b.reachable === false && b.status === "clear" : b.status === "cannot_clear" && b.up === null);
  if (c.want === "up" && b.reachable === false) falseDown++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} up=${String(b.up).padEnd(5)} ${String(b.http_status).padEnd(4)} ${c.q.padEnd(42)} ${c.note} | ${String(b.summary).slice(0, 110)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Up sites called down: ${falseDown}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseDown === 0 ? 0 : 1);
