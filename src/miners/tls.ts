import tls from "node:tls"; import { type Check, rng } from "../alibi.js";
/** Test sites that certificate authorities must host under section 2.2 of the CA/Browser Forum Baseline Requirements, so that client
 *  software can be tested: these serve an expired certificate. Two operators, so one outage does not stop the check. */
export const BROKEN = ["expired.sca1a.amazontrust.com", "expired.sca2a.amazontrust.com", "expired.sca3a.amazontrust.com", "expired.sca4a.amazontrust.com",
  "expired-rsa-dv.ssl.com", "expired-ecc-dv.ssl.com", "expired-rsa-ev.ssl.com", "expired-ecc-ev.ssl.com"];
/** Hosts with a valid, publicly trusted certificate, including the matching "valid" test sites: the harmless control. */
export const GOOD = ["good.sca1a.amazontrust.com", "good.sca2a.amazontrust.com", "good.sca3a.amazontrust.com", "good.sca4a.amazontrust.com", "example.com", "www.iana.org"];
export type Problem = { problem: string; detail: string };
export type CertInfo = { subject: string | null; issuer: string | null; valid_from: string | null; valid_to: string | null; days_left: number | null; at: number };

/** "https://GitHub.com:443/x" and "github.com." both become "github.com" (port 443) ; "host:8443" keeps its port. */
export function target(s: string): { host: string; port: number } | null {
  const t = s.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/^[^@/]*@/, "").split(/[/?#]/)[0], m = t.match(/^(.*?)(?::(\d{1,5}))?$/)!;
  const host = m[1].replace(/\.$/, ""), port = m[2] ? Number(m[2]) : 443;
  return /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/.test(host) && port > 0 && port < 65536 ? { host, port } : null;
}
const CODES: Record<string, string> = { CERT_HAS_EXPIRED: "expired", CERT_NOT_YET_VALID: "not yet valid", DEPTH_ZERO_SELF_SIGNED_CERT: "self-signed", SELF_SIGNED_CERT_IN_CHAIN: "untrusted root",
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "untrusted or incomplete chain", UNABLE_TO_VERIFY_LEAF_SIGNATURE: "untrusted or incomplete chain", CERT_REVOKED: "revoked", CERT_UNTRUSTED: "untrusted", ERR_TLS_CERT_ALTNAME_INVALID: "wrong host" };

/** One handshake. Problems are what a browser would refuse: an untrusted chain, wrong dates, or a name that does not match the host.
 *  A host that cannot be reached is not a problem with its certificate: that throws, and the answer is cannot_clear. */
export function handshake(host: string, port = 443, timeout = 5000): Promise<{ problems: Problem[]; info: CertInfo }> {
  return new Promise((resolve, reject) => {
    const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout }, () => {
      const c = s.getPeerCertificate(), problems: Problem[] = [];
      if (!c || !Object.keys(c).length) { s.destroy(); return reject(new Error(`${host} sent no certificate`)); }
      if (!s.authorized) { const code = String((s.authorizationError as any)?.code ?? s.authorizationError); problems.push({ problem: CODES[code] ?? "not trusted", detail: code }); }
      const name = tls.checkServerIdentity(host, c as any); if (name) problems.push({ problem: "wrong host", detail: name.message });
      const to = c.valid_to ? Date.parse(c.valid_to) : NaN, from = c.valid_from ? Date.parse(c.valid_from) : NaN;
      if (to < Date.now() && !problems.some(p => p.problem === "expired")) problems.push({ problem: "expired", detail: `valid to ${c.valid_to}` });
      const flat = (o: any) => o ? String(o.CN ?? o.O ?? JSON.stringify(o)) : null;
      const info = { subject: flat(c.subject), issuer: [c.issuer?.O, c.issuer?.CN].filter(Boolean).join(", ") || null, valid_from: isNaN(from) ? null : new Date(from).toISOString(),
        valid_to: isNaN(to) ? null : new Date(to).toISOString(), days_left: isNaN(to) ? null : Math.floor((to - Date.now()) / 86_400_000), at: Date.now() };
      s.end(); resolve({ problems: [...new Map(problems.map(p => [p.problem, p])).values()], info });
    });
    s.on("timeout", () => { s.destroy(); reject(new Error(`${host} did not finish a TLS handshake within ${timeout / 1000} seconds`)); });
    s.on("error", (e: any) => reject(new Error(`${host}: ${e.code ?? e.message}`)));
  });
}

export function tlsCheck(shake = handshake): Check<string, Problem> & { info: Map<string, CertInfo> } {
  const info = new Map<string, CertInfo>();
  return { info, source: "a direct TLS handshake from the miner, checked against Node's bundled Mozilla root certificates", asOf: async () => new Date().toISOString(),
    async lookup(hostPort) { const t = target(hostPort)!; const r = await shake(t.host, t.port); info.set(hostPort, r.info); return r.problems; },
    async plant(q, n, seed) { const r = rng(seed); return [...BROKEN].filter(h => h !== q).sort(() => r() - 0.5).slice(0, n); },
    async dud(q, seed) { const r = rng(seed); return [...GOOD].filter(h => h !== q).sort(() => r() - 0.5)[0]; } };
}
