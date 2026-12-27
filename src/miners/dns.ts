import { type Check, rng } from "../alibi.js";
export type DnsQ = { name: string; type: string };
/** Names that have carried the record type for years. Re-tested on every boot. */
export const KNOWN: Record<string, string[]> = { A: ["example.com", "iana.org", "wikipedia.org"], AAAA: ["example.com", "google.com", "wikipedia.org"], CNAME: ["www.github.com", "www.microsoft.com", "www.apple.com"],
  MX: ["gmail.com", "iana.org", "microsoft.com"], NS: ["iana.org", "example.com", "wikipedia.org"], TXT: ["google.com", "microsoft.com", "github.com"], SOA: ["iana.org", "example.com", "wikipedia.org"],
  CAA: ["google.com", "wikipedia.org", "letsencrypt.org"], SRV: ["_xmpp-server._tcp.jabber.org", "_sip._tls.microsoft.com", "_imaps._tcp.gmail.com"], PTR: ["8.8.8.8.in-addr.arpa", "1.1.1.1.in-addr.arpa", "9.9.9.9.in-addr.arpa"] };
export function dnsCheck(resolver = "https://cloudflare-dns.com/dns-query"): Check<DnsQ, string> {
  return { source: resolver, asOf: async () => new Date().toISOString(),
    async lookup({ name, type }) {
      const r = await fetch(`${resolver}?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error(`resolver answered HTTP ${r.status}`);
      const d = await r.json() as { Status: number; Answer?: { type: number; data: string }[] };
      if (d.Status !== 0 && d.Status !== 3) throw new Error(`resolver answered DNS status ${d.Status}`);
      return (d.Answer ?? []).map(a => a.data); },
    async plant(q, n) { return (KNOWN[q.type] ?? []).slice(0, n).map(name => ({ name, type: q.type })); },
    async dud(q, seed) { return { name: `alibi-${Math.floor(rng(seed)() * 1e9)}.invalid`, type: q.type }; } };
}
