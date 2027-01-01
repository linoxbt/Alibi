import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { catalog, mountConsole } from "../src/console.js";

const validation = (state: string) => new Response(JSON.stringify({ activation_status: "active", intents: [{ state, reason: "passed 3 of 4", decided_at: "2026-12-30T10:00:00Z" }] }), { status: 200 });

describe("console", () => {
  it("serves the page at / as HTML", async () => {
    const app = new Hono(); mountConsole(app, ".", (async () => validation("approved")) as typeof fetch);
    const r = await app.request("/");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/text\/html/);
    expect(r.headers.get("cache-control")).toBe("no-cache");
    expect(await r.text()).toContain("<title>Alibi");
  });
  it("lists every miner in miners.json with its route, inputs and network state", async () => {
    const app = new Hono(); mountConsole(app, ".", (async () => validation("approved")) as typeof fetch);
    const j = await (await app.request("/catalog")).json() as { miners: { slug: string; path: string; params: unknown[]; network: { state: string } | null }[] };
    expect(j.miners.map(m => m.slug).sort()).toEqual(catalog().map(m => m.slug).sort());
    expect(j.miners.length).toBe(22);
    for (const m of j.miners) { expect(m.path).toMatch(/^\//); expect(m.params.length).toBeGreaterThan(0); expect(m.network?.state).toBe("approved"); }
  });
  it("never sends plants, duds or traps to the page", async () => {
    const app = new Hono(); mountConsole(app, ".", (async () => validation("queued")) as typeof fetch);
    const text = await (await app.request("/catalog")).text();
    for (const k of ['"plants"', '"dud"', '"trap"']) expect(text).not.toContain(k);
  });
  it("says the network could not be reached instead of guessing a state", async () => {
    const app = new Hono(); mountConsole(app, ".", (async () => { throw new Error("offline"); }) as typeof fetch);
    const j = await (await app.request("/catalog")).json() as { miners: { slug: string; network: { reachable: boolean; state?: string } | null }[] };
    const s = j.miners.find(m => m.slug === "alibi-sanctions")!;
    expect(s.network?.reachable).toBe(false);
    expect(s.network?.state).toBeUndefined();
  });
});
