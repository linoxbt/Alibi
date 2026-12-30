// 20 addresses not used while building alibi-ip: 8 listed (picked now from IPsum, DROP and the Tor list), 8 well-known public
// service addresses that should not be called malicious, and 4 odd.   BASE=http://localhost:8787 npx tsx test/fresh-ip.ts
const BASE = process.env.BASE ?? "http://localhost:8787", UA = { "user-agent": "Alibi https://github.com/linoxbt/Alibi" };
const ipsum = (await (await fetch("https://raw.githubusercontent.com/stamparm/ipsum/master/ipsum.txt")).text()).split("\n").filter(l => /^\d/.test(l)).map(l => l.split(/\s+/)).filter(([, n]) => Number(n) >= 4).map(([a]) => a);
const tor = (await (await fetch("https://check.torproject.org/torbulkexitlist")).text()).split("\n").map(s => s.trim()).filter(s => /^\d+\.\d+\.\d+\.\d+$/.test(s));
const blocks = async (u: string) => (await (await fetch(u, { headers: UA })).text()).split("\n").filter(l => l.includes('"cidr"')).map(l => JSON.parse(l).cidr as string);
const [v4, v6] = [await blocks("https://www.spamhaus.org/drop/drop_v4.json"), await blocks("https://www.spamhaus.org/drop/drop_v6.json")];
const any = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const inV4 = (c: string) => { const [b, bits] = c.split("/"), n = b.split(".").reduce((a, o) => a * 256 + Number(o), 0), size = 2 ** (32 - Number(bits)), x = n + 1 + Math.floor(Math.random() * Math.max(1, size - 2)); return [24, 16, 8, 0].map(s => Math.floor(x / 2 ** s) % 256).join("."); };
const inV6 = (c: string) => c.split("/")[0].replace(/::$/, "::") + (c.split("/")[0].endsWith("::") ? "4d2" : "");
type Case = { ip: string; want: "bad" | "notbad" | "cannot" | "400"; note: string };
const cases: Case[] = [
  ...[0, 1, 2].map(() => ({ ip: any(ipsum), want: "bad" as const, note: "IPsum, on 4+ blocklists" })),
  { ip: inV4(any(v4)), want: "bad", note: "inside a DROP IPv4 block" }, { ip: inV4(any(v4)), want: "bad", note: "inside another DROP IPv4 block" },
  { ip: inV6(any(v6)), want: "bad", note: "inside a DROP IPv6 block" },
  { ip: any(tor), want: "bad", note: "Tor exit (suspicious or worse)" }, { ip: any(tor), want: "bad", note: "another Tor exit" },
  { ip: "140.82.112.3", want: "notbad", note: "GitHub" }, { ip: "142.250.80.46", want: "notbad", note: "Google" }, { ip: "13.107.42.14", want: "notbad", note: "Microsoft" },
  { ip: "151.101.1.69", want: "notbad", note: "Fastly" }, { ip: "17.253.144.10", want: "notbad", note: "Apple" }, { ip: "208.80.154.224", want: "notbad", note: "Wikimedia" },
  { ip: "2620:0:862:ed1a::1", want: "notbad", note: "Wikimedia IPv6" }, { ip: "104.16.132.229", want: "notbad", note: "Cloudflare" },
  { ip: "[2606:4700:4700::1001]", want: "notbad", note: "odd: IPv6 in brackets" }, { ip: " 64.6.64.6 ", want: "notbad", note: "odd: spaces around it" },
  { ip: "10.0.0.5", want: "cannot", note: "odd: private address" }, { ip: "999.1.1.1", want: "400", note: "odd: not an address, must answer 400" },
];
let right = 0, wrongBad = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/ip?${new URLSearchParams({ ip: c.ip })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "400" ? r.status === 400 : r.status === 200 && (c.want === "bad" ? b.status === "found" && b.reputation !== "clean"
    : c.want === "notbad" ? b.malicious === false && b.status !== "cannot_clear" : b.status === "cannot_clear" && b.reputation === null);
  if (c.want === "notbad" && b.malicious === true) wrongBad++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} ${String(b.reputation).padEnd(10)} ${c.ip.trim().padEnd(26)} ${c.note.padEnd(32)} | ${String(b.summary).slice(0, 150)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Clean services called malicious: ${wrongBad}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 ? 0 : 1);
