import { readFileSync } from "node:fs"; import { Hono } from "hono"; import { serve } from "@hono/node-server"; import { z } from "zod";
import { withAlibi } from "./alibi.js"; import { loadAll, LISTS, sanctionsCheck } from "./miners/sanctions.js"; import { dnsCheck, KNOWN } from "./miners/dns.js"; import { txCheck } from "./miners/tx.js";
const app = new Hono(), META = JSON.parse(readFileSync("data/lists.json", "utf8")) as Record<string, { fetched_at: string; last_modified: string | null }>;
// The source date is the oldest of the lists read, so a reply never looks newer than its stalest list.
const dated = LISTS.map(([f]) => META[f]?.last_modified ?? META[f]?.fetched_at ?? null), AS_OF = dated.some(d => d === null) ? null : (dated as string[]).reduce((a, b) => Date.parse(a) <= Date.parse(b) ? a : b);
const list = sanctionsCheck(loadAll("data"), AS_OF ?? "unknown"), LIST_NAMES = LISTS.map(([, n]) => n);
app.get("/health", c => c.json({ ok: true }));
app.get("/sanctions", async c => {
  const name = z.string().trim().min(2).max(300).parse(c.req.query("name")); const v = await withAlibi(list, name); const top = v.hits[0], exact = top?.score === 1;
  return c.json({ name, matched: v.status === "cannot_clear" ? null : exact, matches: exact ? v.hits.map(h => h.listed_name) : [], possible_matches: exact ? [] : v.hits.map(h => h.listed_name), lists: LIST_NAMES, match_score: top?.score ?? 0,
    status: v.status, summary: v.status === "found" ? (exact ? `${name} matches ${top.listed_name} on ${top.list}. A name match is not proof it is the same person or company.` : `No exact match. ${v.hits.length} similar name(s) need a person to look.`) : v.why, alibi: v.alibi });
});
app.get("/dns", async c => {
  const q = z.object({ name: z.string().trim().max(253), record_type: z.string().toUpperCase().refine(t => t in KNOWN) }).parse({ name: c.req.query("name"), record_type: c.req.query("record_type") ?? "A" }), dq = { name: q.name, type: q.record_type };
  let v = await withAlibi(dnsCheck(), dq); if (v.status === "cannot_clear") v = await withAlibi(dnsCheck("https://dns.google/resolve"), dq);
  return c.json({ name: q.name, record_type: q.record_type, has_record: v.status === "cannot_clear" ? null : v.status === "found", records: v.hits, status: v.status, summary: v.why, alibi: v.alibi });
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
