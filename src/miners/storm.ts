import { type Check, rng } from "../alibi.js";

const UA = () => ({ "user-agent": process.env.CONTACT_UA ?? "Alibi https://github.com/linoxbt/Alibi", accept: "application/geo+json, application/json" });
async function get<T>(url: string, ms = 6000): Promise<{ status: number; body: T | null; expires: number }> {
  const r = await fetch(url, { headers: UA(), signal: AbortSignal.timeout(ms) });
  if (r.status >= 500 || r.status === 429 || r.status === 403) throw new Error(`${new URL(url).host} answered HTTP ${r.status}`);
  const exp = Date.parse(r.headers.get("expires") ?? ""), body = r.ok ? await r.json() as T : null;
  return { status: r.status, body, expires: Number.isFinite(exp) ? exp : Date.now() + 15 * 60e3 };
}

// Nominatim asks for at most one request a second and for results to be kept. Places are kept for a day.
export type Place = { name: string; lat: number; lon: number; country: string };
const places = new Map<string, { p: Place | null; at: number }>(); let lastGeo = Promise.resolve(0);
export async function geocode(q: string): Promise<Place | null> {
  const k = q.trim().toLowerCase(), hit = places.get(k); if (hit && Date.now() - hit.at < 864e5) return hit.p;
  const turn = lastGeo.then(async t => { const w = t + 1100 - Date.now(); if (w > 0) await new Promise(r => setTimeout(r, w)); return Date.now(); }); lastGeo = turn.catch(() => Date.now()); await turn;
  // Towns, cities, regions and countries first, so a name does not land on a building or a street; anything else only if none match.
  const ask = async (extra: Record<string, string>) => { const r = await get<{ lat: string; lon: string; display_name: string; address?: { country_code?: string } }[]>(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "jsonv2", limit: "1", addressdetails: "1", ...extra })}`);
    if (r.status !== 200 || !r.body) throw new Error(`Nominatim answered HTTP ${r.status}`); return r.body; };
  let found = await ask({ featureType: "settlement" });
  if (!found.length) { await new Promise(r => setTimeout(r, 1100)); found = await ask({}); }
  const f = found[0], p = f ? { name: f.display_name, lat: Number(f.lat), lon: Number(f.lon), country: (f.address?.country_code ?? "").toUpperCase() } : null;
  places.set(k, { p, at: Date.now() }); return p;
}

/** Words in an alert's event name that make it a storm or weather-disruption alert. Heat, air quality and fire alerts are left out. */
const STORM_WORDS = /storm|wind|gale|hurricane|tropical|typhoon|tornado|thunder|blizzard|squall|flood|snow|winter|freezing rain|freezing spray|ice storm|high surf|tsunami|dust storm|sleet|lake effect|seas/i, COLD = /wind chill|cold|frost|heat|air quality|fire|red flag/i;
export const STORMY = { test: (e: string) => STORM_WORDS.test(e) && !COLD.test(e) };
const STATES = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR GU AS VI MP".split(" "));
export type Alert = { id: string; event: string; severity: string; headline: string; onset: string | null; ends: string | null; zones: string[] };

/** US only. The question is a list of NWS zone codes (the place's forecast zone and county). One lookup asks NWS for the storm alerts active in them.
 *  Controls are zone codes named by storm alerts active right now; the dud is the same state's unused codes 999, which NWS answers with an empty list. */
export function alertCheck(): Check<string[], Alert> {
  let active: Promise<Alert[]> | null = null;
  const all = () => active ??= get<{ features: { properties: Record<string, any> }[] }>("https://api.weather.gov/alerts/active?status=actual&message_type=alert").then(r => {
    if (!r.body) throw new Error(`NWS answered HTTP ${r.status}`);
    return r.body.features.map(f => f.properties).filter(p => STORMY.test(p.event)).map(p => ({ id: p.id, event: p.event, severity: p.severity, headline: p.headline ?? p.event, onset: p.onset ?? null, ends: p.ends ?? p.expires ?? null, zones: p.geocode?.UGC ?? [] })); });
  return { source: "US National Weather Service active alerts", asOf: async () => new Date().toISOString().slice(0, 16) + "Z",
    async lookup(zones) {
      const r = await get<{ features: { properties: Record<string, any> }[] }>(`https://api.weather.gov/alerts/active?zone=${zones.join(",")}`);
      if (!r.body) throw new Error(`NWS answered HTTP ${r.status} for zones ${zones.join(",")}`);
      return r.body.features.map(f => f.properties).filter(p => STORMY.test(p.event) && p.status === "Actual")
        .map(p => ({ id: p.id, event: p.event, severity: p.severity, headline: p.headline ?? p.event, onset: p.onset ?? null, ends: p.ends ?? p.expires ?? null, zones: p.geocode?.UGC ?? [] })); },
    async plant(q, n, seed) {
      const r = rng(seed), mine = new Set(q), land = (z: string) => /^[A-Z]{2}[CZ]\d{3}$/.test(z) && STATES.has(z.slice(0, 2));
      const pool = (await all()).map(a => ({ ...a, zones: a.zones.filter(land) })).filter(a => a.zones.length && !a.zones.some((z: string) => mine.has(z)));
      const out: string[][] = []; while (out.length < n && pool.length) { const a = pool.splice(Math.floor(r() * pool.length), 1)[0], z = a.zones[Math.floor(r() * a.zones.length)];
        if (!out.some(o => o.includes(z))) out.push(q.length > 1 ? [z, z.slice(0, 2) + (z[2] === "Z" ? "C" : "Z") + "999"] : [z]); }
      return out; },
    async dud(q) { return q.map(z => z.slice(0, 3) + "999"); } };
}

