// The console page at / and the list it reads at /catalog. Both only read: neither changes how any check answers,
// and the page calls the same public routes an agent calls.
import { readFileSync, readdirSync } from "node:fs";
import type { Hono } from "hono";

type Param = { name: string; type?: string; required?: boolean; description?: string };
type Miner = { slug: string; name: string; intent: string; path: string; does: string; params: Param[]; sources: string; missions?: string[] };
type Network = { id: number; reachable: boolean; paused?: boolean; mode_reason?: string | null; activation?: string | null; state?: string | null; position?: number | null; reason?: string | null; decided_at?: string | null; recorded?: string | null };

const VALIDATION = "https://devnode.telegraphprotocol.com/api/miners";

export function catalog(dir = "."): Miner[] {
  return (JSON.parse(readFileSync(`${dir}/miners.json`, "utf8")) as Miner[])
    .map(({ slug, name, intent, path, does, params, sources, missions }) => ({ slug, name, intent, path, does, params, sources, missions }));
}

// The registration id of each miner comes from the scorecard. Its recorded state is shown only when the network cannot be reached.
function recorded(dir: string): Record<string, { id?: number; state?: string }> {
  try { return (JSON.parse(readFileSync(`${dir}/evidence/scorecard.json`, "utf8")) as { miners: Record<string, { id?: number; state?: string }> }).miners; }
  catch { return {}; }
}

