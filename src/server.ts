import { readFileSync } from "node:fs"; import { execFile } from "node:child_process"; import { oldest, staleLists, type Meta } from "./lists.js"; import { Hono } from "hono"; import { serve } from "@hono/node-server"; import { z } from "zod";
import { withAlibi } from "./alibi.js"; import { loadAll, LISTS, sanctionsCheck } from "./miners/sanctions.js"; import { dnsCheck, hostOf, KNOWN } from "./miners/dns.js"; import { txCheck } from "./miners/tx.js"; import { cveCheck, cveId, POOL } from "./miners/cve.js";
const app = new Hono(), FILES = [...LISTS.map(([f]) => f), "alt.csv"], LIST_NAMES = LISTS.map(([, n]) => n);
// Lists are held in memory. They load at start and refresh once a day; a failed download or parse keeps the last good copy.
let META: Meta = {}, list: ReturnType<typeof sanctionsCheck>;
function load() { const m = JSON.parse(readFileSync("data/lists.json", "utf8")) as Meta; list = sanctionsCheck(loadAll("data"), oldest(m, FILES) ?? "unknown"); META = m; }
load();
const refresh = () => execFile(process.execPath, ["scripts/fetch-lists.mjs"], { timeout: 15 * 60e3 }, err => {
  try { load(); console.log(`lists reloaded${err ? ", some downloads failed and kept their last good copy" : ""}`); } catch (e) { console.log("reload failed, kept the lists in memory:", (e as Error).message); } });
setInterval(refresh, 24 * 36e5).unref();
// A list past its refresh window counts as down, so the miner answers cannot_clear instead of clearing from old data.
const sanctions: ReturnType<typeof sanctionsCheck> = { source: "", asOf: () => list.asOf(), plant: (q, n, s) => list.plant(q, n, s), dud: (q, s) => list.dud(q, s),
  lookup: q => { const bad = staleLists(META, FILES); if (bad.length) throw new Error(`a list is out of date (${bad.join("; ")})`); return list.lookup(q); } };
