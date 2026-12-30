import { type Check, rng } from "../alibi.js";
/** Two registers. Norway's Brreg holds every Norwegian entity, so a name it does not hold is not registered there.
 *  GLEIF holds only entities with a Legal Entity Identifier (LEI), so a name it does not hold may still be registered elsewhere. */
export type Company = { legal_name: string; registration_id: string; active: boolean; jurisdiction: string; registered_address: string; incorporated: string | null; register: string; detail: string };
export type Where = { country: string; region: string | null; label: string };

// Country names in English, from the runtime's own region names, plus common short forms. US states map to GLEIF's "US-XX".
const REGIONS = new Intl.DisplayNames(["en"], { type: "region" });
const COUNTRY = new Map<string, string>();
// Old and alias codes (DD for East Germany, UK for GB) become today's code.
const canon = (code: string) => { try { return Intl.getCanonicalLocales(`und-${code}`)[0].split("-")[1]; } catch { return code; } };
for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) { const code = String.fromCharCode(a, b); try { const n = REGIONS.of(code); if (n && n !== code && canon(code) === code && !["EU", "UN", "EZ", "QO"].includes(code)) COUNTRY.set(n.toLowerCase(), code); } catch { /* not a region */ } }
for (const [k, v] of Object.entries({ usa: "US", "u.s.": "US", "u.s.a.": "US", america: "US", "united states of america": "US", uk: "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB", britain: "GB", holland: "NL", "south korea": "KR", korea: "KR", russia: "RU", uae: "AE", czechia: "CZ", "czech republic": "CZ", "hong kong": "HK", deutschland: "DE", norge: "NO", "the netherlands": "NL" })) COUNTRY.set(k, v);
const STATES: Record<string, string> = { alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "district of columbia": "DC" };
export function whereOf(s: string): Where | null {
  const t = s.trim().toLowerCase().replace(/\s+/g, " ").replace(/^the /, ""); if (!t) return null;
  const st = t.replace(/^(us|usa|united states)[-, ]+/, "").replace(/,? (us|usa|united states)$/, "");
  if (STATES[st]) return { country: "US", region: `US-${STATES[st]}`, label: `${st.replace(/\b\w/g, x => x.toUpperCase())}, United States` };
  const m = t.match(/^us-([a-z]{2})$/); if (m && Object.values(STATES).includes(m[1].toUpperCase())) return { country: "US", region: `US-${m[1].toUpperCase()}`, label: `US-${m[1].toUpperCase()}` };
  if (/^[a-z]{2}$/.test(t) && REGIONS.of(t.toUpperCase()) !== t.toUpperCase()) { const c = canon(t.toUpperCase()); return { country: c, region: null, label: REGIONS.of(c)! }; }
  const c = COUNTRY.get(t); return c ? { country: c, region: null, label: REGIONS.of(c)! } : null;
}

/** Names compared without case, accents, punctuation, and with legal forms in one spelling: "Siemens Aktiengesellschaft" = "SIEMENS AG". */
const FORMS: [RegExp, string][] = [[/\baktiengesellschaft\b/g, "ag"], [/\bgesellschaft mit beschrankter haftung\b/g, "gmbh"], [/\bincorporated\b/g, "inc"], [/\bcorporation\b/g, "corp"],
  [/\blimited\b/g, "ltd"], [/\bcompany\b/g, "co"], [/\bpublic ltd co\b/g, "plc"], [/\bsocietas europaea\b/g, "se"], [/\ballmennaksjeselskap\b/g, "asa"], [/\baksjeselskap\b/g, "as"],
  [/\bsociete anonyme\b/g, "sa"], [/\bnaamloze vennootschap\b/g, "nv"], [/\bbesloten vennootschap\b/g, "bv"], [/\blimited liability company\b/g, "llc"]];
const LONG: [RegExp, string][] = [[/\bAG$/i, "Aktiengesellschaft"], [/\bInc\.?$/i, "Incorporated"], [/\bCorp\.?$/i, "Corporation"], [/\bLtd\.?$/i, "Limited"], [/\bGmbH$/i, "Gesellschaft mit beschränkter Haftung"], [/\bPLC$/i, "Public Limited Company"], [/\bCo\.?$/i, "Company"]];
export const longForm = (q: string) => { for (const [re, to] of LONG) if (re.test(q.trim())) return q.trim().replace(re, to); return q.trim(); };
export function nameKey(s: string): string { let t = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  for (const [re, to] of FORMS) t = t.replace(re, to); return t.replace(/\b(the)\b/g, "").replace(/\s+/g, " ").trim(); }

