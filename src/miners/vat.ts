import { type Check, rng } from "../alibi.js";
import { nameKey } from "./registry.js";
/** VAT numbers for the two countries whose registers publish VAT registration as open data: Finland (PRH, from the Tax
 *  Administration's VAT register) and Norway (Brreg, the VAT register). VIES is not read: its terms forbid passing its answers on.
 *  The lookup takes the number exactly as it was written and parses it itself, so the controls test the parsing too. */
export type VatHit = { country: "FI" | "NO"; vat_number: string; business_id: string; registered_name: string; names: string[];
  registered_address: string | null; vat_registered: boolean; vat_since: string | null; active: boolean; register: string };
export type Parsed = { country: "FI" | "NO"; id: string; check_ok: boolean };

const digitsOf = (s: string) => s.replace(/\D/g, "");
/** Finnish business ID (Y-tunnus): 7 digits and a check digit. Weights 7 9 10 5 8 4 2, mod 11; a remainder of 1 is never issued. */
export function fiCheck(seven: string): number | null { const r = [7, 9, 10, 5, 8, 4, 2].reduce((s, w, i) => s + w * +seven[i], 0) % 11; return r === 1 ? null : r === 0 ? 0 : 11 - r; }
/** Norwegian organisation number: 8 digits and a check digit. Weights 3 2 7 6 5 4 3 2, mod 11; a remainder of 1 is never issued. */
export function noCheck(eight: string): number | null { const r = [3, 2, 7, 6, 5, 4, 3, 2].reduce((s, w, i) => s + w * +eight[i], 0) % 11; return r === 1 ? null : r === 0 ? 0 : 11 - r; }

