// Hashes written the ways people paste them: with a type prefix, quotes, 0x, or a file name after them. Asks the live route.
// BASE=http://localhost:8787 npx tsx test/fresh-hash-2.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
const rand = (n: number) => [...crypto.getRandomValues(new Uint8Array(n / 2))].map(b => b.toString(16).padStart(2, "0")).join("");
type Case = { q: string; want: "listed" | "unlisted" | "harmless" | "bad"; note: string };
const cases: Case[] = [
  { q: "sha256:027cc450ef5f8c5f653329641ec1fed91f694e0d229928963b30f6b0d7d3a745", want: "listed", note: "NotPetya with a sha256: prefix" },
  { q: "MD5: fbbdc39af1139aebba4da004475e8839", want: "listed", note: "Bad Rabbit dropper with an MD5: prefix" },
  { q: "\"09a46b3e1be080745a6d8d88d6b5bd351b1c7586ae0dc94d0c238ee36421cafa\"", want: "listed", note: "WannaCry in quotes" },
  { q: "edb1ff2521fb4bf748111f92786d260d40407a2e8463dcd24bb09f908ee13eb9  OlympicDestroyer.exe", want: "listed", note: "a hash and a file name, as sha256sum prints it" },
  { q: "0x34f917aaba5684fbe56d3c57d48ef2a1aa7cf06d", want: "listed", note: "NotPetya SHA-1 with 0x" },
  { q: `SHA-256=${rand(64)}`, want: "unlisted", note: "random, with SHA-256=" },
  { q: `'${rand(40)}'`, want: "unlisted", note: "random SHA-1 in single quotes" },
  { q: "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", want: "harmless", note: "the empty file with a prefix" },
  { q: `${rand(64)} ${rand(64)}`, want: "bad", note: "two different hashes, must answer 400" },
  { q: "sha256:", want: "bad", note: "a prefix and no hash, must answer 400" },
];
let right = 0, falseClean = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/hash?indicator=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "listed" ? b.malicious === true : b.malicious === false && b.status === "clear");
  if (c.want === "listed" && b.malicious === false) falseClean++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} malicious=${String(b.malicious).padEnd(5)} ${c.note} | ${String(b.summary).slice(0, 140)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Listed malware called clean: ${falseClean}. Slowest reply ${ms.at(-1)} ms.`);
process.exit(right === cases.length && falseClean === 0 ? 0 : 1);
