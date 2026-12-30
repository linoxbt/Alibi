import http from "node:http"; import https from "node:https"; import { type Check, rng } from "../alibi.js"; import { isPrivate, safeLookup, urlOf } from "./urlscan.js"; import { isIP } from "node:net";
export type Probe = { http_status: number; response_ms: number; url: string };
/** One GET, no redirects followed, certificate errors ignored (a server with a bad certificate is still up; /tls checks certificates), closed as soon as the status line and headers arrive. Any HTTP answer means the server is reachable. */
export function probe(u: URL, ms = 4000): Promise<Probe> {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    if (isIP(u.hostname) && isPrivate(u.hostname)) return reject(new Error(`${u.hostname} is a private or reserved address`));
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(u, { method: "GET", lookup: safeLookup, timeout: ms, rejectUnauthorized: false, headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi", accept: "*/*" } }, res => {
      resolve({ http_status: res.statusCode ?? 0, response_ms: Date.now() - t0, url: u.href }); res.destroy(); });
    req.on("timeout", () => req.destroy(Object.assign(new Error(`no answer within ${ms / 1000} seconds`), { code: "ETIMEDOUT" }))); req.on("error", reject); req.end(); });
}
/** A target the network cannot reach is "not found"; that answer is trusted only when 3 sites that are up were reached at the same moment.
 *  Errors that mean "this target is down" (no such name, refused, unreachable, reset) return nothing. A slow answer is not called down:
 *  a timeout is cannot_clear, because a slow site and a slow path from this checker look the same. A private address is refused. */
const DOWN = /ENOTFOUND|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|EPROTO|socket hang up/i;
export const UP_SITES = ["https://www.wikipedia.org/", "https://github.com/", "https://www.cloudflare.com/", "https://www.debian.org/", "https://www.python.org/", "https://www.mozilla.org/", "https://www.kernel.org/", "https://www.w3.org/"];
export function uptimeCheck(p = probe): Check<string, Probe> {
  return { source: "a direct HTTP request from the miner's server", asOf: async () => new Date().toISOString(),
    async lookup(target) { const u = urlOf(target); if (!u) throw new Error(`${target} is not a public web address`);
      try { return [await p(u)]; } catch (e) { const m = `${(e as any).code ?? ""} ${(e as Error).message}`; if (/private or reserved/.test(m)) throw e; if (DOWN.test(m)) return []; throw e; } },
    async plant(target, n, seed) { const r = rng(seed); return UP_SITES.filter(x => urlOf(x)!.hostname !== urlOf(target)?.hostname).sort(() => r() - 0.5).slice(0, n); },
    async dud(_t, seed) { const r = rng(seed); return `https://${Array.from({ length: 12 }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(r() * 26)]).join("")}.invalid/`; } };
}
