// 20 inputs not used while building the papers miner: 8 that should find papers (topics and real titles), 8 that should not
// (made-up titles and citations), and 4 odd inputs. Asks the live route.   BASE=http://localhost:8787 npx tsx test/fresh-papers.ts
const BASE = process.env.BASE ?? "http://localhost:8787";
type Case = { q: string; want: "found" | "none" | "bad"; note: string };
const cases: Case[] = [
  { q: "CRISPR gene editing in rice", want: "found", note: "topic" },
  { q: "microplastics in drinking water", want: "found", note: "topic" },
  { q: "Attention Is All You Need", want: "found", note: "a real title" },
  { q: "Deep Residual Learning for Image Recognition", want: "found", note: "a real title" },
  { q: "transformer models for protein structure prediction", want: "found", note: "topic" },
  { q: "malaria vaccine efficacy in children", want: "found", note: "topic" },
  { q: "Molecular structure of nucleic acids: a structure for deoxyribose nucleic acid", want: "found", note: "a real title from 1953" },
  { q: "urban heat islands and tree canopy cover", want: "found", note: "topic" },
  { q: "Ultrasonic resonance of migrating penguin colonies in Saharan salt lakes", want: "none", note: "a made-up title" },
  { q: "Graphene-reinforced violin bows improve sonata tempo stability", want: "none", note: "a made-up title" },
  { q: "Lunar tidal forcing of espresso crema thickness in Milan cafes", want: "none", note: "a made-up title" },
  { q: "Quantum annealing of sourdough starter fermentation kinetics", want: "none", note: "a made-up title" },
  { q: "Smith J. (2021) \"Bioluminescent ferns as streetlight replacements in Oslo suburbs\". Nature.", want: "none", note: "a made-up citation" },
  { q: "Blockchain ledgers for tracking hedgehog hibernation in Danish gardens", want: "none", note: "a made-up title" },
  { q: "Magnetic levitation of tortoise shells during equatorial monsoons", want: "none", note: "a made-up title" },
  { q: "Origami folding patterns predict glacier calving in Patagonian fjords", want: "none", note: "a made-up title" },
  { q: "what papers exist on long covid fatigue?", want: "found", note: "odd: a question, not a title" },
  { q: "SARS-CoV-2 spike protein", want: "found", note: "odd: hyphens and digits" },
  { q: "Lévy flights in animal foraging", want: "found", note: "odd: an accent" },
  { q: "?? !!", want: "bad", note: "odd: no words, must answer 400" },
];
let right = 0, falseClear = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/papers?query=${encodeURIComponent(c.q)}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "found" ? b.status === "found" && b.paper_titles?.length > 0 : b.status === "clear" && b.total_matches === 0);
  if (c.want === "found" && b.status === "clear") falseClear++;
  if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} n=${String(b.total_matches).padEnd(4)} ${c.note.padEnd(26)} ${c.q.slice(0, 50).padEnd(50)} | ${String(b.paper_titles?.[0] ?? b.summary).slice(0, 90)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Real topics answered as having no papers: ${falseClear}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && falseClear === 0 ? 0 : 1);
