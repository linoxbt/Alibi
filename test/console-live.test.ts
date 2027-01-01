import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fromRecorded, liveTests } from "../src/console.js";

const slugs = (JSON.parse(readFileSync("miners.json", "utf8")) as { slug: string }[]).map(m => m.slug);

describe("recorded verdicts while the network's testing is off", () => {
  it("maps the scorecard's words to the network's own state words", () => {
    expect(fromRecorded("approved")).toBe("approved");
    expect(fromRecorded("approved on the third try (2 of 3 graded), activation pending")).toBe("approved");
    expect(fromRecorded("rejected three times, stopped")).toBe("rejected");
    expect(fromRecorded("active and routable, not graded (inconclusive)")).toBe("inconclusive");
    expect(fromRecorded("registered, not tested yet")).toBeNull();
    expect(fromRecorded(undefined)).toBeNull();
  });
});

describe("live test on record", () => {
  const t = liveTests(".", slugs);
  it("finds a saved live run for every check", () => {
    for (const s of slugs) expect(t[s], s).toBeTruthy();
  });
  it("reads every question of a run, with its answer and result", () => {
    for (const s of slugs) {
      expect(t[s].rows.length, s).toBe(20);
      for (const r of t[s].rows) { expect(r.asked.length, s).toBeGreaterThan(0); expect(r.answer.length, s).toBeGreaterThan(0); }
    }
  });
  it("counts right answers the same way the run's own score line does", () => {
    for (const s of slugs) {
      const m = t[s].summary.match(/^(\d+) of (\d+) right/);
      expect(m, s).toBeTruthy();
      expect(t[s].rows.filter((r: { ok: boolean }) => r.ok).length, s).toBe(Number(m![1]));
    }
  });
  it("links each run to its saved output in the repository", () => {
    for (const s of slugs) expect(t[s].proof).toMatch(/^https:\/\/github\.com\/linoxbt\/Alibi\/blob\/main\/evidence\/raw\/quality\/.+\.txt$/);
  });
});
