import { type Check, rng } from "../alibi.js";
export type Eco = "npm" | "PyPI";
export type Pkg = { eco: Eco; name: string; version: string };
export type Vuln = { id: string; aliases: string[]; severity: string | null; summary: string };
const UA = () => ({ "user-agent": process.env.CONTACT_UA ?? "Alibi" });
/** "lodash@4.17.15", "npm:lodash@4.17.15", "pkg:npm/lodash@4.17.15", "@scope/pkg@1.0.0", "requests==2.19.0", "pypi:requests 2.19.0", "requests". */
export function parseTarget(raw: string): { eco: Eco | null; name: string; version: string | null } | null {
  let t = raw.trim(), eco: Eco | null = null;
  const purl = t.match(/^pkg:(npm|pypi)\/(.+)$/i); if (purl) { eco = purl[1].toLowerCase() === "npm" ? "npm" : "PyPI"; t = decodeURIComponent(purl[2]); }
  const pre = t.match(/^(npm|pypi|pip)\s*[:/ ]\s*(.+)$/i); if (pre) { eco = pre[1].toLowerCase() === "npm" ? "npm" : "PyPI"; t = pre[2].trim(); }
  let m = t.match(/^([A-Za-z0-9][A-Za-z0-9._-]*)\s*==\s*([0-9][^\s]*)$/); if (m) return { eco: eco ?? "PyPI", name: m[1], version: m[2] };
  m = t.match(/^(@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[A-Za-z0-9][A-Za-z0-9._-]*)(?:\s*@\s*|\s+v?)(v?[0-9][^\s]*)$/); if (m) return { eco: eco ?? (m[1].startsWith("@") ? "npm" : null), name: m[1], version: m[2].replace(/^v/, "") };
  m = t.match(/^(@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[A-Za-z0-9][A-Za-z0-9._-]*)$/); if (m) return { eco: eco ?? (m[1].startsWith("@") ? "npm" : null), name: m[1], version: null };
  return null;
}
/** The registry's own record: does the package exist, which versions, which is latest. A 404 means it does not exist. */
export async function registry(eco: Eco, name: string): Promise<{ versions: Set<string>; latest: string; canonical: string } | null> {
  const url = eco === "npm" ? `https://registry.npmjs.org/${name.startsWith("@") ? "@" + encodeURIComponent(name.slice(1)) : encodeURIComponent(name)}` : `https://pypi.org/pypi/${encodeURIComponent(name)}/json`;
  const r = await fetch(url, { headers: { ...UA(), accept: eco === "npm" ? "application/vnd.npm.install-v1+json" : "application/json" }, signal: AbortSignal.timeout(3500) });
  if (r.status === 404) return null; if (!r.ok) throw new Error(`${eco === "npm" ? "registry.npmjs.org" : "pypi.org"} answered HTTP ${r.status}`);
  const d: any = await r.json();
  return eco === "npm" ? { versions: new Set(Object.keys(d.versions ?? {})), latest: d["dist-tags"]?.latest, canonical: d.name ?? name }
    : { versions: new Set(Object.keys(d.releases ?? {})), latest: d.info?.version, canonical: d.info?.name ?? name };
}
/** OSV lists the same flaw under several ids (GHSA, PYSEC, CVE). Records that share an id or alias are counted once. */
export function dedupe(vs: Vuln[]): Vuln[] {
  const seen = new Map<string, Vuln>(), out: Vuln[] = [];
  for (const v of vs) { const keys = [v.id, ...v.aliases]; if (keys.some(k => seen.has(k))) continue; keys.forEach(k => seen.set(k, v)); out.push(v); }
  return out;
}
const RANK: Record<string, number> = { CRITICAL: 4, HIGH: 3, MODERATE: 2, MEDIUM: 2, LOW: 1 };
export const worst = (vs: Vuln[]) => vs.reduce<string | null>((w, v) => v.severity && (RANK[v.severity] ?? 0) > (RANK[w ?? ""] ?? 0) ? v.severity : w, null);
/** Package versions with known flaws in OSV, re-tested on every question as controls, and well-used ones with none as the harmless control. */
export const VULNERABLE: Record<Eco, string[]> = { npm: ["lodash@4.17.15", "minimist@1.2.0", "axios@0.21.0", "node-fetch@2.6.0", "jquery@3.4.0", "ws@7.4.5"], PyPI: ["requests@2.19.0", "django@2.2", "pyyaml@5.3", "urllib3@1.24.1", "jinja2@2.10", "pillow@8.0.0"] };
export const CLEAN: Record<Eco, string[]> = { npm: ["left-pad@1.3.0", "is-number@7.0.0", "escape-html@1.0.3"], PyPI: ["six@1.16.0", "iniconfig@2.0.0", "attrs@23.2.0"] };
const pkgOf = (eco: Eco, s: string): Pkg => { const i = s.lastIndexOf("@"); return { eco, name: s.slice(0, i), version: s.slice(i + 1) }; };
export class NotPublished extends Error {}
/** The registry's own spelling of a version. On PyPI "2.2.0" and "2.2" are the same release (PEP 440), so trailing ".0" parts are ignored there. */
export function findVersion(eco: Eco, versions: Set<string>, v: string): string | null {
  if (versions.has(v)) return v; if (eco !== "PyPI") return null; const norm = (x: string) => x.replace(/(\.0+)+$/, "");
  for (const x of versions) if (norm(x) === norm(v)) return x; return null; }
export function packagesCheck(): Check<Pkg, Vuln> {
  return { source: "OSV.dev (api.osv.dev), after the package and version are confirmed on registry.npmjs.org or pypi.org", asOf: async () => new Date().toISOString(),
    async lookup(p) {
      // The registry first: OSV answers a misspelled name or an unpublished version exactly like a clean one.
      const reg = await registry(p.eco, p.name); if (!reg) throw new NotPublished(`no package named ${p.name} is published on ${p.eco}`);
      const ver = findVersion(p.eco, reg.versions, p.version); if (!ver) throw new NotPublished(`${p.name} has no version ${p.version} on ${p.eco}; the latest is ${reg.latest}`);
      const r = await fetch("https://api.osv.dev/v1/query", { method: "POST", headers: { ...UA(), "content-type": "application/json" }, body: JSON.stringify({ package: { name: p.name, ecosystem: p.eco }, version: ver }), signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error(`api.osv.dev answered HTTP ${r.status}`); const d: any = await r.json(); if (d.next_page_token) throw new Error("OSV returned more than one page of results; the count would be short");
      return dedupe((d.vulns ?? []).map((v: any) => ({ id: v.id, aliases: v.aliases ?? [], severity: (v.database_specific?.severity ?? null)?.toUpperCase() ?? null, summary: v.summary ?? "" }))); },
    async plant(p, n, seed) { const r = rng(seed); return [...VULNERABLE[p.eco]].sort(() => r() - 0.5).slice(0, n).map(s => pkgOf(p.eco, s)); },
    async dud(p, seed) { const r = rng(seed), c = CLEAN[p.eco]; return pkgOf(p.eco, c[Math.floor(r() * c.length)]); } };
}
