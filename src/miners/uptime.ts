import http from "node:http"; import https from "node:https"; import { type Check, rng, whyFailed } from "../alibi.js"; import { isPrivate, safeLookup, urlOf } from "./urlscan.js"; import { isIP } from "node:net";
export type Probe = { http_status: number; response_ms: number; url: string };
/** One GET, no redirects followed, certificate errors ignored (a server with a bad certificate is still up; /tls checks certificates), closed as soon as the status line and headers arrive. Any HTTP answer means the server is reachable. */
export function probe(u: URL, ms = 4000): Promise<Probe> {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    if (isIP(u.hostname) && isPrivate(u.hostname)) return reject(new Error(`${u.hostname} is a private or reserved address`));
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(u, { method: "GET", lookup: safeLookup, timeout: ms, ...({ autoSelectFamilyAttemptTimeout: 1000 } as object), rejectUnauthorized: false, headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi", accept: "*/*" } }, res => {
      resolve({ http_status: res.statusCode ?? 0, response_ms: Date.now() - t0, url: u.href }); res.destroy(); });
    // Whether the server took the connection: a server that answers the TCP handshake is reachable, whatever happens after.
    let connected = false; req.on("socket", s => s.once("connect", () => { connected = true; }));
    req.on("timeout", () => req.destroy(Object.assign(new Error(`no answer within ${ms / 1000} seconds`), { code: "ETIMEDOUT" })));
    req.on("error", e => reject(Object.assign(e, { connected }))); req.end(); });
}
/** A target the network cannot reach is "not found"; that answer is trusted only when 3 sites that are up were reached at the same moment.
 *  Only errors before the server took the connection (no such name, refused, unreachable, reset during the handshake) mean down, and they
 *  must happen twice, half a second apart. A server that took the connection and then closed it or sent nothing is reachable but silent:
 *  that is cannot_clear, as is a timeout, because a slow site and a slow path from this checker look the same. A private address is refused. */
const DOWN = /ENOTFOUND|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|EPROTO|socket hang up/i;
export const UP_SITES = ["https://www.wikipedia.org/", "https://github.com/", "https://www.cloudflare.com/", "https://www.debian.org/", "https://www.python.org/", "https://www.mozilla.org/", "https://www.kernel.org/", "https://www.w3.org/"];
const WHY: [RegExp, string][] = [[/ENOTFOUND/, "the name does not exist"], [/ECONNREFUSED/, "the connection was refused"], [/EHOSTUNREACH|ENETUNREACH/, "there is no route to the server"],
  [/ECONNRESET|socket hang up/, "the connection was cut before it opened"], [/EPROTO/, "the secure connection failed"]];
/** Why each target was last called down, in plain words with the error code, for the reply. The same for every input, controls included. */
export const downWhy = new Map<string, string>();
export function uptimeCheck(p = probe): Check<string, Probe> {
  return { source: "a direct HTTP request from the miner's server", asOf: async () => new Date().toISOString(),
    async lookup(target) { const u = urlOf(target); if (!u) throw new Error(`${target} is not a public web address`);
      const once = async (): Promise<Probe | "down"> => { try { return await p(u); } catch (e) { const m = `${(e as any).code ?? ""} ${whyFailed(e)}`;
        if (/private or reserved/.test(m)) throw e;
        if ((e as any).connected) throw new Error(`${u.hostname} took the connection but sent no HTTP answer (${(e as any).code ?? whyFailed(e)})`);
        // Node tries each address of a host and reports every failure together. Only a host whose every address failed with a down error is down;
        // an IPv6 address this server has no route to says nothing about the host, and one timeout means slow, not down.
        const each = (Array.isArray((e as any).errors) && (e as any).errors.length ? (e as any).errors : [e]).filter((i: any) => !(i?.code === "ENETUNREACH" && String(i?.address ?? "").includes(":")));
        if (each.length && each.every((i: any) => DOWN.test(`${i?.code ?? ""} ${i?.message ?? ""}`))) { const c = `${each[0]?.code ?? ""} ${each[0]?.message ?? ""}`; downWhy.set(u.href, `${WHY.find(([re]) => re.test(c))?.[1] ?? "it could not be reached"} (${each[0]?.code ?? whyFailed(e)})`); return "down"; } throw e; } };
      const a = await once(); if (a !== "down") return [a];
      await new Promise(r => setTimeout(r, 500)); const b = await once(); return b === "down" ? [] : [b]; },
    async plant(target, n, seed) { const r = rng(seed); return UP_SITES.filter(x => urlOf(x)!.hostname !== urlOf(target)?.hostname).sort(() => r() - 0.5).slice(0, n); },
    async dud(_t, seed) { const r = rng(seed); return `https://${Array.from({ length: 12 }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(r() * 26)]).join("")}.invalid/`; } };
}
