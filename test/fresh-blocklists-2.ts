// 20 new inputs after adding CERT Polska and DNS4EU: 8 listed domains taken from the end of three lists (the controls come from the
// start), 8 well-known clean sites not used before, and 4 odd inputs. Prints how many sources flag each listed domain.
// BASE=http://localhost:8787 npx tsx test/fresh-blocklists-2.ts
import { blp, cert, refreshBlp, refreshCert } from "../src/miners/blocklists.js"; import { lists, refresh } from "../src/miners/threat.js";
const BASE = process.env.BASE ?? "http://localhost:8787";
await refresh(); await refreshBlp(); await refreshCert();
const tail = (xs: string[], k: number) => xs.filter(x => /[a-z]/.test(x.split(".").at(-1)!) && !x.startsWith("www.")).slice(-300).sort(() => Math.random() - 0.5).slice(0, k);
type Case = { q: string; want: "flagged" | "safe" | "cannot" | "bad"; note: string };
const cases: Case[] = [
  ...tail([...cert.domains], 3).map(d => ({ q: `https://${d}/`, want: "flagged" as const, note: "on CERT Polska" })),
  ...tail([...lists.phish], 3).map(d => ({ q: `http://${d}/login`, want: "flagged" as const, note: "on Phishing.Database" })),
  ...tail([...blp.domains.keys()], 2).map(d => ({ q: `https://${d}`, want: "flagged" as const, note: "on Block List Project" })),
  ...["https://www.kernel.org/", "https://archive.org/details/texts", "https://www.rust-lang.org", "https://www.w3.org/TR/", "https://europa.eu/", "https://www.un.org/en/", "https://www.ietf.org/", "https://www.mit.edu/"]
    .map(q => ({ q, want: "safe" as const, note: "a well-known clean site" })),
  { q: "https://www.postgresql.org:443/docs/", want: "safe", note: "odd: an explicit port" },
  { q: "https://someone@www.openbsd.org/", want: "safe", note: "odd: a user name before the host" },
  { q: "http://192.0.2.77/admin", want: "cannot", note: "odd: a documentation-range IP address" },
  { q: "not even close", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseSafe = 0; const ms: number[] = [], counts: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/blocklists?url=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "flagged" ? b.detections >= 1 : c.want === "safe" ? b.verdict === "Safe" && b.detections === 0 : b.verdict === "Unknown" && b.detections === null);
  if (c.want === "flagged") { counts.push(b.detections ?? 0); if (b.verdict === "Safe") falseSafe++; } if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} ${String(b.verdict).padEnd(10)} ${String(b.detections).padEnd(4)} ${c.note.padEnd(36)} | ${String(b.summary).slice(0, 150)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Listed domains called Safe: ${falseSafe}. Sources flagging each listed domain: ${counts.join(", ")} of 6. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseSafe === 0 ? 0 : 1);
