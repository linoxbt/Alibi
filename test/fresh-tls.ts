// TLS on the real host. Part 1 asks the hosted route about every control host by name: each broken one must be invalid, each good
// one valid. Part 2: 20 hosts not used while building, 8 valid, 8 broken, 4 odd.   BASE=https://<host> npx tsx test/fresh-tls.ts [controls|fresh]
import { BROKEN, GOOD } from "../src/miners/tls.js";
const BASE = process.env.BASE ?? "http://localhost:8787", part = process.argv[2] ?? "fresh";
type Case = { q: string; want: true | false | null | "bad"; note: string };
const fresh: Case[] = [
  { q: "github.com", want: true, note: "valid" }, { q: "www.wikipedia.org", want: true, note: "valid" }, { q: "letsencrypt.org", want: true, note: "valid" },
  { q: "www.cloudflare.com", want: true, note: "valid" }, { q: "www.gov.uk", want: true, note: "valid" }, { q: "www.mozilla.org", want: true, note: "valid" },
  { q: "www.python.org", want: true, note: "valid" }, { q: "www.digicert.com", want: true, note: "valid" },
  { q: "assured-id-root-g2-expired.chain-demos.digicert.com", want: false, note: "expired, DigiCert test site" }, { q: "expired.gsr4.demosite.pki.goog", want: false, note: "expired, Google test site" },
  { q: "expired.e46.roots.globalsign.com", want: false, note: "expired, GlobalSign test site" }, { q: "expired.gdig2.catest.godaddy.com", want: false, note: "expired, GoDaddy test site" },
  { q: "expired-certumtlsrsarootca.certificates.certum.pl", want: false, note: "expired, Certum test site" }, { q: "certdemo-ov-expired.tls.d-trust.net", want: false, note: "expired, D-Trust test site" },
  { q: "ev-root-expired.chain-demos.digicert.com", want: false, note: "expired, DigiCert EV test site" }, { q: "expired.business.ca22.ssl.buypass.no:443", want: false, note: "expired, Buypass, with a port" },
  { q: "https://GitHub.com/login", want: true, note: "odd: a full link in capitals" }, { q: "github.com.", want: true, note: "odd: a trailing dot" },
  { q: "no-such-host.alibi-test.invalid", want: null, note: "odd: does not exist, must not say false" }, { q: "not a host", want: "bad", note: "odd: makes no sense, must answer 400" },
];
const cases: Case[] = part === "controls" ? [...BROKEN.map(q => ({ q, want: false as const, note: "control: broken" })), ...GOOD.map(q => ({ q, want: true as const, note: "harmless control: good" }))] : fresh;
let right = 0, wrongValid = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/tls?host=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && b.certificate_valid === c.want;
  if (c.want === false && b.certificate_valid === true) wrongValid++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} valid=${String(b.certificate_valid).padEnd(5)} ${String(b.status).padEnd(12)} ${c.q.padEnd(32)} ${c.note.padEnd(36)} | ${String(b.summary).slice(0, 120)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Broken certificates called valid: ${wrongValid}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= cases.length - (part === "controls" ? 0 : 2) && wrongValid === 0 ? 0 : 1);
