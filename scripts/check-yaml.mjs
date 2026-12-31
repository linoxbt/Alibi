// Offline check of the rules in Telegraph's YAML Configuration page. Usage: node scripts/check-yaml.mjs yaml/*.yaml
import { readFileSync } from "node:fs"; import { createHash } from "node:crypto"; import YAML from "yaml";
const TOP = "version kind id slug protocol name description base_url input_schema output_schema intent_mapping polling cache_ttl_sec rate_limit_per_sec circuit_threshold circuit_cooldown_seconds docs limitations errors auth endpoints semantics on_chain".split(" ");
const EP = "path external_path method description intents params endpoint_base_url content_type multipart_fields param_map".split(" ");
const AUTH = "type env_var header_name value_prefix inject".split(" "), SIG = "confidence_field label_field reason_field".split(" ");
let bad = 0; const slugs = new Set();
for (const f of process.argv.slice(2)) {
  const raw = readFileSync(f), e = []; let d; try { d = YAML.parse(raw.toString("utf8")); } catch (x) { e.push("not valid YAML: " + x.message); d = {}; }
  const only = (o, ok, w) => { for (const k of Object.keys(o ?? {})) if (!ok.includes(k)) e.push(`${w}: ${k} is not an allowed field`); };
  only(d, TOP, "root"); only(d.auth, AUTH, "auth"); only(d.semantics?.signal_mapping, SIG, "signal_mapping");
  for (const k of ["version", "kind", "slug", "name", "base_url", "input_schema", "output_schema"]) if (!d[k]) e.push(`root: ${k} is required`); // the node requires both schemas though its docs say optional
  if (d.version !== "1") e.push('version must be the string "1"');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug ?? "") || !/[a-z]/.test(d.slug ?? "")) e.push("slug must be kebab-case with a letter");
  if (!/^https?:\/\//.test(d.base_url ?? "")) e.push("base_url must start with http:// or https://");
  const sup = d.semantics?.supported_intents ?? []; if (!sup.length) e.push("semantics.supported_intents is empty");
  const eps = d.endpoints ?? []; if (!eps.some(x => x.intents?.length)) e.push("no endpoint declares any intents");
  eps.forEach((x, i) => { only(x, EP, `endpoints.${i}`); for (const k of ["path", "external_path", "method", "description"]) if (!x[k]) e.push(`endpoints.${i}: ${k} is required`);
    for (const n of x.intents ?? []) if (!sup.includes(n)) e.push(`endpoints.${i}: ${n} is not in supported_intents`);
    for (const g of Object.values(x.params ?? {})) for (const p of [...(g?.required ?? []), ...(g?.optional ?? [])]) if (!p.name || !p.type || !p.intents) e.push(`endpoints.${i}: a param lacks name, type or intents`); });
  // The node refused alibi-transfer, alibi-ip and alibi-uptime on 31 December: "intent_mapping is required".
  if (!Object.keys(d.intent_mapping ?? {}).length) e.push("intent_mapping is required");
  for (const [n, m] of Object.entries(d.intent_mapping ?? {})) { if (!sup.includes(n)) e.push(`intent_mapping: ${n} is not in supported_intents`); if (m.endpoint && !eps.some(x => x.path === m.endpoint)) e.push(`intent_mapping: ${m.endpoint} is not a declared path`); }
  if (slugs.has(d.slug)) e.push("slug used twice"); slugs.add(d.slug); if (e.length) bad++;
  console.log(e.length ? "FAIL" : "ok  ", f, "0x" + createHash("sha256").update(raw).digest("hex").slice(0, 12) + "…", e.join("; "));
}
process.exit(bad ? 1 : 0);
