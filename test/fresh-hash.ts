// 20 inputs not used while building the hash miner: 8 hashes of malware samples named in public reports, 8 random hashes,
// and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-hash.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
const rand = (n: number) => [...crypto.getRandomValues(new Uint8Array(n / 2))].map(b => b.toString(16).padStart(2, "0")).join("");
type Case = { q: string; want: "listed" | "unlisted" | "harmless" | "bad"; note: string };
const cases: Case[] = [
  { q: "027cc450ef5f8c5f653329641ec1fed91f694e0d229928963b30f6b0d7d3a745", want: "listed", note: "NotPetya, SHA-256" },
  { q: "71b6a493388e7d0b40c83ce903bc6b04", want: "listed", note: "NotPetya, MD5" },
  { q: "64b0b58a2c030c77fdb2b537b2fcc4af432bc55ffb36599a31d418c7c69e94b1", want: "listed", note: "NotPetya variant, SHA-256" },
  { q: "630325cac09ac3fab908f903e3b00d0dadd5fdaa0875ed8496fcbb97a558d0da", want: "listed", note: "Bad Rabbit, SHA-256" },
  { q: "09a46b3e1be080745a6d8d88d6b5bd351b1c7586ae0dc94d0c238ee36421cafa", want: "listed", note: "WannaCry, another sample, SHA-256" },
  { q: "edb1ff2521fb4bf748111f92786d260d40407a2e8463dcd24bb09f908ee13eb9", want: "listed", note: "Olympic Destroyer, SHA-256" },
  { q: "34f917aaba5684fbe56d3c57d48ef2a1aa7cf06d", want: "listed", note: "NotPetya, SHA-1" },
  { q: "fbbdc39af1139aebba4da004475e8839", want: "listed", note: "Bad Rabbit dropper, MD5" },
  { q: "34ca1a4ad8a5a1b3a9b4c7d8d7f9e8b0a1b2c3d4e5f60718293a4b5c6d7e8f90", want: "unlisted", note: "made up, SHA-256 length" },
  { q: "d2cc3e7c0b1a4f5e6d7c8b9a0f1e2d3c", want: "unlisted", note: "made up, MD5 length" },
  ...[32, 40, 64, 32, 40, 64].map(n => ({ q: rand(n), want: "unlisted" as const, note: `random, ${n} hex` })),
  { q: "  71B6A493388E7D0B40C83CE903BC6B04 ", want: "listed", note: "odd: upper case with spaces around it" },
  { q: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", want: "harmless", note: "odd: the empty file, flagged by some engines" },
  { q: "da39a3ee5e6b4b0d3255bfef95601890afd80709", want: "harmless", note: "odd: the empty file as SHA-1" },
  { q: "not a hash", want: "bad", note: "odd: makes no sense, must answer 400" },
];
let right = 0, falseClean = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/hash?indicator=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "listed" ? b.malicious === true : (c.want === "unlisted" || c.want === "harmless") ? b.malicious === false && b.status === "clear" : false);
  if (c.want === "listed" && b.malicious === false) falseClean++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} malicious=${String(b.malicious).padEnd(5)} ${c.q.trim().slice(0, 20).padEnd(20)} ${c.note} | ${String(b.summary).slice(0, 150)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Listed malware called clean: ${falseClean}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseClean === 0 ? 0 : 1);
