// Build one YAML per miner from miners.json. Usage: BASE_URL=https://api.example.com REPO_URL=https://github.com/you/alibi node scripts/make-yaml.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import YAML from "yaml";
const { BASE_URL, REPO_URL } = process.env;
if (!/^https:\/\//.test(BASE_URL ?? "") || !/^https:\/\//.test(REPO_URL ?? "")) throw new Error("Set BASE_URL and REPO_URL to https:// addresses");
mkdirSync("yaml", { recursive: true });
for (const m of JSON.parse(readFileSync("miners.json", "utf8"))) {
  const p = x => ({ name: x.name, type: x.type, intents: ["*"], description: x.description });
  const req = m.params.filter(x => x.required).map(p), opt = m.params.filter(x => !x.required).map(p);
  const doc = {
    version: "1", kind: "miner", slug: m.slug, protocol: "generic", name: m.name,
    description: `${m.does} Every "not found" is tested against known entries at the same moment. Sources: ${m.sources}.`,
    base_url: BASE_URL, docs: { repository: REPO_URL }, auth: { type: "none" },
    rate_limit_per_sec: 5, circuit_threshold: 5, circuit_cooldown_seconds: 30,
    errors: { message_path: "summary" },
    endpoints: [{ path: m.path, external_path: m.path, method: "GET", description: m.does, intents: [m.intent],
      params: { query: { ...(req.length && { required: req }), ...(opt.length && { optional: opt }) } } }],
    semantics: { signal_mapping: { label_field: "status", reason_field: "summary" }, supported_intents: [m.intent] },
  };
  if (m.out) doc.intent_mapping = { [m.intent]: { endpoint: m.path,
    input: Object.fromEntries(m.params.map(x => [x.name, { from: x.name, how: x.description }])),
    output: Object.fromEntries(Object.entries(m.out).map(([field, path]) => [field, { path }])) } };
  writeFileSync(`yaml/${m.slug}.yaml`, YAML.stringify(doc, { lineWidth: 0 }));
}
console.log("wrote yaml/ for every miner in miners.json");
