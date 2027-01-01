import { mountConsole } from "./console.js";
import { combine, loadMixers, ORDINARY, readText, RULES, type RuleHit, textCheck } from "./miners/txrisk.js"; import { readFileSync } from "node:fs"; import { isIP } from "node:net"; import { execFile } from "node:child_process"; import { oldest, staleLists, type Meta } from "./lists.js"; import { type Context, Hono } from "hono"; import { serve } from "@hono/node-server"; import { z } from "zod";
import { withAlibi, type Verdict } from "./alibi.js"; import { countryOf, nameMatches, parseVat, vatCheck } from "./miners/vat.js"; import { loadAll, LISTS, sanctionsCheck } from "./miners/sanctions.js"; import { dnsCheck, hostOf, KNOWN } from "./miners/dns.js"; import { btcCheck, TX_CHAINS, txChainOf, txCheck, txHashFor, type TxHit } from "./miners/tx.js"; import { cveCheck, cveId, POOL } from "./miners/cve.js"; import { assetOf, balanceCheck, chainOf, connect, resolveAddress } from "./miners/balance.js"; import { CHAINS } from "./miners/balance-chains.js"; import { keyWords, MADE_UP as PAPER_MADE_UP, papersCheck, POOL as PAPER_POOL, searchText } from "./miners/papers.js"; import { target, tlsCheck } from "./miners/tls.js"; import { indicatorCheck, kindOf, lists as THREAT, refresh as refreshThreat } from "./miners/threat.js"; import { isPrivate, urlCheck, urlOf } from "./miners/urlscan.js"; import { hashCheck, hashForm, hashIn } from "./miners/hash.js"; import { downWhy, uptimeCheck } from "./miners/uptime.js"; import { type Eco, findVersion, packagesCheck, parseTarget, registry, worst } from "./miners/packages.js"; import { askOf, dmarcPolicy, doh, MAIL_TYPES, mailCheck, type MailHit, type MailQ, RCODE } from "./miners/mail.js"; import { filingsCheck, periodOrDefault } from "./miners/filings.js"; import { registerOf, registryCheck, whereOf } from "./miners/registry.js"; import { blocklistCheck, ipUrlCheck, blp, cert, FRESH_DAYS, isStale, refreshBlp, refreshCert } from "./miners/blocklists.js"; import { KNOWN_HARMLESS } from "./known-harmless.js"; import { inDrop, ipCheck, refreshDrop } from "./miners/ip.js"; import { attacks, describeAttacks, ipFrom, owners, ownerOf, refreshAttacks, refreshOwners } from "./miners/ipinfo.js"; import { btcTransferCheck, factsOf, findChain, type Claim, type Moved, movedBy, transferCheck } from "./miners/transfer.js"; import { alertCheck, alertScore, type FQ, forecastCheck, forecastScore, geocode, levelOf as stormLevel, metSteps, nwsGrid, type Step } from "./miners/storm.js"; import { chainHint, levelOf, loadListed, type Listed, partsOf, type Resolved, resolveBtc, resolveEvm, txriskCheck } from "./miners/txrisk.js";
const app = new Hono(), FILES = [...LISTS.map(([f]) => f), "alt.csv"], LIST_NAMES = LISTS.map(([, n]) => n);
// Lists are held in memory. They load at start and refresh once a day; a failed download or parse keeps the last good copy.
let META: Meta = {}, list: ReturnType<typeof sanctionsCheck>, LISTED: Listed[] = [];
function load() { const m = JSON.parse(readFileSync("data/lists.json", "utf8")) as Meta; list = sanctionsCheck(loadAll("data"), oldest(m, FILES) ?? "unknown"); LISTED = loadListed("data"); META = m; }
load();
const refresh = () => execFile(process.execPath, ["scripts/fetch-lists.mjs"], { timeout: 15 * 60e3 }, err => {
  try { load(); console.log(`lists reloaded${err ? ", some downloads failed and kept their last good copy" : ""}`); } catch (e) { console.log("reload failed, kept the lists in memory:", (e as Error).message); } });
setInterval(refresh, 24 * 36e5).unref();
// A list past its refresh window counts as down, so the miner answers cannot_clear instead of clearing from old data.
const sanctions: ReturnType<typeof sanctionsCheck> = { source: "", asOf: () => list.asOf(), plant: (q, n, s) => list.plant(q, n, s), dud: (q, s) => list.dud(q, s),
  lookup: q => { const bad = staleLists(META, FILES); if (bad.length) throw new Error(`a list is out of date (${bad.join("; ")})`); return list.lookup(q); } };
Object.defineProperty(sanctions, "source", { get: () => list.source });
app.get("/health", c => { const bad = staleLists(META, FILES); return c.json({ ok: !bad.length, lists: Object.fromEntries(FILES.map(f => [f, META[f]?.fetched_at ?? null])), problems: bad }, bad.length ? 503 : 200); });
app.get("/sanctions", async c => {
  const name = z.string().trim().min(1).max(300).parse(c.req.query("name")); const v = await withAlibi(sanctions, name); const top = v.hits[0], exact = !!top && (top.how === "same" || (top.how === "within" && top.span >= 2) || (top.how === "one_word_more" && top.middle && top.person));
  return c.json({ name, matched: v.status === "cannot_clear" ? null : exact, matches: exact ? v.hits.map(h => h.listed_name) : [], possible_matches: exact ? [] : v.hits.map(h => h.listed_name), lists: LIST_NAMES, match_score: top?.score ?? 0,
    status: v.status, summary: v.status === "found" ? (exact ? `${name} ${top.how === "within" ? "contains" : "matches"} ${top.listed_name} on ${top.list}${top.how === "one_word_more" ? ", which has one more middle name" : ""}. A name match is not proof it is the same person or company.` : `No exact match. ${v.hits.length} similar name(s) need a person to look.`) : v.why, alibi: v.alibi });
});
app.get("/dns", async c => {
  const type = z.string().trim().toUpperCase().refine(t => t in KNOWN, { message: `record_type must be one of ${Object.keys(KNOWN).join(", ")}` }).parse(c.req.query("record_type") ?? c.req.query("type") ?? "A");
  const raw = z.string().trim().min(1, "name is missing").max(300).parse(c.req.query("name")), name = hostOf(raw, type);
  if (!/^[a-z0-9_]([a-z0-9_-]{0,62})(\.[a-z0-9_]([a-z0-9_-]{0,62}))*$/.test(name) || name.length > 253) throw new Error(`${raw} is not a domain name`);
  const dq = { name, type }; let v = await withAlibi(dnsCheck(), dq); if (v.status === "cannot_clear") v = await withAlibi(dnsCheck("https://dns.google/resolve"), dq);
  const n = v.hits.length, summary = v.status === "found" ? `${name} has ${n} ${type} record${n === 1 ? "" : "s"}: ${v.hits.slice(0, 3).join(", ")}${n > 3 ? ", ..." : ""}.`
    : v.status === "clear" ? `${name} has no ${type} record. ${v.why.replace(/^Not found\. /, "")}` : v.why;
  return c.json({ name, record_type: type, has_record: v.status === "cannot_clear" ? null : v.status === "found", records: v.hits, status: v.status, summary, alibi: v.alibi });
});
const cve = cveCheck();
// Fill the cache with the controls slowly after boot, one NVD call every 15 seconds, so at most 2 of the 5 calls NVD allows in 30 seconds go to it, through the same lookup as every question. Again every 5 hours.
const warm = async () => { for (const id of Object.entries(POOL).flatMap(([y, ids]) => [...ids, `CVE-${y}-9999991`])) { for (let i = 0; i < 3 && !(await cve.lookup(id).then(() => true, () => false)); i++) await new Promise(r => setTimeout(r, 15000)); await new Promise(r => setTimeout(r, 15000)); } };
if (process.env.NODE_ENV !== "test") { setTimeout(warm, 5000); setInterval(warm, 5 * 3600_000); }
app.get("/cve", async c => {
  const raw = z.string().trim().min(1, "cve_id is missing").max(100).parse(c.req.query("cve_id") ?? c.req.query("cve") ?? c.req.query("id")), id = cveId(raw);
  if (!id) throw new Error(`${raw} is not a CVE identifier such as CVE-2021-44228`);
  const v = await withAlibi(cve, id), h = v.hits[0], i = cve.info.get(id), who = h?.scored_by === "nvd@nist.gov" ? "NVD" : h?.scored_by.endsWith("via CVE.org") ? h.scored_by.replace(" via CVE.org", ", read from CVE.org because NVD could not answer") : "the CVE's publisher, as listed by NVD";
  const summary = v.status === "found" ? `${id} has a CVSS ${h.version} base score of ${h.score.toFixed(1)} out of 10, scored by ${who}.`
    : v.status === "cannot_clear" ? v.why : !i?.exists ? `No published record of ${id} was found. It may not be published yet, or the number may be wrong.`
    : i.nvd_status === "Rejected" ? `${id} was rejected and has no score.` : `${id} exists but has no CVSS v3 score yet (status: ${i.nvd_status}).`;
  return c.json({ cve_id: id, cvss_score: v.status === "found" ? h.score : null, cvss_version: h?.version ?? null, scored_by: h?.scored_by ?? null, nvd_status: i?.nvd_status ?? null,
    status: v.status, summary, alibi: v.alibi });
});
// Triage reads the same NVD cache as /cve, so the two routes share one NVD rate limit. The exploited list is the one /indicator holds.
async function epss(id: string): Promise<{ epss: number; percentile: number; date: string } | null> {
  try { const r = await fetch(`https://api.first.org/data/v1/epss?cve=${id}`, { signal: AbortSignal.timeout(1500) }); if (!r.ok) return null;
    const d = (await r.json() as { data?: { epss: string; percentile: string; date: string }[] }).data?.[0]; return d ? { epss: Number(d.epss), percentile: Number(d.percentile), date: d.date } : null; } catch { return null; } }