/** Reads FI01120389, FI 0112038-9, 0112038-9, NO923609016MVA, NO 923 609 016 MVA, 923609016 MVA. Other countries: null. */
export function parseVat(raw: string): Parsed | null {
  const t = raw.trim().toUpperCase().replace(/^(VAT|ALV|MVA|ORG\.?\s*NR\.?|Y-TUNNUS)[\s.:#-]*/, "");
  const cc = t.match(/^([A-Z]{2})[\s.-]*\d/)?.[1], d = digitsOf(t);
  const fi = (cc === "FI" && d.length === 8) || (!cc && /^\d{7}-\d$/.test(t.replace(/\s/g, "")));
  const no = (cc === "NO" && d.length === 9) || (!cc && d.length === 9 && /MVA$/.test(t));
  if (fi) { const c = fiCheck(d.slice(0, 7)); return { country: "FI", id: `${d.slice(0, 7)}-${d[7]}`, check_ok: c !== null && c === +d[7] }; }
  if (no) { const c = noCheck(d.slice(0, 8)); return { country: "NO", id: d, check_ok: c !== null && c === +d[8] }; }
  return null;
}
/** The country a VAT number names, if any: "DE" for DE811115368. */
export const countryOf = (raw: string) => raw.trim().toUpperCase().replace(/^(VAT|ALV|MVA)[\s.:#-]*/, "").match(/^([A-Z]{2})[\s.-]*\d/)?.[1] ?? null;

const get = async (u: string, ms = 3500) => { const r = await fetch(u, { headers: { accept: "application/json", "user-agent": process.env.CONTACT_UA ?? "Alibi" }, signal: AbortSignal.timeout(ms) });
  if (r.status === 404 || r.status === 410) return null; if (!r.ok) throw new Error(`${new URL(u).host} answered HTTP ${r.status}`); return r.json() as Promise<any>; };
const PRH = "https://avoindata.prh.fi/opendata-ytj-api/v3/companies";
/** PRH answers HTTP 429 to bursts, and sends cache-control max-age=3600 on its records. So each record is kept as long as PRH says,
 *  calls are spaced 200 ms apart, and a 429 is retried once after 1.5 s. */
const prhCache = new Map<string, { at: number; ttl: number; data: any }>();
let prhNext = 0;
export async function prhGet(id: string): Promise<any> {
  const c = prhCache.get(id); if (c && Date.now() - c.at < c.ttl) return c.data;
  for (let attempt = 0; ; attempt++) {
    const wait = Math.max(0, prhNext - Date.now()); prhNext = Math.max(prhNext, Date.now()) + 200; if (wait) await new Promise(r => setTimeout(r, wait));
    const r = await fetch(`${PRH}?businessId=${id}`, { headers: { accept: "application/json", "user-agent": process.env.CONTACT_UA ?? "Alibi" }, signal: AbortSignal.timeout(3500) });
    if (r.status === 429 && attempt === 0) { await new Promise(res => setTimeout(res, 1500)); continue; }
    if (!r.ok) throw new Error(`avoindata.prh.fi answered HTTP ${r.status}`);
    const data = await r.json(), age = Number(r.headers.get("cache-control")?.match(/max-age=(\d+)/)?.[1] ?? 0);
    if (!data || !Array.isArray(data.companies)) throw new Error("avoindata.prh.fi answered without a company list");
    if (age > 0) prhCache.set(id, { at: Date.now(), ttl: Math.min(age, 3600) * 1000, data });
    return data;
  }
}
const BRREG = "https://data.brreg.no/enhetsregisteret/api/enheter";

function prhHit(c: any): VatHit {
  const now = (c.names ?? []).filter((n: any) => !n.endDate), main = now.find((n: any) => n.type === "1") ?? now[0] ?? c.names?.[0];
  const vat = (c.registeredEntries ?? []).filter((e: any) => e.register === "6" && !e.endDate);
  const a = (c.addresses ?? []).find((x: any) => x.type === 1) ?? c.addresses?.[0];
  const city = a?.postOffices?.find((p: any) => p.languageCode === "1")?.city ?? a?.postOffices?.[0]?.city;
  const addr = a ? [[a.street, a.buildingNumber, a.entrance, a.apartmentNumber].filter(Boolean).join(" ") || (a.postOfficeBox ? `PL ${a.postOfficeBox}` : ""), [a.postCode, city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : null;
  const id = c.businessId.value as string;
  return { country: "FI", vat_number: `FI${id.replace("-", "")}`, business_id: id, registered_name: main?.name ?? id, names: (c.names ?? []).map((n: any) => n.name),
    registered_address: addr || null, vat_registered: vat.length > 0, vat_since: vat.map((e: any) => e.registrationDate).sort()[0] ?? null,
    active: c.status === "2" && !c.endDate && !(c.companySituations ?? []).length, register: "Finnish Patent and Registration Office (PRH), from the Tax Administration's VAT register" };
}
function brregHit(e: any): VatHit {
  const a = e.forretningsadresse ?? e.postadresse, gone = !!e.slettedato || e.konkurs || e.underAvvikling || e.underTvangsavviklingEllerTvangsopplosning;
  return { country: "NO", vat_number: `NO${e.organisasjonsnummer}MVA`, business_id: e.organisasjonsnummer, registered_name: e.navn, names: [e.navn],
    registered_address: a ? [...(a.adresse ?? []), [a.postnummer, a.poststed].filter(Boolean).join(" "), a.land].filter(Boolean).join(", ") : null,
    vat_registered: !!e.registrertIMvaregisteret, vat_since: e.registreringsdatoMerverdiavgiftsregisteret ?? e.registreringsdatoMerverdiavgiftsregisteretEnhetsregisteret ?? null,
    active: !gone, register: "Brønnøysund Register Centre, the Norwegian VAT register (Merverdiavgiftsregisteret)" };
}

/** Write `digits` into the shape of `raw`: each digit of raw is replaced in order, so spaces, dashes, prefix and suffix stay as written. */
export function inShape(raw: string, digits: string): string { let i = 0; return raw.replace(/\d/g, () => digits[i++] ?? ""); }

type Pool = { at: number; ids: string[] };
const pools: Partial<Record<"FI" | "NO", Pool>> = {};
/** VAT-registered, active entities picked live from the register, kept for up to an hour so the register is not asked for a list on every question. */
async function pool(country: "FI" | "NO", seed: number): Promise<string[]> {
  const p = pools[country]; if (p && Date.now() - p.at < 3_600_000 && p.ids.length >= 10) return p.ids;
  const r = rng(seed); let ids: string[] = [];
  if (country === "FI") {
    const y = 2005 + Math.floor(r() * 18), q = Math.floor(r() * 4), m = (n: number) => String(n).padStart(2, "0");
    const d = await get(`${PRH}?companyForm=OY&registrationDateStart=${y}-${m(q * 3 + 1)}-01&registrationDateEnd=${y}-${m(q * 3 + 1)}-20&page=1`, 6000);
    ids = (d?.companies ?? []).map(prhHit).filter((h: VatHit) => h.vat_registered && h.active).map((h: VatHit) => h.business_id.replace("-", ""));
  } else {
    const d = await get(`${BRREG}?registrertIMvaregisteret=true&konkurs=false&underAvvikling=false&size=100&page=${Math.floor(r() * 90)}`, 6000);
    ids = (d?._embedded?.enheter ?? []).filter((e: any) => !e.slettedato).map((e: any) => e.organisasjonsnummer);
  }
  if (ids.length < 10) throw new Error(`the ${country === "FI" ? "Finnish" : "Norwegian"} register returned only ${ids.length} VAT-registered entities to pick controls from`);
  pools[country] = { at: Date.now(), ids }; return ids;
}

/** One check per question. `seen` keeps the record of every number looked up, so the answer can name a company that is not VAT-registered. */
export function vatCheck(country: "FI" | "NO") {
  const seen = new Map<string, VatHit>();
  const check: Check<string, VatHit> = {
    source: country === "FI" ? "Finnish Patent and Registration Office open data (avoindata.prh.fi), VAT register entries" : "Brønnøysund Register Centre, data.brreg.no (NLOD 2.0), VAT register",
    asOf: async () => new Date().toISOString().slice(0, 10),
    async lookup(raw) {
      const p = parseVat(raw); if (!p || p.country !== country) throw new Error(`${raw} is not a ${country} VAT number`);
      if (!p.check_ok) return [];
      let h: VatHit | null = null;
      if (country === "FI") { const d = await prhGet(p.id); h = d.companies[0] ? prhHit(d.companies[0]) : null; }
      else { const d = await get(`${BRREG}/${p.id}`); h = d ? brregHit(d) : null; }
      if (h) seen.set(p.id, h);
      return h && h.vat_registered && h.active ? [h] : [];
    },
    async plant(raw, n, seed) {
      const ids = await pool(country, seed), r = rng(seed ^ 0x9e3779b9), out = new Set<string>();
      while (out.size < Math.min(n, ids.length)) out.add(ids[Math.floor(r() * ids.length)]);
      return [...out].map(id => inShape(raw, id));
    },
    async dud(raw, seed) {
      // A number whose check digit is wrong cannot be issued, so no register holds it.
      const r = rng(seed ^ 0x2545f491), len = country === "FI" ? 7 : 8, f = country === "FI" ? fiCheck : noCheck;
      for (;;) { const body = Array.from({ length: len }, (_, i) => i === 0 && country === "NO" ? String(8 + Math.floor(r() * 2)) : String(Math.floor(r() * 10))).join(""), c = f(body);
        if (c === null) continue; return inShape(raw, body + String((c + 1 + Math.floor(r() * 9)) % 10)); }
    },
  };
  return { check, seen };
}

/** Legal forms dropped before names are compared: "Nokia" matches "Nokia Oyj", "Equinor" matches "EQUINOR ASA". */
const FORM_WORDS = new Set(["oy", "oyj", "ab", "abp", "ky", "ay", "tmi", "ry", "osk", "as", "asa", "ans", "da", "sa", "nuf", "ltd", "plc", "inc", "corp", "co", "llc", "gmbh", "ag", "bv", "nv", "and", "of"]);
const words = (s: string) => nameKey(s).split(" ").filter(w => w && !FORM_WORDS.has(w));
/** True when every significant word of one name is in the other, for any current or former name the register holds. */
export function nameMatches(vendor: string, names: string[]): boolean {
  const v = words(vendor); if (!v.length) return false;
  return names.some(n => { const k = words(n); if (!k.length) return false;
    const vs = new Set(v), ks = new Set(k); return v.every(w => ks.has(w)) || k.every(w => vs.has(w)) || v.join("") === k.join(""); });
}