export type Step = { time: string; hours: number; gust_kmh: number | null; wind_kmh: number | null; precip_mm: number | null };
export type FQ = { lat: number; lon: number; from: number; to: number };
const forecasts = new Map<string, { at: Promise<Step[]>; until: number }>();
/** MET Norway's forecast for a point, kept until its Expires header. Each step carries the precipitation of the hour or six hours that follow it. */
export function metSteps(lat: number, lon: number): Promise<Step[]> {
  const k = `${lat.toFixed(2)},${lon.toFixed(2)}`, c = forecasts.get(k); if (c && Date.now() < c.until) return c.at;
  const at = get<{ properties: { timeseries: { time: string; data: Record<string, any> }[] } }>(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`).then(r => {
    if (r.status === 400 || r.status === 422) return [];
    if (!r.body) throw new Error(`MET Norway answered HTTP ${r.status}`);
    forecasts.set(k, { at, until: r.expires });
    return r.body.properties.timeseries.map(t => { const d = t.data, i = d.instant.details, h = d.next_1_hours ? 1 : d.next_6_hours ? 6 : 0;
      return { time: t.time, hours: h, gust_kmh: i.wind_speed_of_gust != null ? i.wind_speed_of_gust * 3.6 : null, wind_kmh: i.wind_speed != null ? i.wind_speed * 3.6 : null,
        precip_mm: (d.next_1_hours ?? d.next_6_hours)?.details?.precipitation_amount ?? null }; }); });
  forecasts.set(k, { at, until: Date.now() + 60e3 }); at.catch(() => forecasts.delete(k)); return at;
}

/** Forecast check. The question is a point and a window in hours from now. One lookup returns the forecast steps that fall in the window.
 *  Controls are three points near the question with the same window, which must return steps. The dud is the same point 400 to 420 hours ahead,
 *  past the end of every forecast, which must return none. A forecast that cannot be read is never taken as calm weather. */
export function forecastCheck(now = () => Date.now()): Check<FQ, Step> {
  return { source: "MET Norway locationforecast 2.0", asOf: async () => new Date(now()).toISOString().slice(0, 13) + ":00Z",
    async lookup(q) { const t0 = now() + q.from * 36e5 - 36e5, t1 = now() + q.to * 36e5;
      return (await metSteps(q.lat, q.lon)).filter(s => { const t = Date.parse(s.time); return t >= t0 && t < t1; }); },
    async plant(q, n, seed) { const r = rng(seed);
      return Array.from({ length: n }, () => ({ lat: Math.max(-80, Math.min(80, q.lat + (r() - 0.5) * 4)), lon: ((q.lon + (r() - 0.5) * 4 + 540) % 360) - 180, from: q.from, to: q.to })); },
    async dud(q) { return { lat: q.lat, lon: q.lon, from: 400, to: 420 }; } };
}

/** NWS grid forecast for a US point: peak gust and total rain in the window. Values are hourly or longer blocks given as "start/PTnH". */
export async function nwsGrid(gridUrl: string, from: number, to: number): Promise<{ gust: number | null; wind: number | null; precip: number | null }> {
  const r = await get<{ properties: Record<string, { uom: string; values: { validTime: string; value: number | null }[] }> }>(gridUrl, 7000);
  if (!r.body) throw new Error(`NWS grid answered HTTP ${r.status}`);
  const t0 = Date.now() + from * 36e5 - 36e5, t1 = Date.now() + to * 36e5;
  const inWin = (v: { validTime: string }) => { const [s, d] = v.validTime.split("/"), a = Date.parse(s), h = Number(d.match(/(\d+)H/)?.[1] ?? 0) + 24 * Number(d.match(/(\d+)D/)?.[1] ?? 0); return a < t1 && a + h * 36e5 > t0; };
  const max = (k: string) => { const xs = (r.body!.properties[k]?.values ?? []).filter(inWin).map(v => v.value).filter((x): x is number => x != null); return xs.length ? Math.max(...xs) : null; };
  const sum = (k: string) => { const xs = (r.body!.properties[k]?.values ?? []).filter(inWin).map(v => v.value).filter((x): x is number => x != null); return xs.length ? xs.reduce((a, b) => a + b, 0) : null; };
  return { gust: max("windGust"), wind: max("windSpeed"), precip: sum("quantitativePrecipitation") };
}

export const LEVELS = [[0.3, "LOW"], [0.55, "MODERATE"], [0.8, "HIGH"], [Infinity, "SEVERE"]] as const;
export const levelOf = (s: number) => LEVELS.find(([t]) => s < t)![1];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
/** Forecast part of the score: gusts from 40 km/h (0) to 120 km/h (1), or sustained wind from 30 to 100 km/h when no gust is given,
 *  and rain from 10 mm to 70 mm a day. The forecast alone tops out at 0.79 (HIGH); SEVERE needs an official alert. */
export function forecastScore(gust: number | null, wind: number | null, precip: number | null, hours: number): number {
  const w = gust != null ? (gust - 40) / 80 : wind != null ? (wind - 30) / 70 : 0, p = precip != null ? (precip * 24 / Math.max(hours, 6) - 10) / 60 : 0;
  return Math.min(0.79, Math.round(Math.max(0.02, clamp(w), clamp(p)) * 1000) / 1000);
}
export const SEVERITY: Record<string, number> = { Extreme: 0.95, Severe: 0.82, Moderate: 0.6, Minor: 0.4, Unknown: 0.4 };
export const alertScore = (a: Alert) => /hurricane|typhoon|tornado warning|tsunami warning|blizzard warning/i.test(a.event) ? Math.max(0.9, SEVERITY[a.severity] ?? 0.4) : SEVERITY[a.severity] ?? 0.4;
