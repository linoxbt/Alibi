import { type Check, rng } from "../alibi.js"; import { TYPE_CODE } from "./dns.js";
// What the asked lookup means: SPF and DMARC are TXT records at the domain and at _dmarc.<domain>, read for their own prefix.
export const MAIL_TYPES = ["MX", "TXT", "SPF", "DMARC", "MTA-STS", "A", "AAAA", "NS", "CAA"] as const;
export type MailQ = { domain: string; type: (typeof MAIL_TYPES)[number] };
export const askOf = (q: MailQ) => q.type === "SPF" ? { name: q.domain, type: "TXT", keep: (s: string) => /^"?v=spf1/i.test(s) }
  : q.type === "DMARC" ? { name: `_dmarc.${q.domain}`, type: "TXT", keep: (s: string) => /^"?v=DMARC1/i.test(s) }
  : q.type === "MTA-STS" ? { name: `_mta-sts.${q.domain}`, type: "TXT", keep: (s: string) => /^"?v=STSv1/i.test(s) }
  : { name: q.domain, type: q.type, keep: () => true };
/** Domains that have published each record for years. Re-tested on every question as controls. */
export const MAIL_KNOWN: Record<MailQ["type"], string[]> = { MX: ["gmail.com", "outlook.com", "yahoo.com", "protonmail.com"], TXT: ["google.com", "microsoft.com", "github.com", "apple.com"],
  SPF: ["google.com", "microsoft.com", "github.com", "paypal.com"], DMARC: ["google.com", "paypal.com", "github.com", "microsoft.com"], "MTA-STS": ["gmail.com", "google.com", "yahoo.com", "outlook.com"],
  A: ["example.com", "iana.org", "wikipedia.org"], AAAA: ["google.com", "wikipedia.org", "facebook.com"], NS: ["iana.org", "example.com", "wikipedia.org"], CAA: ["google.com", "wikipedia.org", "letsencrypt.org"] };
export type MailHit = { record: string };
export type Raw = { status: number; answers: string[] };
/** DNS response codes by number, as RFC 1035 names them. */
export const RCODE: Record<number, string> = { 0: "NOERROR", 1: "FORMERR", 2: "SERVFAIL", 3: "NXDOMAIN", 4: "NOTIMP", 5: "REFUSED" };
/** One DNS-over-HTTPS question. Any DNS status is an answer, since the status is what was asked; no reply, or an HTTP error, is an error. */
export async function doh(resolver: string, name: string, type: string): Promise<Raw> {
  const ask = () => fetch(`${resolver}?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(3000) });
  let r = await ask(); if (r.status === 429 || r.status >= 500) { await new Promise(f => setTimeout(f, 400)); r = await ask(); }
  if (!r.ok) throw new Error(`resolver answered HTTP ${r.status}`);
  const d = await r.json() as { Status: number; Answer?: { type: number; data: string }[] };
  if (!Number.isInteger(d.Status)) throw new Error("resolver gave no DNS status");
  return { status: d.Status, answers: (d.Answer ?? []).filter(a => a.type === TYPE_CODE[type]).map(a => a.data) };
}
export function mailCheck(resolver = "https://cloudflare-dns.com/dns-query", last = new Map<string, Raw>()): Check<MailQ, MailHit> & { last: Map<string, Raw> } {
  return { last, source: resolver, asOf: async () => new Date().toISOString(),
    async lookup(q) { const a = askOf(q), raw = await doh(resolver, a.name, a.type); last.set(`${q.type} ${q.domain}`, raw); return raw.answers.filter(a.keep).map(record => ({ record })); },
    async plant(q, n, seed) { const r = rng(seed); return [...MAIL_KNOWN[q.type]].filter(d => d !== q.domain).sort(() => r() - 0.5).slice(0, n).map(domain => ({ domain, type: q.type })); },
    async dud(q, seed) { return { domain: `alibi-${Math.floor(rng(seed)() * 1e9)}.invalid`, type: q.type }; } };
}
/** "p=reject; rua=..." becomes "reject". */
export const dmarcPolicy = (rec: string | null) => rec?.match(/\bp\s*=\s*(none|quarantine|reject)\b/i)?.[1].toLowerCase() ?? null;
