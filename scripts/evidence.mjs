// Records proofs, checks them, and builds README.md from them.
//   node scripts/evidence.mjs record <group>/<id> "<claim>" -- <command...>
//   node scripts/evidence.mjs verify
//   node scripts/evidence.mjs readme
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, statSync } from "node:fs";
import { spawnSync, execSync } from "node:child_process"; import { createHash } from "node:crypto"; import { dirname, join } from "node:path";
const sha = b => createHash("sha256").update(b).digest("hex"), json = f => JSON.parse(readFileSync(f, "utf8"));
const SECRET = /(anjoman_[A-Za-z0-9]{12,}|(PRIVATE_KEY|API_KEY|SECRET|TOKEN)\s*[=:]\s*["']?(0x)?[A-Za-z0-9_-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY)/;
const walk = d => !existsSync(d) ? [] : readdirSync(d).flatMap(f => statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]);
const git = c => { try { return execSync(`git ${c}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return "no-commit"; } };
const [cmd, ...a] = process.argv.slice(2);

if (cmd === "record") {
  const i = a.indexOf("--"), [id, claim] = a, run = a.slice(i + 1); if (i < 2 || !run.length) throw new Error('record <group>/<id> "<claim>" -- <command>');
  const dirty = git("status --porcelain") !== "", t = Date.now(), r = spawnSync(run[0], run.slice(1), { encoding: "utf8", maxBuffer: 5e7 }), out = (r.stdout ?? "") + (r.stderr ? `\n[stderr]\n${r.stderr}` : "");
  if (SECRET.test(out)) throw new Error("The output looks like it holds a secret. Nothing was saved.");
  const raw = `evidence/raw/${id}.txt`; mkdirSync(dirname(raw), { recursive: true }); writeFileSync(raw, out);
  const f = `evidence/${id}.json`; mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify({ id, claim, command: run.join(" "), exit_code: r.status, ran_at: new Date(t).toISOString(), ms: Date.now() - t, commit: git("rev-parse HEAD"), dirty, raw, sha256: sha(out) }, null, 2));
  console.log(`${r.status === 0 ? "saved" : "saved a FAILING run"}: ${f}`);
}
if (cmd === "verify") {
  let bad = 0; const no = (f, m) => { bad++; console.log("FAIL", f, m); };
  for (const f of walk("evidence").filter(f => f.endsWith(".json") && !/scorecard|sources/.test(f))) { const p = json(f);
    if (!p.raw) continue; if (!existsSync(p.raw)) no(f, "raw output is missing"); else if (sha(readFileSync(p.raw)) !== p.sha256) no(f, "raw output changed after it was recorded"); }
  for (const f of walk("evidence")) if (SECRET.test(readFileSync(f, "utf8"))) no(f, "looks like it holds a secret");
  for (const r of json("evidence/scorecard.json").rows) { if (r.result == null) continue; if (!r.proof) no("scorecard", `"${r.measure}" has a result and no proof`); else if (!existsSync(r.proof)) no("scorecard", `"${r.measure}" points to ${r.proof}, which does not exist`); }
  console.log(bad ? `${bad} problem(s)` : "every result has a proof and every proof is intact"); process.exit(bad ? 1 : 0);
}
if (cmd === "readme") {
  // README.md = docs/README.template.md with the numbers filled in from evidence/scorecard.json and miners.json.
  const S = json("evidence/scorecard.json"), M = json("miners.json"), cell = v => v == null ? "not measured" : String(v), esc = v => String(v).replace(/\|/g, "\\|");
  const row = r => `| ${r.measure} | ${cell(r.result)} | ${r.target} | ${r.result == null ? "-" : r.pass ? "pass" : "FAIL"} | ${r.proof ? `[proof](${r.proof})` : "-"} |`;
  const mrow = m => { const s = S.miners?.[m.slug] ?? {}; return `| ${m.name} | \`${m.intent}\` | ${cell(s.id)} | ${cell(s.state)} | ${cell(s.false_clears)} | ${cell(s.refusals)} | ${cell(s.p95_ms)} | ${s.proof ? `[proof](${s.proof})` : "-"} |`; };
  const crow = m => `| ${m.name} | \`GET ${m.path}\` | ${esc(m.does)} | ${esc(m.sources)} |`;
  const shown = M.filter(m => m.wave < 4 || S.miners?.[m.slug]);
  const live = M.filter(m => /^approved/.test(S.miners?.[m.slug]?.state ?? "")).length;
  const tests = readdirSync("test").filter(f => f.endsWith(".test.ts")).reduce((n, f) => n + (readFileSync(join("test", f), "utf8").match(/^\s*(it|test)\(/gm) ?? []).length, 0);
  const fill = { LIVE: live, TOTAL: M.length, TESTS: tests, UPDATED: S.updated, UPDATED_BADGE: encodeURIComponent(S.updated),
    SCORE_TABLE: ["| Measure | Result | Target | Pass | Proof |", "| --- | --- | --- | --- | --- |", ...S.rows.map(row)].join("\n"),
    MINER_TABLE: ["| Miner | Intent | Id | Entry test | False clears | Refusals | p95 ms | Proof |", "| --- | --- | --- | --- | --- | --- | --- | --- |", ...shown.map(mrow)].join("\n"),
    CHECKS_TABLE: ["| Check | Route | What it answers | Sources |", "| --- | --- | --- | --- |", ...shown.map(crow)].join("\n"),
    MISSES: S.misses.map(x => `- ${x}`).join("\n"), REPRODUCE: S.reproduce.join("\n") };
  const out = readFileSync("docs/README.template.md", "utf8").replace(/\{\{([A-Z_]+)\}\}/g, (_, k) => { if (!(k in fill)) throw new Error(`README template names {{${k}}}, which is not filled`); return String(fill[k]); });
  writeFileSync("README.md", out);
  console.log("wrote README.md");
}
