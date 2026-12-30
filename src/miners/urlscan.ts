import http from "node:http"; import https from "node:https"; import dns from "node:dns"; import { BlockList, isIP } from "node:net";
import { type Check, rng } from "../alibi.js"; import { cloudflareBlocks, lists } from "./threat.js";
/** The standard antivirus test string (EICAR). It is harmless; every scanner is built to flag it. */
export const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
// RFC 6890 special-purpose ranges, with the three documentation-only ranges (RFC 5737).
const PRIVATE = new BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) PRIVATE.addSubnet(a, n, "ipv4");
for (const [a, n] of [["::", 127], ["fc00::", 7], ["fe80::", 10]] as const) PRIVATE.addSubnet(a, n, "ipv6");
// IPv4 addresses written in IPv6 form (::ffff:...) are refused outright, so 127.0.0.1 cannot be reached that way.
export const isPrivate = (ip: string) => isIP(ip) === 6 ? /^::ffff:/i.test(ip) || PRIVATE.check(ip, "ipv6") : PRIVATE.check(ip, "ipv4");
/** "Example.com/x" becomes "https://example.com/x". Only http and https on a public host name are accepted. */
export function urlOf(s: string): URL | null {
  const t = s.trim(); let u: URL; try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`); } catch { return null; }
  if (!["http:", "https:"].includes(u.protocol)) return null;
  const h = u.hostname.replace(/^\[|\]$/g, ""); if (isIP(h)) return isPrivate(h) ? null : u;
  return /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}\.?$/i.test(h) ? u : null;
}
// Every address is checked when the connection is made, so a name that later points inside a network is refused too.
export const safeLookup: any = (host: string, opts: any, cb: any) => dns.lookup(host, { ...opts, all: true }, (err, addrs: any) => {
  if (err) return cb(err); const list = (Array.isArray(addrs) ? addrs : [{ address: addrs, family: 4 }]).filter((a: any) => !isPrivate(a.address));
  if (!list.length) return cb(Object.assign(new Error(`${host} points to a private or reserved address`), { code: "EPRIVATE" }));
  return opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family); });
export type Fetched = { status: number; finalUrl: string; hops: string[]; body: Buffer; type: string | null };
/** GET with at most 5 redirects, 2 MB of body and 5 seconds in all. No cookies, no other methods. */
export function fetchCapped(start: URL, budgetMs = 5000): Promise<Fetched> {
  const t0 = Date.now(), hops: string[] = [];
  const one = (u: URL, left: number): Promise<Fetched> => new Promise((resolve, reject) => {
    if (isIP(u.hostname) && isPrivate(u.hostname)) return reject(new Error(`${u.hostname} is a private or reserved address`));
    const lib = u.protocol === "https:" ? https : http, rest = budgetMs - (Date.now() - t0); if (rest <= 0) return reject(new Error("the page took longer than 5 seconds"));
    const req = lib.request(u, { method: "GET", lookup: safeLookup, timeout: rest, headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi", accept: "*/*" } }, res => {
      const loc = res.headers.location;
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && loc) { res.resume(); if (!left) return reject(new Error("more than 5 redirects"));
        let next: URL; try { next = new URL(loc, u); } catch { return reject(new Error("a redirect to an address that makes no sense")); }
        if (!["http:", "https:"].includes(next.protocol)) return reject(new Error(`a redirect to ${next.protocol}`)); hops.push(next.href); return one(next, left - 1).then(resolve, reject); }
      const chunks: Buffer[] = []; let size = 0;
      res.on("data", (c: Buffer) => { size += c.length; if (size > 2_000_000) { chunks.push(c.subarray(0, c.length - (size - 2_000_000))); res.destroy(); } else chunks.push(c); });
      const done = () => resolve({ status: res.statusCode ?? 0, finalUrl: u.href, hops, body: Buffer.concat(chunks), type: res.headers["content-type"] ?? null });
      res.on("end", done); res.on("close", done); res.on("error", reject); });
    req.on("timeout", () => req.destroy(new Error("the page took longer than 5 seconds"))); req.on("error", reject); req.end(); });
  return one(start, 5);
}
export type Finding = { source: string; detail: string };
export function urlCheck(fetcher: typeof fetch = fetch, get = fetchCapped): Check<string, Finding> {
  return { source: "Phishing.Database active domains, Cloudflare security DNS (1.1.1.2), and a capped fetch of the page scanned for the EICAR test string",
    asOf: async () => lists.fetched.phish ?? null,
    async lookup(raw) {
      if (!lists.phish.size) throw new Error("Phishing.Database is not loaded");
      const u = new URL(raw), out: Finding[] = [], onList = (h: string) => lists.phish.has(h) || lists.phish.has(h.replace(/^www\./, "")) || lists.phish.has(`www.${h}`);
      if (onList(u.hostname)) out.push({ source: "Phishing.Database", detail: `${u.hostname} is an active phishing domain` });
      if (!isIP(u.hostname) && await cloudflareBlocks(u.hostname, fetcher)) out.push({ source: "Cloudflare security DNS", detail: `${u.hostname} is blocked as malware or phishing` });
      if (out.length) return out;
      // Not on a list: fetch the page. If it cannot be fetched, its content was not checked, so nothing is cleared.
      const f = await get(u);
      for (const h of f.hops) { const hh = new URL(h).hostname; if (onList(hh)) out.push({ source: "Phishing.Database", detail: `redirects to ${hh}, an active phishing domain` }); }
      if (f.body.includes(EICAR)) out.push({ source: "content scan", detail: "the page serves the EICAR antivirus test file" });
      return out; },
    async plant(raw, n, seed) { const r = rng(seed), one = <T>(xs: T[]) => xs.filter(x => String(x) !== raw)[Math.floor(r() * (xs.length - 1))];
      const phish = [...lists.phish].filter(d => !d.startsWith("www.")).slice(0, 20000);
      // One for each path of the lookup: a listed domain, a name Cloudflare blocks, and a file the content scan must catch.
      return [`https://${one(phish)}/`, one(["https://malware.testcategory.com/", "https://phishing.testcategory.com/"]),
        one(["https://secure.eicar.org/eicar.com", "https://secure.eicar.org/eicar.com.txt", "https://malware.wicar.org/data/eicar.com"])].slice(0, n); },
    async dud(raw, seed) { const r = rng(seed), xs = ["https://example.com/", "https://www.iana.org/", "https://example.org/"].filter(x => x !== raw); return xs[Math.floor(r() * xs.length)]; } };
}
