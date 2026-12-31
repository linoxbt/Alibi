// 20 addresses not used while building alibi-ip or in test/fresh-ip.ts: 8 listed (picked now from blocklist.de, IPsum, DROP and the
// Tor list), 8 root name server addresses that should not be called malicious, and 4 odd: a plain question, another parameter name,
// a POST body and text with no address.  For the 8 clean ones the answer must also name the owner's AS number.
//   BASE=http://localhost:8787 npx tsx test/fresh-ip-2.ts
const BASE = process.env.BASE ?? "http://localhost:8787", UA = { "user-agent": "Alibi https://github.com/linoxbt/Alibi" };
const lines = async (u: string) => (await (await fetch(u, { headers: UA })).text()).split("\n").map(s => s.trim()).filter(s => /^\d+\.\d+\.\d+\.\d+$/.test(s));
const ipsum = (await (await fetch("https://raw.githubusercontent.com/stamparm/ipsum/master/ipsum.txt")).text()).split("\n").filter(l => /^\d/.test(l)).map(l => l.split(/\s+/)).filter(([, n]) => Number(n) >= 5).map(([a]) => a);
const [ssh, mail, strong, tor] = await Promise.all(["ssh", "mail", "strongips"].map(k => lines(`https://lists.blocklist.de/lists/${k}.txt`)).concat(lines("https://check.torproject.org/torbulkexitlist")));
const v4 = (await (await fetch("https://www.spamhaus.org/drop/drop_v4.json", { headers: UA })).text()).split("\n").filter(l => l.includes('"cidr"')).map(l => JSON.parse(l).cidr as string);
for (const [k, xs] of Object.entries({ ipsum, ssh, mail, strong, tor, v4 })) if (!xs.length) { console.log(`could not read the ${k} list, so its cases cannot be picked; stopping`); process.exit(1); }
const any = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const inV4 = (c: string) => { const [b, bits] = c.split("/"), n = b.split(".").reduce((a, o) => a * 256 + Number(o), 0), size = 2 ** (32 - Number(bits)), x = n + 1 + Math.floor(Math.random() * Math.max(1, size - 2)); return [24, 16, 8, 0].map(s => Math.floor(x / 2 ** s) % 256).join("."); };
type Case = { send: Record<string, string>; post?: boolean; want: "bad" | "notbad" | "400"; note: string };
const q = (ip: string): Record<string, string> => ({ ip });
const cases: Case[] = [
  { send: q(any(ssh)), want: "bad", note: "blocklist.de, SSH attacks" }, { send: q(any(mail)), want: "bad", note: "blocklist.de, mail attacks" },
  { send: q(any(strong)), want: "bad", note: "blocklist.de, attacking for months" },
  { send: q(any(ipsum)), want: "bad", note: "IPsum, on 5+ blocklists" }, { send: q(any(ipsum)), want: "bad", note: "IPsum, another" },
  { send: q(inV4(any(v4))), want: "bad", note: "inside a DROP IPv4 block" }, { send: q(any(tor)), want: "bad", note: "Tor exit (suspicious or worse)" },
  { send: { question: `Is ${any(ssh)} safe to allow through our firewall?` }, want: "bad", note: "odd: a plain question, SSH attacker" },
  { send: q("198.41.0.4"), want: "notbad", note: "a.root-servers.net" }, { send: q("170.247.170.2"), want: "notbad", note: "b.root-servers.net" },
  { send: q("192.33.4.12"), want: "notbad", note: "c.root-servers.net" }, { send: q("199.7.91.13"), want: "notbad", note: "d.root-servers.net" },
  { send: q("192.5.5.241"), want: "notbad", note: "f.root-servers.net" }, { send: q("193.0.14.129"), want: "notbad", note: "k.root-servers.net" },
  { send: q("2001:500:2f::f"), want: "notbad", note: "f.root-servers.net, IPv6" },
  { send: { ip_address: "202.12.27.33" }, want: "notbad", note: "odd: ip_address, m.root-servers.net" },
  { send: { ip: "2001:7fd::1" }, post: true, want: "notbad", note: "odd: POST body, k.root IPv6" },
  { send: { question: "what does a bad address look like?" }, want: "400", note: "odd: text with no address, must answer 400" },
  { send: q("192.36.148.17"), want: "notbad", note: "i.root-servers.net" }, { send: q("199.7.83.42"), want: "notbad", note: "l.root-servers.net" },
];
let right = 0, wrongBad = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = c.post ? await fetch(`${BASE}/ip`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c.send) }) : await fetch(`${BASE}/ip?${new URLSearchParams(c.send)}`);
  const b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "400" ? r.status === 400 : r.status === 200 && (c.want === "bad" ? b.status === "found" && b.reputation !== "clean"
    : b.malicious === false && b.status !== "cannot_clear" && typeof b.asn === "number");
  if (c.want === "notbad" && b.malicious === true) wrongBad++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} ${String(b.reputation).padEnd(10)} AS${String(b.asn).padEnd(7)} ${String(b.ip ?? "").padEnd(18)} ${c.note.padEnd(40)} ${String(Date.now() - t).padStart(5)} ms | ${String(b.summary).slice(0, 220)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Clean addresses called malicious: ${wrongBad}. Slowest reply ${ms[ms.length - 1]} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(0);
