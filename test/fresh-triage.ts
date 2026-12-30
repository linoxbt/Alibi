// 20 inputs not used while building the triage or CVE miners: 8 CVEs that should carry a CVSS v3 score, 8 that should not
// (numbers never assigned, CVEs too old for v3), and 4 odd inputs. Asks the live route.  BASE=http://localhost:8787 npx tsx test/fresh-triage.ts
// Goes slowly (one question every 7 seconds) to stay inside NVD's limit without a key.
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { q: string; want: "scored" | "none" | "bad"; note: string };
const cases: Case[] = [
  { q: "CVE-2018-13379", want: "scored", note: "Fortinet VPN path traversal" },
  { q: "CVE-2019-19781", want: "scored", note: "Citrix ADC" },
  { q: "CVE-2021-26855", want: "scored", note: "Exchange ProxyLogon" },
  { q: "CVE-2023-23397", want: "scored", note: "Outlook" },
  { q: "CVE-2024-6387", want: "scored", note: "OpenSSH regreSSHion" },
  { q: "CVE-2023-34362", want: "scored", note: "MOVEit Transfer" },
  { q: "CVE-2022-1388", want: "scored", note: "F5 BIG-IP" },
  { q: "CVE-2020-0796", want: "scored", note: "SMBGhost" },
  { q: "CVE-2016-77777", want: "none", note: "number never assigned" },
  { q: "CVE-2021-888888", want: "none", note: "number never assigned" },
  { q: "CVE-2033-1234", want: "none", note: "a future year" },
  { q: "CVE-2020-55555", want: "none", note: "number never assigned" },
  { q: "CVE-2000-0001", want: "none", note: "2000, before CVSS v3 existed" },
  { q: "CVE-2004-0001", want: "none", note: "2004, before CVSS v3 existed" },
  { q: "CVE-2022-666666", want: "none", note: "number never assigned" },
  { q: "CVE-2026-777777", want: "none", note: "number never assigned" },
  { q: "cve-2017-0144", want: "scored", note: "odd: lower case (EternalBlue)" },
  { q: "CVE_2021_34527", want: "scored", note: "odd: underscores (PrintNightmare)" },
  { q: "please triage CVE-2014-6271 asap", want: "scored", note: "odd: words around the identifier (Shellshock)" },
  { q: "CVE-twenty", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, wrongNull = 0, kevNull = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/triage?cve_id=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "scored" ? typeof b.cvss_base_score === "number" && b.known_exploited !== null : b.cvss_base_score === null && b.status === "clear");
  if (c.want === "scored" && b.status === "clear") wrongNull++; if (c.want === "scored" && b.known_exploited === null) kevNull++;
  if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} score=${String(b.cvss_base_score).padEnd(5)} kev=${String(b.known_exploited).padEnd(5)} epss=${String(b.epss).padEnd(8)} ${c.q.padEnd(34)} ${c.note} | ${b.summary}`);
  await new Promise(f => setTimeout(f, 7000));
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Scored CVEs answered as unscored: ${wrongNull}. Exploited-list answer missing: ${kevNull}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && wrongNull === 0 ? 0 : 1);
