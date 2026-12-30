// 20 inputs not used while building the DNS miner: 8 that should have the record, 8 that should not, 4 odd ones.
// Asks the live route, so it checks the reply too.   BASE=http://localhost:8787 npx tsx test/fresh-dns.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { name: string; type: string; want: boolean | null; note: string };
const cases: Case[] = [
  { name: "yahoo.com", type: "MX", want: true, note: "mail provider" },
  { name: "apple.com", type: "TXT", want: true, note: "large company, SPF and verification records" },
  { name: "facebook.com", type: "AAAA", want: true, note: "serves IPv6" },
  { name: "bbc.co.uk", type: "NS", want: true, note: "second-level country domain" },
  { name: "cloudflare.com", type: "A", want: true, note: "plain A record" },
  { name: "mozilla.org", type: "SOA", want: true, note: "zone apex" },
  { name: "_xmpp-client._tcp.jabber.org", type: "SRV", want: true, note: "client SRV record, not the server one used as a control" },
  { name: "208.67.222.222", type: "PTR", want: true, note: "an IP address given for PTR" },
  { name: "quillfern-bakery-alibi-test.com", type: "A", want: false, note: "made-up domain" },
  { name: "nosuchplace-alibi.org", type: "MX", want: false, note: "made-up domain" },
  { name: "example.com", type: "CNAME", want: false, note: "a zone apex cannot carry a CNAME" },
  { name: "_nothing._tcp.example.com", type: "SRV", want: false, note: "SRV name that does not exist" },
  { name: "192.0.2.1", type: "PTR", want: false, note: "documentation address with no reverse name" },
  { name: "kestrel-valley-alibi.net", type: "TXT", want: false, note: "made-up domain" },
  { name: "unused-label.iana.org", type: "AAAA", want: false, note: "a name under a real domain that does not exist" },
  { name: "harbourline-freight-alibi.co.uk", type: "NS", want: false, note: "made-up domain under a country domain" },
  { name: "https://www.wikipedia.org/wiki/Domain_Name_System", type: "A", want: true, note: "odd: a full URL" },
  { name: "someone@gmail.com", type: "mx", want: true, note: "odd: an email address and a lower-case type" },
  { name: "GITHUB.COM.", type: "A", want: true, note: "odd: upper case with a trailing dot" },
  { name: "not a domain", type: "A", want: null, note: "odd: makes no sense, must answer 400" },
];
let right = 0, wrongClear = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/dns?name=${encodeURIComponent(c.name)}&record_type=${c.type}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === null ? r.status === 400 : r.status === 200 && b.has_record === c.want;
  if (c.want === true && b.has_record === false) wrongClear++;
  if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} has_record=${String(b.has_record).padEnd(5)} ${c.type.padEnd(5)} ${c.name.padEnd(46)} ${c.note} | ${b.summary}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Records missed: ${wrongClear}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && wrongClear === 0 ? 0 : 1);
