/** Freshness of the downloaded lists. data/lists.json is written by scripts/fetch-lists.mjs. */
export type Meta = Record<string, { fetched_at: string; last_modified: string | null; bytes?: number }>;

/** Lists refresh every 24 hours. A copy counts as down 48 hours after a refresh was due, so 72 hours after the last good download. */
export const MAX_AGE_HOURS = 72;

/** The files that are missing or out of date, each with a plain reason. An empty list means every file is loaded and in date. */
export function staleLists(meta: Meta, files: readonly string[], now = Date.now(), maxAgeHours = MAX_AGE_HOURS): string[] {
  return files.flatMap(f => {
    const m = meta[f]; if (!m) return [`${f} was never downloaded`];
    const age = (now - Date.parse(m.fetched_at)) / 36e5;
    return Number.isNaN(age) ? [`${f} has no download date`] : age > maxAgeHours ? [`${f} was last downloaded ${Math.floor(age)} hours ago`] : [];
  });
}

/** The source date of an answer: the oldest list, so a reply never looks newer than its stalest list. */
export function oldest(meta: Meta, files: readonly string[]): string | null {
  const d = files.map(f => meta[f]?.last_modified ?? meta[f]?.fetched_at ?? null);
  return d.some(x => x === null || Number.isNaN(Date.parse(x))) ? null : (d as string[]).reduce((a, b) => Date.parse(a) <= Date.parse(b) ? a : b);
}
