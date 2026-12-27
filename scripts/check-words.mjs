// Fails when public text uses a banned word, phrase, claim or leftover. Usage: node scripts/check-words.mjs README.md docs miners.json
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"; import { join } from "node:path";
const B = JSON.parse(readFileSync("banned-words.json", "utf8"));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’]").replace(/ /g, "\\s+");
const rules = Object.entries(B).flatMap(([kind, list]) => list.map(w => ({ kind, w, re: new RegExp(`(?<![\\w-])${esc(w)}(?![\\w-])`, "i") })));
const files = p => statSync(p).isDirectory() ? readdirSync(p).filter(f => f !== "node_modules" && !f.startsWith(".")).flatMap(f => files(join(p, f))) : /\.(md|html|yaml|yml|txt|json)$/.test(p) ? [p] : [];
let n = 0;
for (const f of process.argv.slice(2).filter(existsSync).flatMap(files)) { if (/banned-words\.json|AGENTS\.md|evidence[\\/]raw/.test(f)) continue;
  readFileSync(f, "utf8").split("\n").forEach((line, i) => { const t = line.replace(/https?:\/\/\S+/g, "");
    for (const r of rules) if (r.re.test(t)) { n++; console.log(`${f}:${i + 1}  ${r.kind}: "${r.w}"`); }
    if (/\u2014/.test(t)) { n++; console.log(`${f}:${i + 1}  punctuation: em dash`); }
    if (/\p{Extended_Pictographic}/u.test(t.replace(/[©®™]/g, ""))) { n++; console.log(`${f}:${i + 1}  punctuation: emoji`); } }); }
console.log(n ? `${n} problem(s)` : "clean"); process.exit(n ? 1 : 0);
