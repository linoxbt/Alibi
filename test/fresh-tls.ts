// TLS on the real host. Part 1 asks the hosted route about every control host by name: each broken one must be invalid, each good
// one valid. Part 2: 20 hosts not used while building, 8 valid, 8 broken, 4 odd.   BASE=https://<host> npx tsx test/fresh-tls.ts [controls|fresh]
import { BROKEN, GOOD } from "../src/miners/tls.js";
const BASE = process.env.BASE ?? "http://localhost:8787", part = process.argv[2] ?? "fresh";
type Case = { q: string; want: true | false | null | "bad"; note: string };
const fresh: Case[] = [
  { q: "github.com", want: true, note: "valid" }, { q: "www.wikipedia.org", want: true, note: "valid" }, { q: "letsencrypt.org", want: true, note: "valid" },
  { q: "www.cloudflare.com", want: true, note: "valid" }, { q: "www.gov.uk", want: true, note: "valid" }, { q: "www.mozilla.org", want: true, note: "valid" },
  { q: "www.python.org", want: true, note: "valid" }, { q: "sha256.badssl.com", want: true, note: "valid, on the test site" },
  { q: "superfish.badssl.com", want: false, note: "untrusted root (Superfish)" }, { q: "edellroot.badssl.com", want: false, note: "untrusted root (eDellRoot)" },
  { q: "dsdtestprovider.badssl.com", want: false, note: "untrusted root" }, { q: "preact-cli.badssl.com", want: false, note: "untrusted root" },
  { q: "webpack-dev-server.badssl.com", want: false, note: "untrusted root" }, { q: "expired-ecc-dv.ssl.com", want: false, note: "expired" },
  { q: "expired-rsa-ev.ssl.com", want: false, note: "expired" }, { q: "wrong.host.badssl.com:443", want: false, note: "wrong host, with a port" },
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
