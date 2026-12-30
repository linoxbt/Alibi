import { type Check, rng } from "../alibi.js";
/** Controls: per year, the first 4 CVEs (by number) in CISA's Known Exploited Vulnerabilities catalog 2026.12.29 that NVD scores with CVSS v3.
 *  Each was checked on NVD on 30 December 2026 by the run in test/run-cve.ts. Before 2016 few CVEs carry a v3 score, so older years use 2016. */
export const POOL: Record<string, string[]> = {"2016": ["CVE-2016-0034", "CVE-2016-0040", "CVE-2016-0099", "CVE-2016-0151"], "2017": ["CVE-2017-0001", "CVE-2017-0005", "CVE-2017-0022", "CVE-2017-0037"], "2018": ["CVE-2018-0125", "CVE-2018-0147", "CVE-2018-0151", "CVE-2018-0154"], "2019": ["CVE-2019-0193", "CVE-2019-0211", "CVE-2019-0344", "CVE-2019-0541"], "2020": ["CVE-2020-0041", "CVE-2020-0069", "CVE-2020-0601", "CVE-2020-0618"], "2021": ["CVE-2021-0920", "CVE-2021-1048", "CVE-2021-1497", "CVE-2021-1498"], "2022": ["CVE-2022-0028", "CVE-2022-0185", "CVE-2022-0342", "CVE-2022-0492"], "2023": ["CVE-2023-0266", "CVE-2023-0386", "CVE-2023-0669", "CVE-2023-1389"], "2024": ["CVE-2024-0012", "CVE-2024-0519", "CVE-2024-0769", "CVE-2024-10441"], "2025": ["CVE-2025-0108", "CVE-2025-0111", "CVE-2025-0282", "CVE-2025-0411"], "2026": ["CVE-2026-0257", "CVE-2026-0300", "CVE-2026-0322", "CVE-2026-0342"]};
export type CveHit = { score: number; version: string; scored_by: string; kind: "Primary" | "Secondary" };
export type CveInfo = { exists: boolean; nvd_status: string | null; at: number };
const NVD = "https://services.nvd.nist.gov/rest/json/cves/2.0";

/** "cve-2021-44228", "CVE 2021 44228" and " CVE-2021-44228 " all become "CVE-2021-44228". */
export function cveId(s: string): string | null { const m = s.match(/cve[-_\s]*(\d{4})[-_\s]*(\d{4,7})/i); return m ? `CVE-${m[1]}-${m[2]}` : null; }

/** NVD allows 5 requests in a rolling 30 seconds without a key, 50 with one (read from NVD_API_KEY, never logged). Calls wait their turn, and give up after `wait` ms. */
export function pacer(perWindow = process.env.NVD_API_KEY ? 50 : 5, windowMs = 30_000) { const sent: number[] = [];
  return async (wait: number) => { const t0 = Date.now();
    for (;;) { const now = Date.now(); while (sent.length && now - sent[0] > windowMs) sent.shift();
      if (sent.length < perWindow) { sent.push(now); return; }
      const next = sent[0] + windowMs - now + 50; if (now + next - t0 > wait) throw new Error(`NVD's rate limit of ${perWindow} requests in 30 seconds is used up`); await new Promise(r => setTimeout(r, next)); } }; }

/** The score NVD's own analysts gave ("Primary"), else the one the CVE's publisher gave ("Secondary"). CVSS v3.1 before v3.0. */
export function pickScore(metrics: any): CveHit | null {
  for (const v of ["cvssMetricV31", "cvssMetricV30"]) { const all = metrics?.[v] ?? []; const s = all.find((x: any) => x.type === "Primary") ?? all[0];
    if (s?.cvssData?.baseScore != null) return { score: Number(s.cvssData.baseScore), version: String(s.cvssData.version), scored_by: String(s.source), kind: s.type }; }
  return null;
}