Object.defineProperty(sanctions, "source", { get: () => list.source });
app.get("/health", c => { const bad = staleLists(META, FILES); return c.json({ ok: !bad.length, lists: Object.fromEntries(FILES.map(f => [f, META[f]?.fetched_at ?? null])), problems: bad }, bad.length ? 503 : 200); });
app.get("/sanctions", async c => {
  const name = z.string().trim().min(1).max(300).parse(c.req.query("name")); const v = await withAlibi(sanctions, name); const top = v.hits[0], exact = !!top && (top.how === "same" || (top.how === "within" && top.span >= 2) || (top.how === "one_word_more" && top.middle && top.person));
  return c.json({ name, matched: v.status === "cannot_clear" ? null : exact, matches: exact ? v.hits.map(h => h.listed_name) : [], possible_matches: exact ? [] : v.hits.map(h => h.listed_name), lists: LIST_NAMES, match_score: top?.score ?? 0,
    status: v.status, summary: v.status === "found" ? (exact ? `${name} ${top.how === "within" ? "contains" : "matches"} ${top.listed_name} on ${top.list}${top.how === "one_word_more" ? ", which has one more middle name" : ""}. A name match is not proof it is the same person or company.` : `No exact match. ${v.hits.length} similar name(s) need a person to look.`) : v.why, alibi: v.alibi });
});
app.get("/dns", async c => {
  const type = z.string().trim().toUpperCase().refine(t => t in KNOWN, { message: `record_type must be one of ${Object.keys(KNOWN).join(", ")}` }).parse(c.req.query("record_type") ?? c.req.query("type") ?? "A");
  const raw = z.string().trim().min(1, "name is missing").max(300).parse(c.req.query("name")), name = hostOf(raw, type);
  if (!/^[a-z0-9_]([a-z0-9_-]{0,62})(\.[a-z0-9_]([a-z0-9_-]{0,62}))*$/.test(name) || name.length > 253) throw new Error(`${raw} is not a domain name`);
  const dq = { name, type }; let v = await withAlibi(dnsCheck(), dq); if (v.status === "cannot_clear") v = await withAlibi(dnsCheck("https://dns.google/resolve"), dq);
  const n = v.hits.length, summary = v.status === "found" ? `${name} has ${n} ${type} record${n === 1 ? "" : "s"}: ${v.hits.slice(0, 3).join(", ")}${n > 3 ? ", ..." : ""}.`
    : v.status === "clear" ? `${name} has no ${type} record. ${v.why.replace(/^Not found\. /, "")}` : v.why;
  return c.json({ name, record_type: type, has_record: v.status === "cannot_clear" ? null : v.status === "found", records: v.hits, status: v.status, summary, alibi: v.alibi });
});
const cve = cveCheck();
// Fill the cache with the controls slowly after boot, one NVD call every 15 seconds, so at most 2 of the 5 calls NVD allows in 30 seconds go to it, through the same lookup as every question. Again every 5 hours.
const warm = async () => { for (const id of Object.entries(POOL).flatMap(([y, ids]) => [...ids, `CVE-${y}-9999991`])) { await cve.lookup(id).catch(() => {}); await new Promise(r => setTimeout(r, 15000)); } };
if (process.env.NODE_ENV !== "test") { setTimeout(warm, 5000); setInterval(warm, 5 * 3600_000); }
app.get("/cve", async c => {
  const raw = z.string().trim().min(1, "cve_id is missing").max(100).parse(c.req.query("cve_id") ?? c.req.query("cve") ?? c.req.query("id")), id = cveId(raw);
  if (!id) throw new Error(`${raw} is not a CVE identifier such as CVE-2021-44228`);
  const v = await withAlibi(cve, id), h = v.hits[0], i = cve.info.get(id), who = h?.scored_by === "nvd@nist.gov" ? "NVD" : "the CVE's publisher, as listed by NVD";
  const summary = v.status === "found" ? `${id} has a CVSS ${h.version} base score of ${h.score.toFixed(1)} out of 10, scored by ${who}.`
    : v.status === "cannot_clear" ? v.why : !i?.exists ? `NVD has no ${id}. It may not be published yet, or the number may be wrong.`
    : i.nvd_status === "Rejected" ? `${id} was rejected and has no score.` : `NVD has ${id} but publishes no CVSS v3 score for it yet (NVD status: ${i.nvd_status}).`;
  return c.json({ cve_id: id, cvss_score: v.status === "found" ? h.score : null, cvss_version: h?.version ?? null, scored_by: h?.scored_by ?? null, nvd_status: i?.nvd_status ?? null,
    status: v.status, summary, alibi: v.alibi });
});
const NODES: Record<string, string[]> = { ethereum: ["https://eth.drpc.org", "https://cloudflare-eth.com"], base: ["https://mainnet.base.org"] };
app.get("/tx", async c => {
  const tx = z.string().regex(/^0x[0-9a-fA-F]{64}$/).parse(c.req.query("tx_hash")), chain = c.req.query("chain") ?? "ethereum";
  let v; if (!NODES[chain]) return c.json({ tx_hash: tx, chain, tx_status: null, status: "cannot_clear", summary: `${chain} is not covered yet.` });
  for (const n of NODES[chain]) { v = await withAlibi(txCheck(n), tx); if (v.status !== "cannot_clear") break; } const h = v!.hits[0];
  return c.json({ tx_hash: tx, chain, tx_status: v!.status === "cannot_clear" ? null : h?.status ?? "not_found", block_number: h?.block_number ?? null, from: h?.from ?? null, to: h?.to ?? null, value_eth: h?.value_eth ?? null, status: v!.status, summary: v!.why, alibi: v!.alibi });
});
app.onError((e, c) => c.json({ status: "bad_request", summary: e instanceof z.ZodError ? e.issues[0].message : e.message }, 400));
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8787) });
