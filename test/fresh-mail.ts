// 20 inputs not used while building the mail miner: 8 lookups that should answer NOERROR with a record, 8 that should not
// (names that do not exist), and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-mail.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { domain: string; type: string; want: "ok" | "nx" | "bad"; note: string };
const cases: Case[] = [
  ...[["mozilla.org", "MX"], ["cloudflare.com", "DMARC"], ["dropbox.com", "SPF"], ["salesforce.com", "TXT"], ["fastmail.com", "MX"], ["linkedin.com", "DMARC"], ["mailchimp.com", "SPF"], ["zoho.com", "MX"]]
    .map(([domain, type]) => ({ domain, type, want: "ok" as const, note: "publishes it" })),
  ...[["alibi-fresh-one.invalid", "MX"], ["no-such-mail-domain-4471.com", "DMARC"], ["qqq-alibi-zz.net", "SPF"], ["alibi-fresh-two.test", "TXT"], ["unregistered-alibi-9981.org", "MX"],
    ["alibi-fresh-three.invalid", "MTA-STS"], ["nothing-here-alibi-3310.io", "DMARC"], ["alibi-fresh-four.example", "SPF"]].map(([domain, type]) => ({ domain, type, want: "nx" as const, note: "does not exist" })),
  { domain: "Mailto:Someone@ProtonMail.com", type: "mx", want: "ok", note: "odd: an address with a scheme, mixed case, lower-case type" },
  { domain: "https://www.paypal.com/signin", type: "DMARC", want: "ok", note: "odd: a full web address with www." },
  { domain: "gmail.com.", type: "MTA-STS", want: "ok", note: "odd: a trailing dot" },
  { domain: "not a domain", type: "MX", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseNo = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/mail?${new URLSearchParams({ domain: c.domain, record_type: c.type })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "ok" ? b.lookup_ok === true && b.status === "found" : b.lookup_ok === false && b.status === "clear");
  if (c.want === "ok" && b.lookup_ok === false) falseNo++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} lookup_ok=${String(b.lookup_ok).padEnd(5)} ${c.domain.padEnd(34)} ${c.type.padEnd(8)} ${c.note} | ${String(b.summary).slice(0, 110)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Records that exist answered as missing: ${falseNo}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseNo === 0 ? 0 : 1);
