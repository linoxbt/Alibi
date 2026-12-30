import { type Check, rng } from "../alibi.js";
/** Controls: files every antivirus engine flags, in the three hash forms. Checked against the registry on 30 December 2026.
 *  EICAR's test file and its zip come from secure.eicar.org (hashed with md5sum, sha1sum and sha256sum). The two WannaCry samples are the ones
 *  published in the 2017 reports; the registry lists all three forms of each with the same date, which shows the forms belong together.
 *  EICAR's double zip (eicarcom2.zip) is left out: the registry does not list it. */
export const CONTROLS: { name: string; md5: string; sha1: string; sha256: string }[] = [
  { name: "EICAR test file", md5: "44d88612fea8a8f36de82e1278abb02f", sha1: "3395856ce81f2b7382dee72602f798b642f14140", sha256: "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f" },
  { name: "EICAR test file in a zip", md5: "6ce6f415d8475545be5ba114f208b0ff", sha1: "d27265074c9eac2e2122ed69294dbc4d7cce9141", sha256: "2546dcffc5ad854d4ddc64fbf056871cd5a00f2471cb7a5bfd4ac23b6e9eedad" },
  { name: "WannaCry sample", md5: "84c82835a5d21bbcf75a61706d8ab549", sha1: "5ff465afaabcbf0150d1a3ab2c2e74f3a4426467", sha256: "ed01ebfbc9eb5bbea545af4d01bf5f1071661840480439c6e5babe8e080e41aa" },
  { name: "WannaCry sample", md5: "db349b97c37d22f5ea1d1841e3c89eb4", sha1: "e889544aff85ffaf8b0d0da705105dee7c97fe26", sha256: "24d004a104d4d54034dbcffc2a4b19a11f39008a575aa614ea04703480b1022c" },
];
export type HashHit = { detection_pct: number; last_seen: string };
const FORM: Record<number, "md5" | "sha1" | "sha256"> = { 32: "md5", 40: "sha1", 64: "sha256" };
export const hashForm = (h: string) => FORM[h.length] ?? null;
/** The file hash in an input written any common way: bare hex in any case, with a type prefix such as "sha256:" or "SHA-256 ",
 *  a 0x prefix, quotes, or one hash inside a longer line such as "a1b2... evil.exe". More than one hash, or none, is null. */
export function hashIn(s: string): string | null {
  const t = s.trim().replace(/^["'`]+|["'`]+$/g, "").replace(/^(md5|sha-?1|sha-?256)\s*[:= ]\s*/i, "").replace(/^0x/i, "").trim();
  if (/^([a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64})$/i.test(t)) return t.toLowerCase();
  const runs = [...s.matchAll(/(?<![a-z0-9])(?:0x)?([a-f0-9]{64}|[a-f0-9]{40}|[a-f0-9]{32})(?![a-z0-9])/gi)].map(m => m[1].toLowerCase());
  return new Set(runs).size === 1 ? runs[0] : null;
}

/** Team Cymru's Malware Hash Registry over DNS: <hash>.hash.cymru.com, a SHA-256 split into two labels of 32.
 *  A TXT answer "<unix time> <percent>" means listed; NXDOMAIN means not listed. Asked through a DNS-over-HTTPS resolver. */
export function hashCheck(resolver = "https://cloudflare-dns.com/dns-query", fetcher: typeof fetch = fetch): Check<string, HashHit> {
  return { source: `Team Cymru Malware Hash Registry, asked through ${new URL(resolver).host}`, asOf: async () => new Date().toISOString(),
    async lookup(h) {
      const name = (h.length === 64 ? `${h.slice(0, 32)}.${h.slice(32)}` : h) + ".hash.cymru.com";
      const r = await fetcher(`${resolver}?name=${name}&type=TXT`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(2500) });
      if (!r.ok) throw new Error(`the resolver answered HTTP ${r.status}`);
      const d = await r.json() as { Status: number; Answer?: { type: number; data: string }[] };
      if (d.Status === 3) return []; if (d.Status !== 0) throw new Error(`the resolver answered DNS status ${d.Status}`);
      const txt = d.Answer?.find(a => a.type === 16)?.data.replace(/"/g, "").trim(); if (!txt) return [];
      const [t, pct] = txt.split(/\s+/).map(Number); if (!Number.isFinite(t) || !Number.isFinite(pct)) throw new Error(`the registry answered "${txt}", which is not a time and a percent`);
      return [{ detection_pct: pct, last_seen: new Date(t * 1000).toISOString() }]; },
    async plant(h, n, seed) { const f = hashForm(h)!, r = rng(seed); return CONTROLS.map(c => c[f]).filter(x => x !== h).sort(() => r() - 0.5).slice(0, n); },
    async dud(h, seed) { const r = rng(seed); return Array.from({ length: h.length }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join(""); } };
}