app.get("/triage", async c => {
  const raw = z.string().trim().min(1, "cve_id is missing").max(100).parse(c.req.query("cve_id") ?? c.req.query("cve")), id = cveId(raw);
  if (!id) throw new Error(`${raw} is not a CVE identifier such as CVE-2021-44228`);
  const [v, e] = await Promise.all([withAlibi(cve, id), epss(id)]), h = v.hits[0], i = cve.info.get(id);
  // "Not on the exploited list" is said only when the list is loaded and holds the 3 controls, which are all on it, and not the made-up dud.
  const kevOk = THREAT.kev.size > 0 && v.alibi.controls.length === 3 && v.alibi.controls.every(x => THREAT.kev.has(x)) && !THREAT.kev.has(`CVE-${id.slice(4, 8)}-9999991`);
  const kev = THREAT.kev.has(id) ? true : kevOk ? false : null;
  const urgency = v.status !== "found" ? null : kev ? "act now" : h.score >= 9 || (e?.epss ?? 0) >= 0.1 ? "high" : h.score >= 7 ? "medium" : "low";
  const parts = [kev ? "is on CISA's list of vulnerabilities exploited in the wild" : kev === false ? "is not on CISA's exploited list, which does not make it safe" : "could not be checked against CISA's exploited list",
    e ? `EPSS gives a ${(e.epss * 100).toFixed(1)}% chance of exploitation in the next 30 days (${e.date})` : "has no EPSS score available right now"];
  const summary = v.status === "found" ? `${id} scores ${h.score.toFixed(1)} of 10 (CVSS ${h.version}), ${parts.join(", and ")}. Urgency: ${urgency}.`
    : v.status === "cannot_clear" ? v.why : !i?.exists ? `No published record of ${id} was found, so it cannot be triaged.` : `${id} has no CVSS v3 score yet (status: ${i.nvd_status}), so it cannot be scored; it ${parts[0]}.`;
  return c.json({ cve_id: id, cvss_base_score: v.status === "found" ? h.score : null, cvss_version: h?.version ?? null, scored_by: h?.scored_by ?? null, known_exploited: kev,
    epss: e?.epss ?? null, epss_percentile: e?.percentile ?? null, epss_date: e?.date ?? null, urgency, status: v.status, summary, alibi: v.alibi });
});
app.get("/registry", async c => {
  const company = z.string().trim().min(1, "company is missing").max(300).parse(c.req.query("company") ?? c.req.query("name")), jin = z.string().trim().min(1, "jurisdiction is missing").max(100).parse(c.req.query("jurisdiction") ?? c.req.query("country")), w = whereOf(jin);
  if (!w) throw new Error(`${jin} is not a country or US state this miner knows, such as Norway, Germany or Delaware`);
  const v = await withAlibi(registryCheck(w), company), h = v.hits[0], norway = registerOf(w) === "brreg";
  const summary = v.status === "found" ? `${h.legal_name} (${h.registration_id}) is ${h.active ? "active" : "not active"} in ${h.register}: ${h.detail}.${v.hits.length > 1 ? ` ${v.hits.length - 1} other record(s) share the name.` : ""}`
    : v.status === "clear" ? (norway ? `No entity named "${company}" is in Norway's register of all entities, so it is not registered in Norway. ${v.why.replace(/^Not found\. /, "")}`
      : `No company named "${company}" in ${w.label} holds an LEI. GLEIF lists only companies with an LEI, so it may still be registered; its status is not known. ${v.why.replace(/^Not found\. /, "")}`) : v.why;
  return c.json({ legal_name: h?.legal_name ?? null, registration_id: h?.registration_id ?? null, active: v.status === "found" ? h.active : v.status === "clear" && norway ? false : null,
    jurisdiction: h?.jurisdiction ?? w.region ?? w.country, registered_address: h?.registered_address ?? null, incorporated: h?.incorporated ?? null, register: h?.register ?? (norway ? "Brønnøysund Register Centre" : "GLEIF"),
    other_matches: v.hits.slice(1, 5).map(x => ({ legal_name: x.legal_name, registration_id: x.registration_id, active: x.active, jurisdiction: x.jurisdiction })), query: { company, jurisdiction: jin },
    status: v.status, summary, alibi: v.alibi });
});
// VAT numbers: Finland and Norway only. VIES is not read, because its terms forbid passing its answers on.
app.get("/vat", async c => {
  const vendor = z.string().trim().min(1, "vendor is missing").max(300).parse(c.req.query("vendor") ?? c.req.query("company")), vat = z.string().trim().min(1, "vat_number is missing").max(60).parse(c.req.query("vat_number") ?? c.req.query("vat"));
  if (!/\d/.test(vat)) throw new Error(`${vat} is not a VAT or tax number: it has no digits`);
  const p = parseVat(vat), base = { vendor, vat_number: vat, valid: null as boolean | null, registered_name: null as string | null, registered_address: null as string | null };
  if (!p) { const cc = countryOf(vat);
    return c.json({ ...base, country: cc, status: "cannot_clear", summary: cc ? `${cc} VAT numbers are not covered, so ${vat} was not checked. This miner reads only the Finnish and Norwegian VAT registers, because the EU's VIES service forbids passing its answers on. Check it on VIES yourself before paying ${vendor}.`
      : `${vat} has no country prefix this miner can read, so it was not checked. Give it with its prefix, such as FI01120389 or NO923609016MVA; only Finnish and Norwegian numbers are covered.` }); }
  const { check, seen } = vatCheck(p.country), v = await withAlibi(check, vat), h = v.hits[0], rec = seen.get(p.id) ?? null, land = p.country === "FI" ? "Finland" : "Norway", adj = p.country === "FI" ? "Finnish" : "Norwegian";
  const who = h ?? rec, match = who ? nameMatches(vendor, who.names) : null;
  const valid = v.status === "found" ? !!match : v.status === "clear" ? false : null;
  const summary = v.status === "found" ? (match ? `${h.vat_number} is a valid VAT number in ${land}, registered to ${h.registered_name}${h.vat_since ? ` since ${h.vat_since}` : ""}, which matches ${vendor}.`
      : `${h.vat_number} is a valid VAT number in ${land}, but it is registered to ${h.registered_name}, not ${vendor}. Do not accept it as ${vendor}'s number until they explain why.`)
    : v.status === "clear" ? (!p.check_ok ? `${vat} is not a valid ${adj} VAT number: its check digit is wrong, so it cannot have been issued. ${v.why.replace(/^Not found\. /, "")}`
      : rec ? `${rec.registered_name} (${rec.business_id}) is in ${land}'s register but is ${!rec.active ? "no longer active" : "not in the VAT register"}, so ${vat} is not a valid VAT number${match === false ? `, and the name does not match ${vendor} either` : ""}. ${v.why.replace(/^Not found\. /, "")}`
      : `No entity in ${land}'s register holds ${vat}, so it is not a valid VAT number. ${v.why.replace(/^Not found\. /, "")}`)
    : `${land}'s register could not confirm ${vat} either way. ${v.why}`;
  return c.json({ ...base, valid, registered_name: who?.registered_name ?? null, registered_address: who?.registered_address ?? null, country: p.country, business_id: who?.business_id ?? p.id,
    vat_registered: v.status === "found" ? true : rec ? rec.vat_registered && rec.active : v.status === "clear" ? false : null, name_match: match, vat_since: who?.vat_since ?? null,
    register: who?.register ?? null, status: v.status, summary, alibi: v.alibi });
});
app.get("/balance", async c => {
  const given = z.string().trim().min(1, "address is missing").max(200).parse(c.req.query("address")), chainIn = (c.req.query("chain") ?? "ethereum").trim(), token = c.req.query("token") ?? undefined;
  const chain = chainOf(chainIn), base = { address: given, chain: chain ?? chainIn, balance: null as number | null, token_symbol: null as string | null, as_of: null as string | null };
  if (!chain) return c.json({ ...base, status: "cannot_clear", summary: `${chainIn} is not covered. This miner reads ${Object.keys(CHAINS).join(", ")}.` });
  // An address that is neither a 0x address nor a name with a dot makes no sense: 400. A name that points nowhere is answered below.
  if (!/^0x[0-9a-fA-F]{40}$/.test(given) && !/^[^\s]+\.[a-z]{2,}$/i.test(given)) throw new Error(`${given} is not a wallet address (0x and 40 hex characters) or a name such as vitalik.eth`);
  let why = "";
  for (const rpc of CHAINS[chain].rpc) {
    try {
      const at = await connect(chain, rpc), address = await resolveAddress(given), asset = await assetOf(chain, token, at), v = await withAlibi(balanceCheck(chain, asset, at), address);
      if (v.status === "cannot_clear" && rpc !== CHAINS[chain].rpc.at(-1)) { why = v.why; continue; }
      const bal = v.status === "found" ? v.hits[0].balance : v.status === "clear" ? 0 : null, exact = v.hits[0]?.balance_exact ?? (bal === 0 ? "0" : null);
      const summary = v.status === "cannot_clear" ? v.why : `${address} holds ${exact} ${asset.symbol} on ${chain} at block ${at.block}${v.status === "clear" ? `. ${v.why.replace(/^Not found\. /, "")}` : "."}`;
      return c.json({ address, chain, balance: bal, token_symbol: asset.symbol, as_of: at.time, balance_exact: exact, block_number: Number(at.block), token_contract: asset.kind === "token" ? asset.address : null,
        input: given === address ? undefined : given, status: v.status, summary, alibi: v.alibi });
    } catch (e) { why = (e as Error).message; if (/not a token|does not answer as a token|is not an address|does not point/.test(why)) break; }
  }
  return c.json({ ...base, status: "cannot_clear", summary: `The balance could not be read: ${why}.` });
});
const papers = papersCheck();
// Fill the cache with the control papers after boot, one Crossref call every 5 seconds, through the same lookup as every question. Again every 5 hours.
const warmPapers = async () => { for (const p of [...Object.values(PAPER_POOL).flat(), ...PAPER_MADE_UP.map(title => ({ title }))]) { for (let i = 0; i < 3 && !(await papers.lookup(p.title).then(() => true, () => false)); i++) await new Promise(r => setTimeout(r, 5000)); await new Promise(r => setTimeout(r, 5000)); } };
if (process.env.NODE_ENV !== "test") { setTimeout(warmPapers, 20000); setInterval(warmPapers, 5 * 3600_000); }
app.get("/papers", async c => {
  const raw = z.string().trim().min(1, "query is missing").max(500).parse(c.req.query("query") ?? c.req.query("q")), q = searchText(raw);
  if (!keyWords(q).length) throw new Error(`${raw} has no words to search for`);
  const v = await withAlibi(papers, q), f = v.hits[0], top = f?.papers.slice(0, 5) ?? [];
  const cite = (p: { title: string; doi: string | null; year: number | null; venue: string | null; authors: string[] }, i: number) =>
    `${i + 1}. "${p.title}"${p.authors.length ? `, ${p.authors.join(", ")}${p.authors.length >= 3 ? " and others" : ""}` : ""}${p.year ? ` (${p.year})` : ""}${p.venue ? `, ${p.venue}` : ""}${p.doi ? `, doi ${p.doi}` : ""}.`;
  const short = (s: string) => s.length <= 80 ? s : s.slice(0, 77).replace(/\s+\S*$/, "") + "...";
  const answer = v.status === "found" ? `Found ${f.papers.length} paper${f.papers.length === 1 ? "" : "s"} matching "${q}" among the top ${f.checked} results. ${top.map(cite).join(" ")}`
    : v.status === "clear" ? `No paper matches "${q}". ${v.why}` : `The search could not be checked: ${v.why}`;
  const brief = short(v.status === "found" ? `${f.papers.length} paper${f.papers.length === 1 ? "" : "s"} found; top: ${top[0].title}` : v.status === "clear" ? `No paper matches this search; known papers were found.` : `Could not search papers right now.`);
  return c.json({ answer, paper_titles: v.status === "cannot_clear" ? null : top.map(p => p.title), dois: v.status === "cannot_clear" ? null : top.map(p => p.doi),
    total_matches: v.status === "found" ? f.papers.length : v.status === "clear" ? 0 : null, brief, query: raw,
    status: v.status, summary: v.status === "found" ? `${f.papers.length} matching paper${f.papers.length === 1 ? "" : "s"}, first: "${top[0].title}"${top[0].year ? ` (${top[0].year})` : ""}.` : v.status === "clear" ? `No paper matches "${q}". ${v.why}` : v.why, alibi: v.alibi });
});
const tlsc = tlsCheck();
app.get("/tls", async c => {
  const raw = z.string().trim().min(1, "host is missing").max(300).parse(c.req.query("host") ?? c.req.query("domain") ?? c.req.query("url")), t = target(raw);
  if (!t) throw new Error(`${raw} is not a host name such as github.com`);
  const key = t.port === 443 ? t.host : `${t.host}:${t.port}`, v = await withAlibi(tlsc, key), i = tlsc.info.get(key);
  const valid = v.status === "clear" ? true : v.status === "found" ? false : null;
  const summary = v.status === "found" ? `The certificate of ${key} is not valid: ${v.hits.map(p => p.problem).join(", ")}. Browsers will warn or refuse.`
    : v.status === "clear" ? `The certificate of ${key} is valid and trusted${i?.days_left != null ? ` for ${i.days_left} more days` : ""}, issued by ${i?.issuer ?? "an unnamed issuer"}. The same check caught ${v.alibi.caught} of ${v.alibi.planted} known-bad certificates. Revocation was not checked.`
    : v.why;
  return c.json({ certificate_valid: valid, host: key, status: v.status, summary, problems: v.status === "cannot_clear" ? null : v.hits,
    issuer: i?.issuer ?? null, subject: i?.subject ?? null, valid_from: i?.valid_from ?? null, valid_to: i?.valid_to ?? null, days_left: i?.days_left ?? null, alibi: v.alibi });
});
// Threat lists: read at boot and every 6 hours. A failed download keeps the last good copy.
if (process.env.NODE_ENV !== "test") { const go = () => refreshThreat().then(bad => bad.length && console.log("threat lists kept:", bad.join("; "))); go(); setInterval(go, 6 * 3600_000); }
const ind = { ip: indicatorCheck("ip"), domain: indicatorCheck("domain"), cve: indicatorCheck("cve") };
app.get("/indicator", async c => {
  const raw = z.string().trim().min(1, "indicator is missing").max(300).parse(c.req.query("indicator") ?? c.req.query("ioc") ?? c.req.query("q")), k = kindOf(raw);
  if (!k) throw new Error(`${raw} is not an IP address, domain, file hash, CVE or actor name`);
  const none = (why: string) => c.json({ malicious: null, indicator: raw, kind: k.kind, status: "cannot_clear", summary: why, listings: null });
  if (k.kind === "hash") return none(`File hashes are not checked by this miner yet, so ${raw} is neither cleared nor flagged.`);
  if (k.kind === "actor") return none(`Threat actor names are not checked by this miner, so "${raw}" is neither cleared nor flagged.`);
  if (k.kind === "ip" && k.value.includes(":")) return none(`The lists this miner reads hold IPv4 addresses only, so ${raw} is neither cleared nor flagged.`);
  const v = await withAlibi(ind[k.kind as "ip" | "domain" | "cve"], k.value), tor = k.kind === "ip" && THREAT.tor.has(k.value);
  const summary = v.status === "found" ? `${k.value} is flagged: ${v.hits.map(h => `${h.source}, ${h.detail}`).join("; ")}.`
    : v.status === "clear" ? `${k.value} is on none of the lists checked${tor ? " for abuse, though it is a Tor exit node" : ""}. ${v.why}` : v.why;
  return c.json({ malicious: v.status === "found" ? true : v.status === "clear" ? false : null, indicator: raw, kind: k.kind, status: v.status, summary,
    listings: v.status === "cannot_clear" ? null : v.hits, tor_exit: k.kind === "ip" ? tor : undefined, alibi: v.alibi });
});
// File hashes go to Team Cymru's registry. The intent also allows a domain or an IP address; those get the same check as /indicator.
app.get("/hash", async c => {
  const raw = z.string().trim().min(1, "indicator is missing").max(300).parse(c.req.query("indicator") ?? c.req.query("hash") ?? c.req.query("sha256")), found = hashIn(raw), k = found ? { kind: "hash" as const, value: found } : kindOf(raw);
  if (!k || k.kind === "cve" || k.kind === "actor") throw new Error(`${raw} is not a file hash (MD5, SHA-1 or SHA-256), a domain or an IP address`);
  if (k.kind !== "hash") {
    if (k.kind === "ip" && k.value.includes(":")) return c.json({ malicious: null, indicator: raw, kind: k.kind, status: "cannot_clear", summary: `The lists this miner reads hold IPv4 addresses only, so ${raw} is neither cleared nor flagged.` });
    const v = await withAlibi(ind[k.kind as "ip" | "domain"], k.value);
    return c.json({ malicious: v.status === "found" ? true : v.status === "clear" ? false : null, indicator: raw, kind: k.kind, status: v.status,
      summary: v.status === "found" ? `${k.value} is flagged: ${v.hits.map(h => `${h.source}, ${h.detail}`).join("; ")}.` : v.status === "clear" ? `${k.value} is on none of the lists checked. ${v.why}` : v.why, alibi: v.alibi });
  }
  const h = k.value; let v = await withAlibi(hashCheck(), h); if (v.status === "cannot_clear") v = await withAlibi(hashCheck("https://dns.google/resolve"), h);
  const harmless = KNOWN_HARMLESS[h], hit = v.hits[0], form = hashForm(h)!.toUpperCase().replace("SHA", "SHA-");
  // A known-harmless file (the empty file) is never called malware, even if some engines list it. It is still cleared only when the controls were caught.
  const status = harmless && v.status === "found" ? (v.alibi.caught === v.alibi.planted && v.alibi.dud_ignored ? "clear" : "cannot_clear") : v.status, malicious = status === "found" ? true : status === "clear" ? false : null;
  const summary = harmless && status === "clear" ? `${h} is the ${form} of ${harmless.split(":")[0].replace(/^(MD5|SHA-1|SHA-256) of /, "")}, which is harmless${hit ? `, although ${hit.detection_pct}% of engines in the registry flag it` : ""}. The same check caught ${v.alibi.caught} of ${v.alibi.planted} known malware hashes.`
    : status === "found" ? `${h} is listed as malware: ${hit.detection_pct}% of the antivirus engines Team Cymru runs flag it, last seen ${hit.last_seen.slice(0, 10)}.`
    : status === "clear" ? `${h} is not in Team Cymru's malware hash registry. ${v.why.replace(/^Not found\. /, "")} Not listed is not proof the file is safe.` : v.why;
  return c.json({ malicious, indicator: raw, kind: "hash", hash_type: form, detection_pct: hit?.detection_pct ?? (status === "clear" ? 0 : null), last_seen: hit?.last_seen ?? null,
    known_harmless: harmless ? harmless : undefined, status, summary, alibi: v.alibi });
});
if (process.env.NODE_ENV !== "test") { const go = () => Promise.all([refreshBlp(), refreshCert()]).then(r => { const bad = r.flat(); if (bad.length) console.log("block lists kept:", bad.join("; ")); }); go(); setInterval(go, 6 * 3600_000); }
app.get("/blocklists", async c => {
  const raw = z.string().trim().min(1, "url is missing").max(2000).parse(c.req.query("url")), host = (() => { try { return new URL(raw.includes("://") ? raw : `https://${raw}`).hostname.replace(/^\[|\]$/g, ""); } catch { return ""; } })();
  const k = isIP(host) ? { kind: "ip" as const, value: host } : kindOf(raw.includes("://") ? raw : `https://${raw}`);
  if (!k || (k.kind !== "domain" && k.kind !== "ip")) throw new Error(`${raw} is not a web address such as https://example.com/page`);
  const day = (iso: string | null) => iso ? iso.slice(0, 10) : "unknown date";
  if (k.kind === "ip") {
    if (isPrivate(k.value)) return c.json({ url: raw, verdict: "Unknown", detections: null, status: "cannot_clear", summary: `${k.value} is a private or reserved address, which public blocklists do not cover.` });
    const v = await withAlibi(ipUrlCheck(), k.value), ip = v.hits.find(h => h.list === "IPsum")?.count ?? 0, tor = v.hits.some(h => h.list === "Tor exit list");
    // detections: how many blocklists hold the address (IPsum's count), plus one for the Tor exit list.
    const det = v.status === "cannot_clear" ? null : ip + (tor ? 1 : 0), verdict = det === null ? "Unknown" : ip >= 3 ? "Malicious" : det > 0 ? "Suspicious" : "Safe";
    const summary = v.status === "found" ? `${v.hits.map(h => h.detail).join("; ")} (IPsum ${day(THREAT.fetched.ipsum ?? null)}).${ip >= 3 ? "" : " Few lists hold it, so treat it with care rather than as known bad."}`
      : v.status === "clear" ? `No blocklist in IPsum holds ${k.value} and it is not a Tor exit. ${v.why.replace(/^Not found\. /, "")} This covers the address, not the page at it.` : v.why;
    return c.json({ url: raw, verdict, detections: det, domain: null, ip: k.value, lists: [`IPsum (${day(THREAT.fetched.ipsum ?? null)})`, `Tor exit list (${day(THREAT.fetched.tor ?? null)})`], flagged_by: v.status === "cannot_clear" ? null : v.hits,
      status: v.status, summary, alibi: v.alibi }); }
  const check = blocklistCheck(), v = await withAlibi(check, k.value), n = v.hits.length;
  const verdict = v.status === "cannot_clear" ? "Unknown" : n >= 2 ? "Malicious" : n === 1 ? "Suspicious" : "Safe", stale = isStale(blp.modified);
  const listed = [`Phishing.Database (${day(THREAT.fetched.phish ?? null)})`, `Block List Project (last changed ${day(blp.modified)}${stale ? `, more than ${FRESH_DAYS} days old, so its "not listed" is not counted` : ""})`, cert.fetched ? `CERT Polska warning list (${day(cert.fetched)})` : "CERT Polska warning list (not loaded)", "Cloudflare security DNS (asked now)",
    check.asked.quad9 ? `Quad9 (could not be read: ${check.asked.quad9})` : "Quad9 (asked now)", check.asked.dns4eu ? `DNS4EU (could not be read: ${check.asked.dns4eu})` : "DNS4EU (asked now)"];
  const summary = v.status === "found" ? `${n} of 6 sources flag ${k.value}: ${v.hits.map(h => `${h.list} ${h.detail} (${day(h.date)})`).join("; ")}.`
    : v.status === "clear" ? `No source flags ${k.value}. Checked: ${listed.join(", ")}. ${v.why.replace(/^Not found\. /, "")}` : v.why;
  return c.json({ url: raw, verdict, detections: v.status === "cannot_clear" ? null : n, domain: k.value, lists: listed, flagged_by: v.status === "cannot_clear" ? null : v.hits,
    status: v.status, summary, alibi: v.alibi });
});
app.get("/filings", async c => {
  const entity = z.string().trim().min(2, "entity is missing").max(200).parse(c.req.query("entity") ?? c.req.query("company")), praw = (c.req.query("period") ?? "").trim().slice(0, 200) || "last 12 months", p = periodOrDefault(praw);
  const v = await withAlibi(filingsCheck(p), entity), h = v.hits[0];
  const summary = v.status === "found" ? `${h.filing_count} Federal Register document(s) mention "${entity}" between ${p.from} and ${p.to}; the newest is "${h.filings[0]}" (${h.dates[0]}). These are documents that name it, not only its own filings.`
    : v.status === "clear" ? `No Federal Register document mentions "${entity}" between ${p.from} and ${p.to}. ${v.why.replace(/^Not found\. /, "")}` : v.why;
  const note = p.assumed ? ` The period "${praw}" could not be read, so the last 12 months were searched.` : "";
  return c.json({ entity, filing_count: v.status === "found" ? h.filing_count : v.status === "clear" ? 0 : null, filings: h?.filings ?? [], urls: h?.urls ?? [], dates: h?.dates ?? [],
    period: { asked: praw, from: p.from, to: p.to, assumed: p.assumed }, searched: "Federal Register, every document type, the name as one exact phrase", status: v.status, summary: summary + note, alibi: v.alibi });
});
app.get("/mail", async c => {
  const type = z.string().trim().toUpperCase().refine(t => (MAIL_TYPES as readonly string[]).includes(t), { message: `record_type must be one of ${MAIL_TYPES.join(", ")}` }).parse(c.req.query("record_type") ?? c.req.query("type") ?? "MX") as MailQ["type"];
  const raw = z.string().trim().min(1, "domain is missing").max(300).parse(c.req.query("domain") ?? c.req.query("name")), domain = hostOf(raw, "A").replace(/^www\.(?=[^.]+\.[^.]+)/, ""); // A web address's mail domain drops "www."
  if (!/^[a-z0-9]([a-z0-9-]{0,62})(\.[a-z0-9]([a-z0-9-]{0,62}))+$/.test(domain) || domain.length > 253) throw new Error(`${raw} is not a domain name`);
  // A failed lookup (SERVFAIL, REFUSED and the like) is asked of the second resolver too, and kept only if that one cannot do better.
  const key = `${type} ${domain}`, odd = (ch: ReturnType<typeof mailCheck>, x: Verdict<MailHit>) => x.status === "cannot_clear" || ![0, 3].includes(ch.last.get(key)?.status ?? -1);
  let res = "https://cloudflare-dns.com/dns-query", check = mailCheck(res), v = await withAlibi(check, { domain, type });
  if (odd(check, v)) { const r2 = "https://dns.google/resolve", c2 = mailCheck(r2), v2 = await withAlibi(c2, { domain, type });
    if (v.status === "cannot_clear" || !odd(c2, v2)) { res = r2; check = c2; v = v2; } }
  const rawAns = check.last.get(key), a = askOf({ domain, type }), code = rawAns ? RCODE[rawAns.status] ?? `status ${rawAns.status}` : null;
  // The other mail records, read once each from the same resolver. They inform the summary; the asked lookup is the answer.
  const side = async (t: MailQ["type"]) => { const x = askOf({ domain, type: t }); try { const r = await doh(res, x.name, x.type); return r.answers.filter(x.keep); } catch { return null; } };
  const [mx, spf, dmarc] = await Promise.all([side("MX"), side("SPF"), side("DMARC")]), policy = dmarcPolicy(dmarc?.[0] ?? null);
  const lookup_ok = v.status === "cannot_clear" ? null : rawAns?.status === 0;
  const posture = [mx === null ? "MX not read" : mx.length ? `${mx.length} MX record(s)` : "no MX record", spf === null ? "SPF not read" : spf.length ? "an SPF record" : "no SPF record",
    dmarc === null ? "DMARC not read" : policy ? `DMARC policy ${policy}` : "no DMARC record"].join(", ");
  const summary = v.status === "cannot_clear" ? v.why : (v.status === "found" ? `The ${type} lookup for ${a.name} answered NOERROR with ${v.hits.length} record(s): ${v.hits.slice(0, 2).map(h => h.record).join(" | ").slice(0, 160)}.`
    : rawAns && rawAns.status !== 0 && rawAns.status !== 3 ? `The ${type} lookup for ${a.name} failed with ${code} (DNS status ${rawAns.status}). The same resolver answered ${v.alibi.caught} of ${v.alibi.planted} known domains at the same moment, so the failure is with this name, not the resolver.`
    : rawAns?.status === 3 ? `${a.name} does not exist (NXDOMAIN), so it has no ${type} record. ${v.why.replace(/^Not found\. /, "")}` : `The ${type} lookup for ${a.name} answered NOERROR but holds no ${type} record. ${v.why.replace(/^Not found\. /, "")}`)
    + (type === "MX" && v.hits.some(h => /^0 \.$/.test(h.record)) ? ` The MX record "0 ." is a null MX: ${domain} says it accepts no mail.` : "") + ` Mail records for ${domain}: ${posture}.`;
  return c.json({ domain, record_type: type, lookup_ok, dns_status: v.status === "cannot_clear" ? null : code, name_asked: a.name, records: v.hits.map(h => h.record),
    mx: mx, spf: spf?.[0] ?? null, dmarc: dmarc?.[0] ?? null, dmarc_policy: policy, spoofing_protected: dmarc === null || spf === null ? null : !!spf.length && (policy === "quarantine" || policy === "reject"),
    status: v.status, summary, alibi: v.alibi });
});
const pk = packagesCheck();
app.get("/packages", async c => {
  const raw = z.string().trim().min(1, "target is missing").max(500).parse(c.req.query("target") ?? c.req.query("package"));
  const no = (summary: string) => c.json({ target: raw, verdict: null, vulnerability_count: null, issues: [], package: null, status: "cannot_clear", summary });
  const t = parseTarget(raw);
  if (!t) return no(`This miner reviews published npm and PyPI package versions, such as lodash@4.17.15 or requests==2.19.0. "${raw.slice(0, 80)}" is not one, so it was not reviewed.`);
  // Which registry holds the name (and the version, if one was given). Both are asked when the input does not say.
  const ecos: Eco[] = t.eco ? [t.eco] : ["npm", "PyPI"];
  let regs: (Awaited<ReturnType<typeof registry>> | Error)[];
  try { regs = await Promise.all(ecos.map(e => registry(e, t.name).catch(err => err as Error))); } catch (e) { return no(`The package registry could not answer: ${(e as Error).message}.`); }
  const okIdx = ecos.map((_, i) => i).filter(i => regs[i] && !(regs[i] instanceof Error) && (!t.version || !!findVersion(ecos[i], (regs[i] as any).versions, t.version)));
  if (!okIdx.length) { const err = regs.find(r => r instanceof Error) as Error | undefined; if (err) return no(`The package registry could not answer: ${err.message}.`);
    const named = ecos.filter((_, i) => regs[i]); return no(named.length ? `${t.name} is on ${named.join(" and ")} but has no version ${t.version}${named.some(e => (regs[ecos.indexOf(e)] as any).latest) ? `; the latest is ${named.map(e => (regs[ecos.indexOf(e)] as any).latest ?? "none").join(" / ")}` : ", and no version at all"}. Nothing was reviewed.`
      : `No package named ${t.name} is published on ${ecos.join(" or ")}. Check the spelling; OSV would answer a wrong name as if it were clean, so no count is given.`); }
  const i = okIdx[0], eco = ecos[i], reg = regs[i] as { latest: string; canonical: string }, version = t.version ? findVersion(eco, (regs[i] as any).versions, t.version)! : reg.latest, pkg = { eco, name: t.name, version };
  const v = await withAlibi(pk, pkg), n = v.hits.length, sev = worst(v.hits);
  const verdict = v.status === "cannot_clear" ? null : n === 0 ? "Secure" : sev === "CRITICAL" || sev === "HIGH" ? "Insecure" : "Needs changes";
  const also = okIdx.length > 1 ? ` A package of the same name is also on ${ecos[okIdx[1]]}; name the registry (npm:${t.name} or pypi:${t.name}) to review that one.` : "";
  const summary = v.status === "cannot_clear" ? v.why : (n ? `${eco} ${reg.canonical} ${version} has ${n} known vulnerabilit${n === 1 ? "y" : "ies"} in OSV${sev ? `, the worst rated ${sev.toLowerCase()}` : ""}: ${v.hits.slice(0, 3).map(h => h.id).join(", ")}${n > 3 ? ", ..." : ""}. The latest version is ${reg.latest}.`
    : `${eco} ${reg.canonical} ${version} has no known vulnerability in OSV. ${v.why.replace(/^Not found\. /, "")} This covers published advisories only, not a code review.`) + (t.version ? "" : ` No version was given, so the latest (${version}) was reviewed.`) + also;
  return c.json({ target: raw, verdict, vulnerability_count: v.status === "cannot_clear" ? null : n, issues: v.hits.map(h => h.aliases.find(a => a.startsWith("CVE-")) ? `${h.id} (${h.aliases.find(a => a.startsWith("CVE-"))})` : h.id),
    package: { ecosystem: eco, name: reg.canonical, version, latest: reg.latest }, worst_severity: sev?.toLowerCase() ?? null, status: v.status, summary, alibi: v.alibi });
});
const up = uptimeCheck();
app.get("/uptime", async c => {
  const raw = z.string().trim().min(1, "target is missing").max(2000).parse(c.req.query("target") ?? c.req.query("url") ?? c.req.query("host")), u = urlOf(raw);
  if (!u) { const host = (() => { try { return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^\[|\]$/g, ""); } catch { return ""; } })();
    if (isIP(host)) return c.json({ target: raw, up: null, reachable: null, http_status: null, status: "cannot_clear", summary: `${host} is a private or reserved address, which this miner does not check from the public internet.` });
    throw new Error(`${raw} is not a public host or web address such as example.com or https://example.com/health`); }
  const v = await withAlibi(up, u.href), h = v.hits[0], isUp = v.status === "found" ? h.http_status < 500 : v.status === "clear" ? false : null;
  const summary = v.status === "found" ? (isUp ? `${u.host} is up: it answered HTTP ${h.http_status} in ${h.response_ms} ms.` : `${u.host} is reachable but failing: it answered HTTP ${h.http_status} in ${h.response_ms} ms.`)
    : v.status === "clear" ? `${u.host} is down: ${downWhy.get(u.href) ?? "it gave no HTTP answer"}, twice, half a second apart, while ${v.alibi.caught} of ${v.alibi.planted} sites that are up answered at the same moment, so the problem is not this checker's network.` : v.why;
  return c.json({ target: raw, url: u.href, up: isUp, reachable: v.status === "found" ? true : v.status === "clear" ? false : null, http_status: h?.http_status ?? null, response_ms: h?.response_ms ?? null,
    checked_at: v.alibi.as_of, answer: summary, status: v.status, summary, alibi: v.alibi });
});
const urls = urlCheck();
app.get("/url-scan", async c => {
  const raw = z.string().trim().min(1, "url is missing").max(2000).parse(c.req.query("url")), u = urlOf(raw);
  if (!u) throw new Error(`${raw} is not a public http or https address`);
  const v = await withAlibi(urls, u.href);
  const summary = v.status === "found" ? `Not safe: ${v.hits.map(h => h.detail).join("; ")}.` : v.status === "clear"
    ? `No warning for ${u.href}: not on the phishing list, not blocked by Cloudflare's security resolver, and the page did not serve the test malware file. ${v.why}` : v.why;
  return c.json({ safe: v.status === "clear" ? true : v.status === "found" ? false : null, url: u.href, status: v.status, summary, findings: v.status === "cannot_clear" ? null : v.hits, alibi: v.alibi });
});
app.get("/tx", async c => {
  const raw = z.string().trim().min(1, "tx_hash is missing").max(200).parse(c.req.query("tx_hash") ?? c.req.query("hash")), chainIn = (c.req.query("chain") ?? "ethereum").trim(), chain = txChainOf(chainIn);
  const tx = txHashFor(chain ?? "ethereum", raw) ?? txHashFor("bitcoin", raw);
  if (!tx) throw new Error(`${raw} is not a transaction hash (64 hex characters, with 0x on EVM chains)`);
  const none = (why: string) => c.json({ tx_hash: tx, chain: chain ?? chainIn, status: null, tx_status: null, from: null, to: null, block_number: null, value_eth: null, alibi_status: "cannot_clear", summary: why });
  if (!chain) return none(`${chainIn} is not covered. This miner reads ${Object.keys(TX_CHAINS).join(", ")}.`);
  const C = TX_CHAINS[chain]; let v: Verdict<TxHit> | null = null;
  // Nodes that keep old receipts first (see the spec's node table), then the others.
  for (const n of C.history ?? C.rpc) { v = await withAlibi(C.kind === "bitcoin" ? btcCheck(n) : txCheck(chain, n), tx); if (v.status !== "cannot_clear") break; }
  const h = v!.hits[0], st = v!.status === "found" ? (h.status === "unknown" ? null : h.status) : v!.status === "clear" ? "not_found" : null;
  const summary = v!.status === "found" ? (h.status === "pending" ? `${tx} is waiting to be included on ${chain}; it is not in a block yet.`
      : h.status === "unknown" ? `${tx} is in block ${h.block_number} on ${chain}: ${h.value_exact} ${C.symbol} from ${h.from} to ${h.to ?? "a new contract"}. Whether it succeeded is not known: the node no longer keeps its receipt.`
      : C.kind === "bitcoin" ? `${tx} is confirmed on bitcoin in block ${h.block_number}, with ${h.value_exact} BTC in its outputs.`
      : `${tx} is ${h.status === "confirmed" ? "confirmed" : "in a block but reverted, so it changed nothing"} on ${chain} in block ${h.block_number}: ${h.value_exact} ${C.symbol} from ${h.from} to ${h.to ?? "a new contract"}.`)
    : v!.status === "clear" ? `No transaction ${tx} exists on ${chain}. ${v!.why.replace(/^Not found\. /, "")}` : v!.why;
  // The contract's own "status" is the transaction's status (confirmed, reverted, pending, not_found), so Alibi's found, clear or
  // cannot_clear goes in alibi_status for this miner. null means not known: the check could not run, or the node lost the receipt.
  return c.json({ tx_hash: tx, chain, status: st, tx_status: st, from: h?.from || null, to: h?.to ?? null, block_number: h?.block_number ?? null, value_eth: h?.value_eth ?? null, value_exact: h?.value_exact ?? null,
    alibi_status: v!.status, summary, alibi: v!.alibi });
});
// Transaction risk: every party to the transaction is checked against OFAC's crypto addresses, then a few facts the node gives are added as signals.
const OFAC_FILES = ["sdn.csv", "cons_prim.csv"];
const txrisk = txriskCheck(() => { const bad = staleLists(META, OFAC_FILES); if (bad.length) throw new Error(`the OFAC file is out of date (${bad.join("; ")})`); return LISTED; }, () => oldest(META, OFAC_FILES) ?? null);
const EVM_TRY = ["ethereum", "base", "bnb", "arbitrum", "polygon", "optimism"];
const MIXERS = loadMixers("snapshots/tornado-cash-ofac-2022.json"), textc = textCheck();
// Transaction risk. The input is a hash, an address, a written description, or a description holding a hash or address.
// Every part found is read: the text by the red-flag rules, each party against OFAC's crypto addresses and Tornado Cash's contracts,
// and a found transaction's own signs. The score combines them: 1 - (1 - w1)(1 - w2)...
app.get("/tx-risk", async c => {
  const text = z.string().trim().min(1, "transaction is missing").max(2000).parse(c.req.query("transaction") ?? c.req.query("tx") ?? c.req.query("tx_hash") ?? c.req.query("address"));
  const none = (why: string, extra: Record<string, unknown> = {}) => c.json({ transaction: text, risk_level: null, risk_score: null, signals: [], status: "cannot_clear", summary: why, ...extra });
  const { hashes, addresses } = partsOf(text), hint = chainHint(text);
  // Words beyond the hash and addresses make it a description worth reading.
  const words = text.replace(/0x[0-9a-f]{40,64}|\b[0-9a-f]{64}\b|\b(bc1|tb1|ltc1)[0-9a-z]{20,}|\bT[1-9A-HJ-NP-Za-km-z]{33}\b|\b[13][1-9A-HJ-NP-Za-km-z]{25,34}\b/gi, " ").match(/[a-z]{3,}/gi) ?? [];
  const described = words.length >= 3;
  let r: Resolved | null = null; const tried: string[] = [], errors: string[] = []; let missing = "";
  if (hashes.length) {
    const h = hashes[0], evm = h.startsWith("0x") || (hint !== null && hint !== "bitcoin"), btc = !h.startsWith("0x") && (hint === null || hint === "bitcoin");
    const chains = evm ? (hint && hint !== "bitcoin" ? [hint] : EVM_TRY) : [];
    const jobs: Promise<Resolved | null>[] = [...chains.map(ch => { tried.push(ch); return resolveEvm(ch, h.startsWith("0x") ? h : "0x" + h).catch(e => { errors.push(`${ch}: ${(e as Error).message}`); return null; }); }),
      ...(btc ? [(tried.push("bitcoin"), resolveBtc(h.replace(/^0x/, "")).catch(e => { errors.push(`bitcoin: ${(e as Error).message}`); return null; }))] : [])];
    r = (await Promise.all(jobs)).find(x => x) ?? null;
    if (!r) { missing = `Transaction ${h} was not found on ${tried.join(", ")}${errors.length ? `, and ${errors.length} node(s) could not answer (${errors.join("; ")})` : ""}.`;
      if (!described && !addresses.length) return none(`${missing} Its parties are unknown, so its risk was not graded. Name the chain to search only that one.`, { tx_hash: h, chains_searched: tried }); }
  }
  if (!r && !addresses.length && !described) return none("No transaction hash, wallet address or description of a payment was found in the text, so there was nothing to grade. Send a hash, an address, or a sentence describing the payment.");
  const parties = r ? r.parties : addresses;
  const signals: string[] = [], weights: number[] = [], parts: string[] = []; const alibi: Record<string, unknown> = {}; let anyClear = false, sanctioned: string[] = [];
  // 1. The written description.
  let ruleHits: RuleHit[] = [];
  if (described) { const t = await withAlibi(textc, text); alibi.text = t.alibi;
    if (t.status === "cannot_clear") return none(`The description rules could not be trusted, so no grade is given. ${t.why}`, { alibi });
    ruleHits = readText(text); anyClear ||= t.status === "clear";
    for (const h of ruleHits) { weights.push(h.weight); signals.push(`The description ${h.says} ("${h.matched}"; ${h.source}).`); }
    if (!ruleHits.length) signals.push(`None of the ${RULES.length} red-flag rules matched the description (${t.alibi.caught} of ${t.alibi.planted} planted red flags caught).`);
    parts.push("the description"); }
  // 2. The parties: OFAC's crypto addresses, run blind, and Tornado Cash's own contracts.
  if (parties.length) { const v = await withAlibi(txrisk, parties); alibi.sanctions = v.alibi;
    if (v.status === "cannot_clear") return none(`The sanctions check could not be trusted, so no grade is given. ${v.why}`, { tx_hash: hashes[0] ?? null, chain: r?.chain ?? null, parties, alibi });
    const seen = `${parties.length} part${parties.length === 1 ? "y" : "ies"} (${parties.join(", ")})`;
    if (v.status === "found") { sanctioned = v.hits.map(h => `${h.party} is listed by ${h.list} for ${h.holder} (entry ${h.entry_id}, ${h.currency})`); weights.push(0.97); signals.push(...sanctioned.map(h => `Sanctions match: ${h}.`)); }
    else { anyClear = true; signals.push(`OFAC sanctioned crypto addresses: none of ${seen} is listed.`); }
    const mixed = parties.filter(p => MIXERS.has(p.toLowerCase()));
    if (mixed.length) { weights.push(0.65); signals.push(`${mixed.join(", ")} ${mixed.length === 1 ? "is a Tornado Cash contract" : "are Tornado Cash contracts"}, named by OFAC in 2022 and delisted in March 2025. Funds through a mixer hide where they came from.`); }
    parts.push(seen); }
  // 3. What the found transaction itself shows.
  if (r) { if (r.extra > 0) weights.push(r.extra); signals.push(...r.signals); }
  if (missing) signals.push(`${missing} The grade rests on the description alone.`);
  let score = combine(weights); const strong = weights.some(w => w >= 0.5);
  if (!strong && described && ORDINARY.test(text)) { score *= 0.6; signals.push("The description reads as an ordinary, recurring kind of payment, which lowers the score."); }
  score = Math.round(Math.min(0.99, Math.max(0.03, score || 0.05)) * 1e6) / 1e6; const level = levelOf(score);
  const what = r ? `Transaction ${hashes[0]} on ${r.chain}` : !described && parties.length === 1 ? `Address ${parties[0]}` : !described ? `These ${parties.length} addresses` : "This transaction";
  const why = sanctioned.length ? `it involves a sanctioned address: ${sanctioned[0]}. US persons may not deal with it; stop and escalate`
    : weights.length ? `${[...ruleHits.map(h => h.says), ...(signals.find(s => s.includes("Tornado Cash")) ? ["touches a Tornado Cash contract"] : []), ...(r?.signals.length ? [r.signals[0].replace(/\.$/, "").toLowerCase()] : [])].slice(0, 3).join("; ")}`
    : "no red flag was found in what was read";
  const advice = level === "CRITICAL" ? " Do not proceed." : level === "HIGH" ? " Hold it and review before sending or accepting funds." : level === "MEDIUM" ? " Check the counterparty before going ahead." : "";
  const limits = described && !parties.length ? " Only the description was read; no hash or address was given to check on chain." : !described ? " The check covers sanctions and Tornado Cash only, not stolen funds or scams." : "";
  const summary = `${what}: ${level} risk, because ${why}.${advice}${limits}`;
  return c.json({ transaction: text, risk_level: level, risk_score: score, signals, status: weights.length ? "found" : anyClear ? "clear" : "cannot_clear", summary,
    tx_hash: hashes[0] ?? null, chain: r?.chain ?? null, parties, read: parts, alibi });
});
// Storm risk for a place: Nominatim finds it; in the US, NWS alerts for its zone and county decide SEVERE and HIGH, and the NWS grid gives gusts and rain;
// elsewhere, MET Norway's forecast gives them, and the summary says no official alert source was read.
const alerts = alertCheck(), fc = forecastCheck();
app.get("/storm", async c => {
  const location = z.string().trim().min(1, "location is missing").max(200).parse(c.req.query("location") ?? c.req.query("place"));
  const hours = z.coerce.number().int().min(1, "window_hours must be 1 to 240").max(240, "window_hours must be 1 to 240").parse(c.req.query("window_hours") ?? "24");
  const start = new Date(), end = new Date(start.getTime() + hours * 36e5), window = `${start.toISOString().slice(0, 16)}Z to ${end.toISOString().slice(0, 16)}Z (${hours} h)`;
  const none = (why: string, extra: Record<string, unknown> = {}) => c.json({ location, risk_score: null, risk_level: null, peak_gust_kmh: null, precipitation_mm: null, window, status: "cannot_clear", summary: why, ...extra });
  let place; try { place = await geocode(location); } catch (e) { return none(`The place could not be looked up: ${(e as Error).message}.`); }
  if (!place) return none(`No place called "${location}" was found in OpenStreetMap, so no forecast or alert could be read. Try adding the region or country.`);
  const where = { place: place.name, lat: Number(place.lat.toFixed(4)), lon: Number(place.lon.toFixed(4)), country: place.country };
  const q: FQ = { lat: place.lat, lon: place.lon, from: 0, to: hours };
  const us = place.country === "US" || place.country === "PR" || place.country === "GU" || place.country === "VI";
  if (us) {
    const pts = await fetch(`https://api.weather.gov/points/${place.lat.toFixed(4)},${place.lon.toFixed(4)}`, { headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi https://github.com/linoxbt/Alibi" }, signal: AbortSignal.timeout(6000) })
      .then(r => r.ok ? r.json() as Promise<{ properties: { forecastZone: string; county: string; forecastGridData: string } }> : null).catch(() => null);
    if (!pts) return none(`NWS has no forecast point for ${place.name}, so its alerts could not be read.`, where);
    const zones = [pts.properties.forecastZone, pts.properties.county].map(u => u.split("/").pop()!);
    const [v, grid] = await Promise.all([withAlibi(alerts, zones), nwsGrid(pts.properties.forecastGridData, 0, hours).catch(() => null)]);
    let gust = grid?.gust ?? null, wind = grid?.wind ?? null, precip = grid?.precip ?? null;
    if (!grid) { const s = await fc.lookup(q).catch(() => [] as Step[]); gust = maxOf(s, "gust_kmh"); wind = maxOf(s, "wind_kmh"); precip = sumOf(s); }
    if (v.status === "cannot_clear") return none(`The NWS alert check could not be trusted, so no grade is given. ${v.why}`, { ...where, zones, alibi: v.alibi });
    // An alert counts toward the grade only if it is in force during the window; a watch that starts later is listed but does not raise it.
    const inWin = v.hits.filter(a => (!a.onset || Date.parse(a.onset) < end.getTime()) && (!a.ends || Date.parse(a.ends) > start.getTime())), later = v.hits.filter(a => !inWin.includes(a));
    const f = forecastScore(gust, wind, precip, hours), top = inWin.reduce((m, a) => Math.max(m, alertScore(a)), 0), score = Math.max(f, top), level = stormLevel(score);
    const nums = `${gust != null ? `peak gust ${Math.round(gust)} km/h` : wind != null ? `peak wind ${Math.round(wind)} km/h (no gust forecast)` : "no wind forecast"}, ${precip != null ? `${precip.toFixed(1)} mm of rain` : "no rain forecast"} in the next ${hours} hours`;
    const list = (xs: typeof v.hits) => [...new Set(xs.map(a => `${a.event}${a.onset && Date.parse(a.onset) > start.getTime() ? ` from ${a.onset}` : ""}${a.ends ? ` until ${a.ends}` : ""}`))].join("; ");
    const summary = v.status === "found" ? `${level} storm risk for ${place.name}: ${inWin.length ? `NWS has ${inWin.length} storm alert(s) in force in this window: ${list(inWin)}.` : "no NWS storm alert is in force in this window."}${later.length ? ` Outside the window: ${list(later)}.` : ""} Forecast: ${nums}.`
      : `${level} storm risk for ${place.name}: no NWS storm alert is active for zones ${zones.join(" and ")} (${v.alibi.caught} of ${v.alibi.planted} zones under current alerts caught). Forecast: ${nums}.`;
    return c.json({ location, risk_score: score, risk_level: level, peak_gust_kmh: gust != null ? Math.round(gust * 10) / 10 : null, precipitation_mm: precip != null ? Math.round(precip * 10) / 10 : null, window, status: v.status, summary,
      ...where, zones, alerts: v.hits.map(a => ({ event: a.event, severity: a.severity, onset: a.onset, ends: a.ends, headline: a.headline })), sources: ["NWS alerts", grid ? "NWS grid forecast" : "MET Norway forecast", "OpenStreetMap Nominatim"], alibi: v.alibi });
  }
  const v = await withAlibi(fc, q);
  if (v.status !== "found") return none(`The forecast could not be read for ${place.name}, so no grade is given. ${v.why}`, { ...where, alibi: v.alibi });
  const gust = maxOf(v.hits, "gust_kmh"), wind = maxOf(v.hits, "wind_kmh"), precip = sumOf(v.hits), score = forecastScore(gust, wind, precip, hours), level = stormLevel(score);
  const nums = `${gust != null ? `peak gust ${Math.round(gust)} km/h` : `peak wind ${Math.round(wind ?? 0)} km/h (MET gives no gusts here)`}, ${(precip ?? 0).toFixed(1)} mm of rain`;
  return c.json({ location, risk_score: score, risk_level: level, peak_gust_kmh: gust != null ? Math.round(gust * 10) / 10 : null, precipitation_mm: Math.round((precip ?? 0) * 10) / 10, window, status: "found",
    summary: `${level} storm risk for ${place.name} from the forecast alone: ${nums} in the next ${hours} hours. No official alert service outside the US was read, so a warning issued locally would not show here.`,
    ...where, sources: ["MET Norway forecast", "OpenStreetMap Nominatim"], alibi: v.alibi });
});
const maxOf = (s: Step[], k: "gust_kmh" | "wind_kmh") => { const xs = s.map(x => x[k]).filter((x): x is number => x != null); return xs.length ? Math.max(...xs) : null; };
const sumOf = (s: Step[]) => { const xs = s.filter(x => x.precip_mm != null); return xs.length ? xs.reduce((a, x) => a + x.precip_mm!, 0) : null; };
// Transfer proof: does this transaction move the claimed amount to the claimed recipient? The Transfer logs are read, not the value field alone.
/** A transaction hash and a chain written inside a plain question, for agents that send the question itself. */
function txFromText(text: string | undefined): { hash?: string; chain?: string } {
  if (!text) return {}; const h = text.match(/\b0x[0-9a-fA-F]{64}\b/)?.[0] ?? text.match(/\b[0-9a-fA-F]{64}\b/)?.[0], low = ` ${text.toLowerCase()} `;
  const names = Object.entries(TX_CHAINS).flatMap(([k, c]) => [k, ...c.aliases].map(n => [n, k] as const)).filter(([n]) => n.length > 2 && !/^\d+$/.test(n)).sort((a, b) => b[0].length - a[0].length);
  const chain = names.find(([n]) => new RegExp(`[^a-z0-9]${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z0-9]`).test(low))?.[1];
  return { hash: h, chain };
}
const transferAnswer = async (c: Context, get: (k: string) => string | undefined) => {
  // The intent publishes no parameter names, so the names agents commonly use are all read, and a plain question is read too.
  const pick = (...ks: string[]) => { for (const k of ks) { const v = get(k)?.trim(); if (v) return v; } return undefined; };
  const text = pick("question", "text", "query", "q", "prompt", "input", "message"), fromText = txFromText(text);
  const raw = z.string().trim().min(1, "tx_hash is missing").max(200).parse(pick("tx_hash", "hash", "txid", "tx_id", "transaction_hash", "transaction", "tx", "txHash", "transactionHash") ?? fromText.hash ?? "");
  const chainGiven = pick("chain", "network", "blockchain", "chain_id", "chainId") ?? fromText.chain;
  const toIn = pick("to", "recipient", "to_address", "receiver", "destination", "payee"), fromIn = pick("from", "sender", "from_address", "payer");
  const amtRaw = pick("amount", "value", "expected_amount", "claimed_amount"), tokIn = pick("token", "asset", "currency", "symbol", "token_address", "contract");
  const amtIn = amtRaw && tokIn && !/[A-Za-z]/.test(amtRaw.replace(/^\$/, "")) ? `${amtRaw} ${tokIn}` : amtRaw;
  const btcShaped = /^[0-9a-f]{64}$/i.test(raw.trim()) && !raw.trim().startsWith("0x");
  let chainIn = chainGiven ?? "ethereum", chain = chainGiven ? txChainOf(chainGiven) : null, found: Awaited<ReturnType<typeof findChain>> | null = null;
  const evmHash = txHashFor("ethereum", raw);
  if (!chainGiven && evmHash) { found = await findChain(evmHash); chain = found.chain ?? (btcShaped ? "bitcoin" : "ethereum"); chainIn = chain; }
  const hash = txHashFor(chain ?? "ethereum", raw) ?? txHashFor("bitcoin", raw); if (!hash) throw new Error(`${raw} is not a transaction hash (64 hex characters, with 0x on EVM chains)`);
  const am = amtIn?.replace(/,/g, "").match(/^\s*\$?\s*(\d+(?:\.\d+)?)\s*([A-Za-z][A-Za-z0-9.]{0,15}|0x[0-9a-fA-F]{40})?\s*$/);
  if (amtIn && !am) throw new Error(`${amtIn} is not an amount (a number, optionally followed by the token, such as "250 USDC")`);
  const claimed = { from: fromIn ?? null, to: toIn ?? null, amount: am?.[1] ?? amtRaw ?? null, token: am?.[2] ?? tokIn ?? null };
  const none = (why: string, extra: Record<string, unknown> = {}) => c.json({ tx_hash: hash, chain: chain ?? chainIn, verified: null, from: null, to: null, amount: null, token: null, status: "cannot_clear", summary: why, claimed, ...extra });
  if (!chain) return none(`${chainIn} is not covered. This miner reads ${Object.keys(TX_CHAINS).join(", ")}.`);
  if (found && !found.chain && found.answered < found.asked.length / 2) return none(`No chain was named, and only ${found.answered} of the ${found.asked.length} chains asked could answer, so where ${hash} lives is not known. Name the chain and ask again.`);
  const C = TX_CHAINS[chain], btc = C.kind === "bitcoin";
  const q: Claim = { hash, ...(toIn ? { to: btc ? toIn : toIn.toLowerCase() } : {}), ...(fromIn && !btc ? { from: fromIn.toLowerCase() } : {}), ...(am ? { amount: am[1] } : {}), ...(am?.[2] ? { token: am[2] } : {}) };
  let v: Verdict<Moved> | null = null, node = "";
  for (const n of C.history ?? C.rpc) { node = n; v = await withAlibi(btc ? btcTransferCheck(n) : transferCheck(chain, n), q); if (v.status !== "cannot_clear") break; }
  if (v!.status === "cannot_clear") return none(`The claim could not be checked. ${v!.why}`, { alibi: v!.alibi });
  const [all, f] = await Promise.all([btc ? null : movedBy(chain, node, hash).catch(() => null), factsOf(chain, node, hash).catch(() => null)]);
  const say = (m: Moved) => `${m.amount} ${m.symbol} ${m.from ? `from ${m.from} ` : ""}to ${m.to}`, num = (n: number) => n.toLocaleString("en-US");
  const factLine = !f ? "" : ` Status: ${f.status === "succeeded" ? "succeeded" : f.status === "failed" ? "failed (reverted)" : "pending, not yet in a block"}${f.block !== null ? ` in block ${num(f.block)}` : ""}${f.time ? ` at ${f.time.replace(".000Z", " UTC").replace("T", " ")}` : ""}${f.confirmations !== null && f.block !== null ? `, ${num(f.confirmations)} confirmation${f.confirmations === 1 ? "" : "s"}` : ""}.`
    + (f.sender ? ` Sent by ${f.sender}${f.target ? ` to ${f.target}` : " to create a contract"}${f.nonce !== null ? ` (nonce ${f.nonce})` : ""}.` : "")
    + (f.fee !== null ? ` Fee paid: ${f.fee} ${f.symbol}${f.gas_used ? ` (${num(Number(f.gas_used))} gas at ${f.gas_price_gwei} gwei)` : ""}${f.burned !== null ? `, of which ${f.burned} ${f.symbol} was burned as the base fee` : ""}.` : "");
  const claimless = !q.to && !q.from && !q.amount;
  const want = `${q.amount ? `${q.amount} ${q.token ?? ""}`.trim() : "a transfer"}${q.from ? ` from ${q.from}` : ""}${q.to ? ` to ${q.to}` : ""}`;
  const where = found ? `${chain} (found by asking ${found.asked.length} chains, since none was named)` : chain;
  const summary = claimless && f ? `${hash} on ${where}: ${f.status === "succeeded" ? "the transaction exists and succeeded" : f.status === "failed" ? "the transaction exists but failed, so it moved nothing" : "the transaction is pending"}.${factLine}${all?.moved.length || (btc && v!.hits.length) ? ` It moved ${(all?.moved.length ? all.moved : v!.hits).slice(0, 6).map(say).join("; ")}.` : " It moved no coins or tokens."}`
    : v!.status === "found" ? `Verified: ${hash} on ${where} moved ${v!.hits.map(say).join("; ")}.${factLine}${btc && fromIn ? " The sender was not checked: Bitcoin outputs do not name one." : ""}`
    : found && !found.chain ? `Not verified: no transaction ${hash} was found on any of the ${found.asked.length} chains asked (${found.answered} answered). ${v!.why.replace(/^Not found\. /, "")}`
    : all === null && !btc ? `Not verified: no transaction ${hash} exists on ${chain}. ${v!.why.replace(/^Not found\. /, "")}`
    : all?.status === "reverted" ? `Not verified: ${hash} on ${chain} reverted, so it moved nothing. Do not treat it as paid.${factLine}`
    : `Not verified: ${hash} on ${where} does not move ${want}.${all?.moved.length ? ` What it did move: ${all.moved.slice(0, 6).map(say).join("; ")}.` : ""}${factLine} ${v!.why.replace(/^Not found\. /, "")}`;
  const main = v!.hits[0] ?? all?.moved[0] ?? null;
  const verified = claimless && f ? f.status === "succeeded" : v!.status === "found";
  return c.json({ tx_hash: hash, chain, verified, from: main?.from || f?.sender || null, to: main?.to ?? f?.target ?? null, amount: main?.amount ?? null, token: main?.symbol ?? null,
    status: claimless && f ? "found" : v!.status, summary, claimed, matched: v!.hits, transfers: all?.moved ?? v!.hits,
    tx_status: f?.status ?? (all?.status === "reverted" ? "failed" : all?.status === "confirmed" ? "succeeded" : all?.status ?? null), block_number: f?.block ?? all?.block ?? null,
    confirmations: f?.confirmations ?? null, block_time: f?.time ?? null, sender: f?.sender ?? null, recipient: f?.target ?? null, nonce: f?.nonce ?? null,
    gas_used: f?.gas_used ?? null, gas_price_gwei: f?.gas_price_gwei ?? null, fee: f?.fee ?? null, fee_token: f ? f.symbol : null, burned_fee: f?.burned ?? null,
    chain_found_by_search: !!found, alibi: v!.alibi });
};
app.get("/transfer", c => transferAnswer(c, k => c.req.query(k)));
app.post("/transfer", async c => { const b = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>; return transferAnswer(c, k => { const v = b[k] ?? c.req.query(k); return typeof v === "string" ? v : v == null ? undefined : String(v); }); });
// The first question on a chain would otherwise wait for its controls to be read from old blocks. They are read ahead for the
// main chains and read again every 9 minutes, so they never pass the 10 minutes they are kept for.
if (process.env.NODE_ENV !== "test") { const warm = () => { for (const ch of ["ethereum", "base", "arbitrum", "optimism", "polygon", "bnb"]) { const C = TX_CHAINS[ch];
  transferCheck(ch, (C.history ?? C.rpc)[0]).plant({ hash: "0x" + "0".repeat(64), to: "x", amount: "1" }, 3, Date.now()).catch(() => undefined); } };
  setTimeout(warm, 5000).unref(); setInterval(warm, 540_000).unref(); }
// IP reputation: IPsum, Spamhaus DROP (by range), blocklist.de (attacks in the last 48 hours) and the Tor exit list, each named in the answer.
// Owner, AS number and country come from iptoasn.com, as context only. DROP is downloaded once a day; the others every 6 hours.
if (process.env.NODE_ENV !== "test") {
  const go = () => refreshDrop().then(bad => bad.length && console.log("DROP kept:", bad.join("; "))); go(); setInterval(go, 24 * 3600_000).unref();
  const six = () => Promise.all([refreshOwners(), refreshAttacks()]).then(r => { const bad = r.flat(); if (bad.length) console.log("ip lists kept:", bad.join("; ")); });
  six(); setInterval(six, 6 * 3600_000).unref();
}
const ipc = ipCheck();
const IP_KEYS = ["ip", "address", "ip_address", "ipAddress", "ipaddress", "ip_addr", "addr", "host", "target", "indicator", "query", "q", "value", "input", "question", "text", "prompt"];
async function ipAnswer(c: Context, get: (k: string) => string | undefined) {
  const { ip, raw } = ipFrom(IP_KEYS.map(get));
  if (!raw) throw new Error("ip is missing");
  if (!ip) throw new Error(`${raw.slice(0, 100)} holds no IPv4 or IPv6 address`);
  const read = ["IPsum (count of public blocklists)", "Spamhaus DROP (matched by range)", "blocklist.de (attacks reported in the last 48 hours)", "Tor Project exit list"];
  const o = ownerOf(ip), routed = o && o.asn !== 0;
  const who = !owners.fetched ? "Its owner could not be looked up: the iptoasn table is not loaded." : !o || !routed ? "No network announces this address on the internet right now (iptoasn shows it as not routed)."
    : `It belongs to AS${o.asn} ${o.name}${o.country ? `, registered in ${o.country}` : ""}, range ${o.range}.`;
  const ctx = { asn: routed ? o!.asn : null, as_name: routed ? o!.name : null, country: routed ? o!.country : null, network: o ? o.range : null };
  const none = (why: string, extra: Record<string, unknown> = {}) => c.json({ ip, reputation: null, risk_score: null, malicious: null, is_tor_exit: null, listings: null, ...ctx, lists_checked: read, status: "cannot_clear", summary: why, ...extra });
  if (isPrivate(ip)) return none(`${ip} is a private or reserved address, used inside local networks. Public blocklists do not cover it, so its reputation cannot be judged from them.`);
  const v = await withAlibi(ipc, ip);
  if (v.status === "cannot_clear") return none(`Could not check ${ip}: ${v.why} ${who}`, { alibi: v.alibi });
  const strong = v.hits.filter(h => h.weight === "strong"), tor = v.hits.some(h => h.source === "Tor exit list"), d = inDrop(ip), n = THREAT.ipsum.get(ip) ?? 0, seen = attacks.byIp.get(ip) ?? [];
  const reputation = strong.length ? "malicious" : v.hits.length ? "suspicious" : "clean";
  const score = d ? 95 : strong.length >= 2 ? 90 : strong.length ? 85 : n ? 50 : tor ? 40 : 5, level = score >= 80 ? "high" : score >= 40 ? "medium" : "low";
  const v6 = isIP(ip) === 6, lead = v6 ? read.slice(1, 2) : read;
  const BRUTE = new Set(["ssh", "imap", "ftp", "sip", "bruteforcelogin", "mail", "apache", "strongips"]), brute = seen.filter(k => BRUTE.has(k));
  const botnet = [d && `inside ${d.cidr}, a network Spamhaus DROP lists as run by or hijacked for criminals (${d.sbl})`, seen.includes("bots") && "reported to blocklist.de in the last 48 hours as a spam bot"].filter(Boolean) as string[];
  const parts = [`Risk score: ${score} out of 100 (${level}).`,
    `Botnet associations: ${botnet.length ? botnet.join("; ") : v6 ? "none in Spamhaus DROP" : "none in Spamhaus DROP or blocklist.de's bot list"}.`,
    `Brute-force history: ${brute.length ? `reported to blocklist.de in the last 48 hours for ${describeAttacks(brute).join(", ")}` : v6 ? "not checked: blocklist.de holds IPv4 addresses only" : "no reports to blocklist.de in the last 48 hours"}.`,
    n ? `IPsum: on ${n} public blocklist${n === 1 ? "" : "s"}.` : "", tor ? "It is a Tor exit node, so its traffic may come from anyone." : ""].filter(Boolean).join(" ");
  const summary = v.status === "found"
    ? `${ip} is ${reputation}. ${parts} ${who} ${reputation === "malicious" ? "Block it, or at least challenge and log its traffic." : "Treat it with care: a Tor exit or a single report is not proof of abuse by whoever uses it now."}`
    : `${ip} looks clean: it is on none of the ${lead.length} lists read (${lead.join("; ")}). ${parts} ${who} ${v6 ? "IPsum, blocklist.de and the Tor list hold IPv4 addresses only, so for IPv6 only DROP was read. " : ""}Clean means no public report of abuse, not proof that the address is safe. ${v.why}`;
  return c.json({ ip, reputation, risk_score: score, risk_level: level, malicious: reputation === "malicious", is_tor_exit: tor, listings: v.hits.map(h => `${h.source}: ${h.detail}`), ...ctx,
    botnet_associations: botnet, brute_force_history: brute.length ? describeAttacks(brute) : [], attack_types: seen.length ? describeAttacks(seen) : [], in_drop: d ? d.cidr : null, ipsum_count: n, details: v.hits, lists_checked: read, status: v.status, summary, alibi: v.alibi });
}
app.get("/ip", c => ipAnswer(c, k => c.req.query(k)));
app.post("/ip", async c => { const b = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>; return ipAnswer(c, k => { const v = b[k] ?? c.req.query(k); return typeof v === "string" ? v : v == null ? undefined : String(v); }); });
mountConsole(app);
app.onError((e, c) => c.json({ status: "bad_request", summary: e instanceof z.ZodError ? e.issues[0].message : e.message }, 400));
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8787) });