// The last recorded live test of each check: the run of 20 new inputs against the hosted service, read from evidence/.
// Each line of its saved output is one question; nothing here is measured again.
export type LiveRow = { ok: boolean; http: number | null; status: string | null; asked: string; answer: string };
export type LiveTest = { id: string; claim: string; ran_at: string; summary: string; rows: LiveRow[]; proof: string };
const KEYS: Record<string, string> = { "alibi-url-live": "urlscan" };
const REPO = "https://github.com/linoxbt/Alibi/blob/main";
type Run = { id: string; claim: string; command: string; ran_at: string };
function parseRows(text: string): LiveRow[] {
  return text.split("\n").filter(l => /^(ok|MISS)\s/.test(l)).map(l => {
    const bar = l.indexOf(" | "), left = bar >= 0 ? l.slice(0, bar) : l, answer = bar >= 0 ? l.slice(bar + 3).trim() : "";
    const h = left.match(/HTTP (\d{3})\s+(\S+)/);
    const asked = left.replace(/^(ok|MISS)\s+/, "").replace(/\d+ ms\s+/, "").replace(/HTTP \d{3}\s+\S+\s*/, "")
      .split(/\s+/).filter(w => !w.includes("=")).join(" ").trim()
      // Columns that only repeat the answer (a status word, true, null) are dropped from the front of the question.
      .replace(/^((succeeded|failed|reverted|pending|null|undefined|true|false|listed|not_listed|active|inactive|valid|invalid|up|down)\s+)+/i, "");
    return { ok: l.startsWith("ok"), http: h ? Number(h[1]) : null, status: h ? h[2] : null, asked, answer };
  });
}
export function liveTests(dir: string, slugs: string[]): Record<string, LiveTest> {
  const out: Record<string, LiveTest> = {}, q = `${dir}/evidence/quality`;
  let runs: Run[] = [];
  try { runs = readdirSync(q).filter(f => f.endsWith(".json")).map(f => { try { return JSON.parse(readFileSync(`${q}/${f}`, "utf8")) as Run; } catch { return null; } }).filter((r): r is Run => !!r?.id); }
  catch { return out; }
  const raw = (r: Run) => { try { return readFileSync(`${dir}/evidence/raw/${r.id}.txt`, "utf8"); } catch { return ""; } };
  // 1. The latest rerun of every approved check against the hosted service (scripts/live-all.mjs), one section per check.
  const all = runs.filter(r => r.command.includes("scripts/live-all.mjs")).sort((x, y) => y.ran_at.localeCompare(x.ran_at))[0];
  if (all) for (const part of raw(all).split(/^##### /m).slice(1)) {
    const slug = part.split(" ")[0], body = part.split(/^===== /m)[0], rows = parseRows(body);
    const summary = body.split("\n").find(l => /^\d+ of \d+ right/.test(l)) ?? "";
    if (slugs.includes(slug) && rows.length) out[slug] = { id: all.id, claim: "Asked again of the hosted service, with the inputs of this check's last 20-question test", ran_at: all.ran_at, summary, rows, proof: `${REPO}/evidence/raw/${all.id}.txt` };
  }
  // 2. Any other check: its own latest run of 20 new inputs against the hosted service.
  for (const slug of slugs) {
    if (out[slug]) continue;
    const key = KEYS[slug] ?? slug.replace(/^alibi-/, "");
    const run = runs.filter(r => r.id.startsWith(`quality/${key}-fresh`) && !/localhost|127\.0\.0\.1/.test(r.command) && (/live/.test(r.id) || /BASE=https:\/\//.test(r.command)))
      .sort((x, y) => y.ran_at.localeCompare(x.ran_at))[0];
    if (!run) continue;
    const text = raw(run), rows = parseRows(text), summary = text.split("\n").find(l => /^\d+ of \d+ right/.test(l)) ?? "";
    if (rows.length) out[slug] = { id: run.id, claim: run.claim, ran_at: run.ran_at, summary, rows, proof: `${REPO}/evidence/raw/${run.id}.txt` };
  }
  return out;
}

// The scorecard's recorded state, as one of the network's own state words.
export function fromRecorded(rec: string | null | undefined): string | null {
  if (!rec) return null;
  if (/^approved/.test(rec)) return "approved";
  if (/^rejected/.test(rec)) return "rejected";
  if (/inconclusive/.test(rec)) return "inconclusive";
  return null;
}

export function mountConsole(app: Hono, dir = ".", fetcher: typeof fetch = fetch) {
  const page = readFileSync(`${dir}/public/index.html`, "utf8"), miners = catalog(dir), score = recorded(dir);
  const tests = liveTests(dir, miners.map(m => m.slug));
  let cache: { at: number; data: Record<string, Network> } = { at: 0, data: {} };
  // The network's verdicts change slowly, so they are read at most once every 10 minutes, 22 requests at a time.
  async function states() {
    if (Date.now() - cache.at < 10 * 60e3) return cache;
    const data: Record<string, Network> = {};
    await Promise.all(miners.map(async m => {
      const id = score[m.slug]?.id; if (!id) return;
      try {
        const r = await fetcher(`${VALIDATION}/${id}/validation`, { signal: AbortSignal.timeout(6000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json() as { activation_status?: string; mode?: string; mode_reason?: string; intents?: { state?: string; position?: number; reason?: string; decided_at?: string }[] };
        const it = j.intents?.[0];
        // While the network has its testing switched off (mode "off"), every intent reads not_queued. The verdict recorded
        // in the scorecard, with its proof file in evidence/registrations/, is shown instead, marked as recorded.
        if (j.mode === "off") { const rec = score[m.slug]?.state ?? null; data[m.slug] = { id, reachable: true, paused: true, mode_reason: j.mode_reason ?? null, activation: j.activation_status ?? null, state: fromRecorded(rec), recorded: rec }; return; }
        data[m.slug] = { id, reachable: true, activation: j.activation_status ?? null, state: it?.state ?? null, position: it?.position ?? null, reason: it?.reason ?? null, decided_at: it?.decided_at ?? null };
      } catch { data[m.slug] = { id, reachable: false, recorded: score[m.slug]?.state ?? null }; }
    }));
    cache = { at: Date.now(), data };
    return cache;
  }
  // no-cache: browsers must ask again each visit, so a new version of the page shows at once.
  app.get("/", c => { c.header("Cache-Control", "no-cache"); return c.html(page); });
  app.get("/catalog", async c => {
    const s = await states();
    return c.json({ read_at: new Date(s.at).toISOString(), miners: miners.map(m => ({ ...m, network: s.data[m.slug] ?? null, live_test: tests[m.slug] ?? null })) });
  });
}
