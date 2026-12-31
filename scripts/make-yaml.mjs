// Build one YAML per miner from miners.json. Usage: BASE_URL=https://api.example.com REPO_URL=https://github.com/you/alibi node scripts/make-yaml.mjs [slug ...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import YAML from "yaml";
const { BASE_URL, REPO_URL } = process.env;
if (!/^https:\/\//.test(BASE_URL ?? "") || !/^https:\/\//.test(REPO_URL ?? "")) throw new Error("Set BASE_URL and REPO_URL to https:// addresses");
mkdirSync("yaml", { recursive: true });
// Each answer field's type comes from the intent's live contract. When the contract lists no answer fields, miners.json gives them in out_types. A field the miner may leave unset when it cannot check is nullable.
const TYPE = { string: "string", bool: "boolean", list: "array", number: "number", integer: "integer", object: "object", date: "string", enum: "string" };
const live = async i => { const r = await fetch(`https://devnode.telegraphprotocol.com/engine/v1/intents/${i}`); if (!r.ok) throw new Error(`intent ${i} answered ${r.status}`); return await r.json(); };
const only = process.argv.slice(2); // slugs to build; none means every miner
for (const m of JSON.parse(readFileSync("miners.json", "utf8")).filter(x => !only.length || only.includes(x.slug))) {
  const spec = await live(m.intent), fields = Object.fromEntries((spec.response?.fields ?? []).map(f => [f.name, f])), allowed = Object.fromEntries((spec.request?.params ?? []).filter(p => p.allowed).map(p => [p.name, p.allowed]));
  const outType = f => { const t = TYPE[fields[f]?.type ?? m.out_types?.[f]?.type]; if (!t) throw new Error(`${m.slug}: ${f} has no type in the live ${m.intent} contract`); return t === "string" || t === "array" ? t : [t, "null"]; };
  const p = x => ({ name: x.name, type: x.type, intents: ["*"], description: x.description });
  const req = m.params.filter(x => x.required).map(p), opt = m.params.filter(x => !x.required).map(p);
  // When the contract has its own "status" (the transaction lookup does), Alibi's found, clear or cannot_clear is sent as alibi_status.
  const own = fields.status ? "alibi_status" : "status";
  const doc = {
    version: "1", kind: "miner", slug: m.slug, protocol: "generic", name: m.name,
    description: `${m.does} Every "not found" is tested against known entries at the same moment. Sources: ${m.sources}.`,
    base_url: BASE_URL, docs: { repository: REPO_URL }, auth: { type: "none" },
    // The node's schema requires both blocks, top level only. Its docs list them as optional; the node refused a YAML without them on 28 December.
    input_schema: { type: "object", ...(req.length && { required: req.map(x => x.name) }),
      properties: Object.fromEntries(m.params.map(x => [x.name, { type: x.type, ...(allowed[x.name] && { enum: allowed[x.name] }), description: x.description }])) },
    output_schema: { type: "object", required: [own, "summary", "alibi"], properties: {
      ...Object.fromEntries(Object.keys(m.out ?? {}).map(f => [f, { type: outType(f), description: fields[f]?.description ?? m.out_types?.[f]?.description }])),
      [own]: { type: "string", enum: ["found", "clear", "cannot_clear"], description: "found, clear, or cannot_clear when the check could not prove it would have found a known entry" },
      summary: { type: "string", description: "One plain sentence a person can act on" },
      alibi: { type: "object", description: "Source, source date, controls planted and caught, harmless control ignored, seed and time taken" } } },
    rate_limit_per_sec: 5, circuit_threshold: 5, circuit_cooldown_seconds: 30,
    errors: { message_path: "summary" },
    endpoints: [{ path: m.path, external_path: m.path, method: "GET", description: m.does, intents: [m.intent],
      params: { query: { ...(req.length && { required: req }), ...(opt.length && { optional: opt }) } } }],
    // The primary decision is the field the intent is scored on, when the miner returns it.
    semantics: { signal_mapping: { label_field: Object.keys(m.out ?? {}).find(f => fields[f]?.scored) ?? own, reason_field: "summary" }, supported_intents: [m.intent] },
  };
  if (m.out) doc.intent_mapping = { [m.intent]: { endpoint: m.path,
    input: Object.fromEntries(m.params.map(x => [x.name, { from: x.name, how: x.description }])),
    output: Object.fromEntries(Object.entries(m.out).map(([field, path]) => [field, { path, ...(fields[field]?.unit && { unit: fields[field].unit }) }])) } };
  writeFileSync(`yaml/${m.slug}.yaml`, YAML.stringify(doc, { lineWidth: 0 }));
}
console.log("wrote yaml/ for every miner in miners.json");