export function cveCheck(fetcher: typeof fetch = fetch, opts: { wait: number; fresh: number; timeout?: number } = { wait: 2000, fresh: 6 * 3600_000 }): Check<string, CveHit> & { info: Map<string, CveInfo> } {
  const turn = pacer(), cache = new Map<string, { hits: CveHit[]; at: number }>(), info = new Map<string, CveInfo>();
  async function cveOrg(id: string): Promise<CveHit[]> {
    // At most 2 s waiting for a turn, 3.5 s for NVD and 2 s for CVE.org: a reply takes at most 7.5 seconds.
    const r = await fetcher(`https://cveawg.mitre.org/api/cve/${id}`, { signal: AbortSignal.timeout(2000), headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi" } });
    if (r.status === 404) { info.set(id, { exists: false, nvd_status: null, at: Date.now() }); cache.set(id, { hits: [], at: Date.now() - opts.fresh + 15 * 60_000 }); return []; }
    if (!r.ok) throw new Error(`CVE.org answered HTTP ${r.status}`);
    const d: any = await r.json(); if (!d?.cveMetadata) throw new Error("CVE.org answered without a record");
    const sets: { by: string; metrics: any[] }[] = [{ by: d.containers?.cna?.providerMetadata?.shortName ?? "the CVE's publisher", metrics: d.containers?.cna?.metrics ?? [] },
      ...(d.containers?.adp ?? []).map((a: any) => ({ by: a.providerMetadata?.shortName ?? "CVE.org", metrics: a.metrics ?? [] }))];
    let hit: CveHit | null = null;
    for (const v of ["cvssV3_1", "cvssV3_0"]) { for (const set of sets) { const m = set.metrics.find(x => x[v]?.baseScore != null); if (m) { hit = { score: Number(m[v].baseScore), version: String(m[v].version ?? (v === "cvssV3_1" ? "3.1" : "3.0")), scored_by: `${set.by} via CVE.org`, kind: "Secondary" }; break; } } if (hit) break; }
    // A record with no score here is not a "no": NVD often scores what the publisher did not. Only NVD can say "unscored".
    if (!hit) throw new Error(`NVD did not answer, and the CVE.org record of ${id} carries no CVSS v3 score, so whether NVD scored it is not known`);
    // A score read from CVE.org is kept for 15 minutes only, so NVD is asked again soon.
    info.set(id, { exists: true, nvd_status: `CVE.org: ${String(d.cveMetadata.state).toLowerCase()}`, at: Date.now() }); cache.set(id, { hits: [hit], at: Date.now() - opts.fresh + 15 * 60_000 }); return [hit];
  }
  return { info, source: "NVD API 2.0 (This product uses the NVD API but is not endorsed or certified by the NVD.), with CVE.org records (CVE is a trademark of The MITRE Corporation; records used under the CVE Terms of Use) when NVD cannot answer", asOf: async () => new Date().toISOString(),
    async lookup(id) {
      // The same cache for every input: a CVE read in the last 6 hours is not asked again. If NVD fails, the last good copy answers.
      const c = cache.get(id); if (c && Date.now() - c.at < opts.fresh) return c.hits;
      try {
        await turn(opts.wait);
        const r = await fetcher(`${NVD}?cveId=${id}`, { signal: AbortSignal.timeout(opts.timeout ?? 3500), headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi", ...(process.env.NVD_API_KEY ? { apiKey: process.env.NVD_API_KEY } : {}) } });
        if (!r.ok) throw new Error(`NVD answered HTTP ${r.status}`);
        const t = await r.text(); let d: any; try { d = JSON.parse(t); } catch { throw new Error("NVD answered with a web page instead of data"); }
        if (typeof d.totalResults !== "number") throw new Error("NVD answered without a result count");
        const cve = d.vulnerabilities?.[0]?.cve, hit = cve ? pickScore(cve.metrics) : null, hits = hit ? [hit] : [];
        info.set(id, { exists: !!cve, nvd_status: cve?.vulnStatus ?? null, at: Date.now() }); cache.set(id, { hits, at: Date.now() }); return hits;
      } catch (e) {
        if (c) return c.hits;
        // NVD out of calls, slow or failing: read the CVE record itself from CVE.org, the publisher's score first, then CISA's.
        try { return await cveOrg(id); } catch (e2) { throw new Error(`${(e as Error).message}; CVE.org: ${(e2 as Error).message}`); } } },
    async plant(id, n, seed) { const y = Math.min(Math.max(Number(id.slice(4, 8)) || 2016, 2016), 2026), r = rng(seed);
      return [...(POOL[String(y)] ?? POOL["2016"])].filter(x => x !== id).sort(() => r() - 0.5).slice(0, n); },
    async dud(id) { return `CVE-${id.slice(4, 8)}-9999991`; } };
}