const get = async (u: string, ms = 3000) => { const r = await fetch(u, { headers: { accept: "application/json", "user-agent": process.env.CONTACT_UA ?? "Alibi" }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${new URL(u).host} answered HTTP ${r.status}`); return r.json() as Promise<any>; };

// --- Brreg (Norway). Active means not deleted, not bankrupt and not being wound up.
function brregCompany(e: any): Company { const a = e.forretningsadresse ?? e.postadresse ?? {}, gone = !!e.slettedato || e.konkurs || e.underAvvikling || e.underTvangsavviklingEllerTvangsopplosning;
  return { legal_name: e.navn, registration_id: e.organisasjonsnummer, active: !gone, jurisdiction: "NO", registered_address: [...(a.adresse ?? []), [a.postnummer, a.poststed].filter(Boolean).join(" "), "Norway"].filter(Boolean).join(", "),
    incorporated: e.stiftelsesdato ?? e.registreringsdatoEnhetsregisteret ?? null, register: "Brønnøysund Register Centre (Enhetsregisteret)",
    detail: e.slettedato ? `deleted on ${e.slettedato}` : e.konkurs ? "bankrupt" : e.underAvvikling ? "being wound up" : "registered and not being wound up" }; }
async function brreg(q: string): Promise<Company[]> {
  if (/^\d{9}$/.test(q.replace(/\s/g, ""))) { const id = q.replace(/\s/g, ""); const r = await fetch(`https://data.brreg.no/enhetsregisteret/api/enheter/${id}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(3000) });
    if (r.status === 404 || r.status === 410) return []; if (!r.ok) throw new Error(`data.brreg.no answered HTTP ${r.status}`); return [brregCompany(await r.json())]; }
  const d = await get(`https://data.brreg.no/enhetsregisteret/api/enheter?navn=${encodeURIComponent(q)}&size=50`);
  if (!d.page) throw new Error("data.brreg.no answered without a page count");
  const k = nameKey(q); return (d._embedded?.enheter ?? []).filter((e: any) => nameKey(e.navn) === k).map(brregCompany); }

// --- GLEIF. Active means the entity is ACTIVE; a lapsed LEI registration is reported but does not make the company inactive.
function gleifCompany(r: any): Company { const a = r.attributes, e = a.entity, ad = e.legalAddress;
  return { legal_name: e.legalName.name, registration_id: r.id, active: e.status === "ACTIVE", jurisdiction: e.jurisdiction ?? ad.country,
    registered_address: [...(ad.addressLines ?? []), [ad.postalCode, ad.city].filter(Boolean).join(" "), ad.region, ad.country].filter(Boolean).join(", "),
    incorporated: e.creationDate?.slice(0, 10) ?? null, register: "GLEIF (Global Legal Entity Identifier Foundation)",
    detail: `entity ${String(e.status).toLowerCase()}, LEI registration ${String(a.registration.status).toLowerCase()}${e.registeredAs ? `, local number ${e.registeredAs}` : ""}` }; }
async function gleif(q: string, w: Where): Promise<Company[]> {
  if (/^[A-Z0-9]{18}\d{2}$/i.test(q.trim())) { const r = await fetch(`https://api.gleif.org/api/v1/lei-records/${q.trim().toUpperCase()}`, { headers: { accept: "application/vnd.api+json" }, signal: AbortSignal.timeout(3000) });
    if (r.status === 404) return []; if (!r.ok) throw new Error(`api.gleif.org answered HTTP ${r.status}`); return [gleifCompany((await r.json()).data)]; }
  // GLEIF stores legal forms either way ("Siemens Aktiengesellschaft", "Apple Inc."), so the short and the long form are both asked.
  const long = longForm(q), ds = await Promise.all([q, ...(long !== q ? [long] : [])].map(x => get(`https://api.gleif.org/api/v1/lei-records?filter[entity.names]=${encodeURIComponent(x)}&filter[entity.legalAddress.country]=${w.country}&page[size]=50`)));
  if (ds.some(d => !d.meta?.pagination)) throw new Error("api.gleif.org answered without a result count");
  const seen = new Set<string>(), data = ds.flatMap(d => d.data ?? []).filter((r: any) => !seen.has(r.id) && seen.add(r.id));
  const k = nameKey(q), all = data.filter((r: any) => nameKey(r.attributes.entity.legalName.name) === k || [...(r.attributes.entity.otherNames ?? []), ...(r.attributes.entity.transliteratedOtherNames ?? [])].some((o: any) => nameKey(o.name) === k)).map(gleifCompany);
  // A state given (such as Delaware) narrows to companies formed there when any are.
  const here = w.region ? all.filter((c: Company) => c.jurisdiction === w.region) : all; return (here.length ? here : all).sort((a: Company, b: Company) => Number(b.active) - Number(a.active)); }

export const registerOf = (w: Where) => w.country === "NO" ? "brreg" : "gleif";
/** Controls: 3 active companies picked from the same register and country at question time, looked up by their exact legal names. */
export function registryCheck(w: Where): Check<string, Company> {
  const norway = registerOf(w) === "brreg";
  return { source: norway ? "Brønnøysund Register Centre, data.brreg.no (NLOD 2.0)" : `GLEIF LEI records for ${w.label}, api.gleif.org (CC0)`,
    asOf: async () => new Date().toISOString().slice(0, 10),
    lookup: q => norway ? brreg(q) : gleif(q, w),
    async plant(q, n, seed) { const r = rng(seed), page = Math.floor(r() * 10);
      const pick = async (p: number): Promise<string[]> => norway ? ((await get(`https://data.brreg.no/enhetsregisteret/api/enheter?organisasjonsform=AS&konkurs=false&underAvvikling=false&size=20&page=${p}`))._embedded?.enheter ?? []).map((e: any) => e.navn)
        : ((await get(`https://api.gleif.org/api/v1/lei-records?filter[entity.legalAddress.country]=${w.country}&filter[entity.status]=ACTIVE&filter[registration.status]=ISSUED&page[size]=20&page[number]=${p + 1}`)).data ?? []).map((x: any) => x.attributes.entity.legalName.name);
      // A small country may have fewer pages: then the first page is used.
      let names = await pick(page); if (names.length < n + 1 && page > 0) names = await pick(0);
      return names.filter(x => nameKey(x) !== nameKey(q)).sort(() => r() - 0.5).slice(0, n); },
    async dud(_q, seed) { const r = rng(seed), w1 = ["Quillfern", "Varnholt", "Ostrevane", "Pellmoor", "Brackenwyn", "Tessaline"], w2 = ["Lumber", "Optics", "Freight", "Ceramics", "Textiles", "Audio"];
      return `${w1[Math.floor(r() * w1.length)]} ${w2[Math.floor(r() * w2.length)]} ${norway ? "AS" : "Holdings Ltd"} ${100 + Math.floor(r() * 900)}`; } };
}
