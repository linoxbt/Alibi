import { type Check, rng } from "../alibi.js";
export type DnsQ = { name: string; type: string };
/** Names that have carried the record type for years. Re-tested on every question as controls. */
export const KNOWN: Record<string, string[]> = { A: ["example.com", "iana.org", "wikipedia.org"], AAAA: ["example.com", "google.com", "wikipedia.org"], CNAME: ["www.github.com", "www.microsoft.com", "www.apple.com"],
  MX: ["gmail.com", "iana.org", "microsoft.com"], NS: ["iana.org", "example.com", "wikipedia.org"], TXT: ["google.com", "microsoft.com", "github.com"], SOA: ["iana.org", "example.com", "wikipedia.org"],
  CAA: ["google.com", "wikipedia.org", "letsencrypt.org"], SRV: ["_xmpp-server._tcp.jabber.org", "_sip._tls.microsoft.com", "_imaps._tcp.gmail.com"], PTR: ["8.8.8.8.in-addr.arpa", "1.1.1.1.in-addr.arpa", "9.9.9.9.in-addr.arpa"] };
/** RFC 1035 and friends: the number a resolver uses for each record type. */
export const TYPE_CODE: Record<string, number> = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, CAA: 257 };

/** "https://Example.com/path", "mail@example.com." and "example.com" all become "example.com". An IPv4 address asked for PTR becomes its in-addr.arpa name. */
export function hostOf(input: string, type: string): string {
  let s = input.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^[^@/]*@/, "").split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/\.$/, "").toLowerCase();
  if (type === "PTR" && /^\d{1,3}(\.\d{1,3}){3}$/.test(s)) s = s.split(".").reverse().join(".") + ".in-addr.arpa";
  return s;
}

export function dnsCheck(resolver = "https://cloudflare-dns.com/dns-query"): Check<DnsQ, string> {
  return { source: resolver, asOf: async () => new Date().toISOString(),
    async lookup({ name, type }) {
      const ask = () => fetch(`${resolver}?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(3000) });
      // One retry after a short wait when the resolver is busy (429) or fails (5xx). A 403 is not retried: it does not go away.
      let r = await ask(); if (r.status === 429 || r.status >= 500) { await new Promise(f => setTimeout(f, 400)); r = await ask(); }
      if (!r.ok) throw new Error(`resolver answered HTTP ${r.status}`);
      const d = await r.json() as { Status: number; Answer?: { type: number; data: string }[] };
      // 0 = answered, 3 = the name does not exist. Anything else (2 = server failure, 5 = refused) means the resolver could not say.
      if (d.Status !== 0 && d.Status !== 3) throw new Error(`resolver answered DNS status ${d.Status}`);
      // Only records of the asked type count. An A question about an alias also returns the CNAME, which is not an A record.
      return (d.Answer ?? []).filter(a => a.type === TYPE_CODE[type]).map(a => a.data); },
    async plant(q, n, seed) { const r = rng(seed); return [...(KNOWN[q.type] ?? [])].sort(() => r() - 0.5).slice(0, n).map(name => ({ name, type: q.type })); },
    async dud(q, seed) { return { name: `alibi-${Math.floor(rng(seed)() * 1e9)}.invalid`, type: q.type }; } };
}
