import { createHash } from "node:crypto";

/** One source, one lookup path. Every query and every control goes through `lookup`. */
export interface Check<Q, H> {
  source: string;
  asOf(): Promise<string | null>;
  lookup(q: Q): Promise<H[]>;
  /** Entries known to be in the source right now, written the way `q` is written. */
  plant(q: Q, n: number, seed: number): Promise<Q[]>;
  /** One harmless input that must not match. */
  dud(q: Q, seed: number): Promise<Q>;
}

export type Status = "found" | "clear" | "cannot_clear";
export interface Verdict<H> {
  status: Status;
  hits: H[];
  why: string;
  alibi: { source: string; as_of: string | null; caught: number; planted: number;
           dud_ignored: boolean; controls: string[]; seed: number; ms: number };
}

export const seedOf = (s: string) => createHash("sha256").update(s).digest().readUInt32BE(0);

/** Small seeded generator, so anyone can replay the same controls from the seed. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A failure is never mistaken for an empty answer: an error with no message (Node's AggregateError when every address of a host
 *  fails has none) is named by its code, its inner errors or its type, so it still counts as "could not check". */
export function whyFailed(e: unknown): string {
  const x = e as any, inner = Array.isArray(x?.errors) ? x.errors.map((i: any) => i?.message || i?.code).filter(Boolean).join("; ") : "";
  return String(x?.message || [x?.code, inner].filter(Boolean).join(": ") || x?.name || e || "an error without a message");
}
export async function withAlibi<Q, H>(c: Check<Q, H>, q: Q, planted = 3): Promise<Verdict<H>> {
  const t0 = Date.now();
  const asOf = await c.asOf().catch(() => null);
  const seed = seedOf(JSON.stringify(q) + "|" + asOf);
  const base = { source: c.source, as_of: asOf, planted, seed };
  try {
    const plants = await c.plant(q, planted, seed);
    const dud = await c.dud(q, seed);
    // Blind run: the lookup gets a shuffled batch and is never told which item is the query.
    const r = rng(seed ^ 0x5f3759df);
    const batch = [{ k: "q", v: q }, ...plants.map(v => ({ k: "plant", v })), { k: "dud", v: dud }]
      .map(x => ({ ...x, o: r() })).sort((a, b) => a.o - b.o);
    const out = await Promise.all(batch.map(async x => {
      try { return { k: x.k, hits: await c.lookup(x.v), err: "" }; }
      catch (e) { return { k: x.k, hits: [] as H[], err: whyFailed(e) }; } }));
    const mine = out.find(x => x.k === "q")!, hits = mine.hits;
    const caught = out.filter(x => x.k === "plant" && x.hits.length > 0).length;
    const d = out.find(x => x.k === "dud")!, dudOk = !d.err && d.hits.length === 0;
    const alibi = { ...base, caught, dud_ignored: dudOk, controls: plants.map(p => String(typeof p === "string" ? p : JSON.stringify(p))), ms: Date.now() - t0 };
    if (mine.err) return { status: "cannot_clear", hits: [], alibi, why: `The source could not answer: ${mine.err}.` };
    if (!dudOk) return { status: "cannot_clear", hits: [], alibi, why: "The check matched a harmless control or could not run it, so its yes means nothing right now." };
    if (hits.length) return { status: "found", hits, alibi, why: "Found." };
    if (plants.length < planted || caught < planted)
      return { status: "cannot_clear", hits: [], alibi, why: `The check missed ${planted - caught} of ${planted} entries that are known to exist, so its no means nothing right now.` };
    return { status: "clear", hits: [], alibi, why: `Not found. The same check caught ${caught} of ${planted} known entries tested the same way.` };
  } catch (e) {
    return { status: "cannot_clear", hits: [], why: `The source could not be read: ${(e as Error).message}`,
      alibi: { ...base, caught: 0, dud_ignored: false, controls: [], ms: Date.now() - t0 } };
  }
}
