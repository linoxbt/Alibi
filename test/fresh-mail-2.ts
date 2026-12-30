// Lookups that fail with a DNS status other than NOERROR or NXDOMAIN must answer lookup_ok false, with the status named.
// dnssec-failed.org is a public test domain whose DNSSEC signatures are broken on purpose, so validating resolvers answer SERVFAIL.
// BASE=http://localhost:8787 npx tsx test/fresh-mail-2.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { domain: string; type: string; want: "ok" | "nx" | "fail"; note: string };
const cases: Case[] = [
  { domain: "dnssec-failed.org", type: "A", want: "fail", note: "broken DNSSEC" },
  { domain: "dnssec-failed.org", type: "MX", want: "fail", note: "broken DNSSEC" },
  { domain: "dnssec-failed.org", type: "TXT", want: "fail", note: "broken DNSSEC" },
  { domain: "www.dnssec-failed.org", type: "A", want: "fail", note: "broken DNSSEC, www dropped for mail" },
  { domain: "debian.org", type: "MX", want: "ok", note: "publishes it" },
  { domain: "kernel.org", type: "SPF", want: "ok", note: "publishes it" },
  { domain: "alibi-fresh-five.invalid", type: "A", want: "nx", note: "does not exist" },
  { domain: "never-registered-alibi-5520.net", type: "TXT", want: "nx", note: "does not exist" },
];
let right = 0, falseNo = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/mail?${new URLSearchParams({ domain: c.domain, record_type: c.type })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = r.status === 200 && (c.want === "ok" ? b.lookup_ok === true && b.status === "found" : c.want === "nx" ? b.lookup_ok === false && b.dns_status === "NXDOMAIN" : b.lookup_ok === false && !["NOERROR", "NXDOMAIN", null].includes(b.dns_status));
  if (c.want === "ok" && b.lookup_ok === false) falseNo++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} lookup_ok=${String(b.lookup_ok).padEnd(5)} ${String(b.dns_status).padEnd(9)} ${c.domain.padEnd(32)} ${c.type.padEnd(5)} ${c.note} | ${String(b.summary).slice(0, 100)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Records that exist answered as missing: ${falseNo}. Slowest reply ${ms.at(-1)} ms.`);
process.exit(right === cases.length && falseNo === 0 ? 0 : 1);
