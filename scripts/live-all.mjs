// Runs each approved miner's last 20-input test against the hosted service, one after another, and adds up the results.
//   node scripts/live-all.mjs
// The inputs were used before, in each miner's last run, so this measures today's service, not new inputs.
import { readFileSync, readdirSync, statSync } from "node:fs"; import { spawnSync } from "node:child_process";
const BASE = "https://alibi-sanctions-production.up.railway.app", S = JSON.parse(readFileSync("evidence/scorecard.json", "utf8")).miners;
const runs = readdirSync("evidence/quality").filter(f => /-fresh.*\.json$/.test(f)).map(f => ({ f, t: statSync(`evidence/quality/${f}`).mtimeMs, p: JSON.parse(readFileSync(`evidence/quality/${f}`, "utf8")) }));
const slugs = Object.entries(S).filter(([, v]) => /^approved/.test(v.state ?? "")).map(([k]) => k);
const NAME = { "alibi-url-live": "urlscan" }; let tot = { right: 0, n: 0, missed: 0, refused: 0 }, rows = [];
for (const s of slugs) {
  const short = NAME[s] ?? s.slice(6), mine = runs.filter(r => r.f.startsWith(`${short}-fresh`) && /test\/fresh-[\w-]+\.ts/.test(r.p.command)).sort((a, b) => b.t - a.t)[0];
  if (!mine) { console.log(`${s}: no earlier run to repeat`); continue; }
  const script = mine.p.command.match(/test\/fresh-[\w-]+\.ts/)[0], t0 = Date.now();
  const r = spawnSync("npx", ["tsx", script], { env: { ...process.env, BASE }, encoding: "utf8", maxBuffer: 5e7, timeout: 600000 }), out = r.stdout ?? "";
  console.log(`\n##### ${s} (${script}, ${Math.round((Date.now() - t0) / 1000)} s)\n${out}${r.stderr ? `[stderr]\n${r.stderr.slice(-2000)}` : ""}`);
  const m = out.match(/(\d+) of (\d+) right\. ([^:]+): (\d+)\. Slowest reply (\d+) ms, 95th percentile (\d+) ms/);
  const refused = out.split("\n").filter(l => /^(ok|MISS|WRONG|FAIL)\b/.test(l.trim()) && /\bcannot_clear\b/.test(l)).length;
  if (!m) { rows.push(`${s}: no summary line, exit ${r.status}`); continue; }
  tot.right += +m[1]; tot.n += +m[2]; tot.missed += +m[4]; tot.refused += refused;
  rows.push(`${s}: ${m[1]} of ${m[2]} right. ${m[3]}: ${m[4]}. cannot_clear: ${refused} of ${m[2]}. 95th percentile ${m[6]} ms.`);
}
console.log(`\n===== SUMMARY ${new Date().toISOString()}\n${rows.join("\n")}\nALL: ${tot.right} of ${tot.n} right on ${rows.length} miners. Listed or real entries answered as not there: ${tot.missed}. cannot_clear answers: ${tot.refused}.`);
