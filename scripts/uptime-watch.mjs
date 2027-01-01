// Asks /health and one example question on each of the 22 routes every 5 minutes until a set time, and counts answers.
//   node scripts/uptime-watch.mjs <until ISO time>
// An answer is HTTP 200 within 8 seconds (the intent limit); a 503 from /health, a timeout or any other code is a miss.
import { readFileSync } from "node:fs";
const BASE = "https://alibi-sanctions-production.up.railway.app", until = Date.parse(process.argv[2]), EVERY = 5 * 60_000;
const html = readFileSync("public/index.html", "utf8"), EX = Function(`return (${html.match(/const EXAMPLES = (\{[\s\S]*?\n\});/)[1]})`)();
const M = JSON.parse(readFileSync("miners.json", "utf8")), targets = [["health", "/health"], ...M.map(m => [m.slug, `${m.path}?${new URLSearchParams(EX[m.slug] ?? {})}`])];
let asked = 0, answered = 0, rounds = 0; const misses = {};
const one = async ([name, path]) => { const t = Date.now(); try { const r = await fetch(BASE + path, { signal: AbortSignal.timeout(8000) }); await r.text();
  return { name, ok: r.status === 200, why: `HTTP ${r.status}`, ms: Date.now() - t }; } catch (e) { return { name, ok: false, why: e.name === "TimeoutError" ? "no answer in 8 s" : e.message, ms: Date.now() - t }; } };
while (true) {
  const start = Date.now(), res = []; for (const t of targets) res.push(await one(t));
  rounds++; asked += res.length; answered += res.filter(r => r.ok).length;
  const bad = res.filter(r => !r.ok); bad.forEach(b => misses[b.name] = (misses[b.name] ?? 0) + 1);
  console.log(`${new Date(start).toISOString()} round ${rounds}: ${res.length - bad.length} of ${res.length} answered${bad.length ? ". Missed: " + bad.map(b => `${b.name} (${b.why})`).join(", ") : ""}`);
  if (start + EVERY > until) break; await new Promise(r => setTimeout(r, start + EVERY - Date.now()));
}
console.log(`\n===== SUMMARY: ${answered} of ${asked} checks answered (${(100 * answered / asked).toFixed(2)}%) over ${rounds} rounds, every 5 minutes, ${targets.length} checks a round. Misses by route: ${JSON.stringify(misses)}`);
