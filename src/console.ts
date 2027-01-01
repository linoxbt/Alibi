// The console page at / and the list it reads at /catalog. Both only read: neither changes how any check answers,
// and the page calls the same public routes an agent calls.
import { readFileSync } from "node:fs";
import type { Hono } from "hono";

type Param = { name: string; type?: string; required?: boolean; description?: string };
type Miner = { slug: string; name: string; intent: string; path: string; does: string; params: Param[]; sources: string; missions?: string[] };
type Network = { id: number; reachable: boolean; activation?: string | null; state?: string | null; position?: number | null; reason?: string | null; decided_at?: string | null; recorded?: string | null };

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

export function mountConsole(app: Hono, dir = ".", fetcher: typeof fetch = fetch) {
  const page = readFileSync(`${dir}/public/index.html`, "utf8"), miners = catalog(dir), score = recorded(dir);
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
        const j = await r.json() as { activation_status?: string; intents?: { state?: string; position?: number; reason?: string; decided_at?: string }[] };
        const it = j.intents?.[0];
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
    return c.json({ read_at: new Date(s.at).toISOString(), miners: miners.map(m => ({ ...m, network: s.data[m.slug] ?? null })) });
  });
}
