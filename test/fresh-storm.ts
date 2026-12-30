// 20 inputs not used while building alibi-storm, picked live: 8 US counties under a storm alert right now (from NWS's own list, read
// separately from the miner), 8 places with no storm alert (US cities whose point NWS says is quiet, and cities outside the US, graded
// from the forecast alone), and 4 odd inputs.   BASE=http://localhost:8787 npx tsx test/fresh-storm.ts
import { STORMY } from "../src/miners/storm.js";
const BASE = process.env.BASE ?? "http://localhost:8787", ua = { "user-agent": process.env.CONTACT_UA ?? "Alibi https://github.com/linoxbt/Alibi" };
const pick = <T>(xs: T[], k: number) => [...xs].sort(() => Math.random() - 0.5).slice(0, k);
const all = (await (await fetch("https://api.weather.gov/alerts/active?status=actual&message_type=alert", { headers: ua })).json() as any).features.map((f: any) => f.properties).filter((p: any) => STORMY.test(p.event));
// County alerts name their counties as "Name, ST"; the miner is asked for "Name County, ST".
const counties = [...new Set(all.filter((p: any) => (p.geocode?.UGC ?? []).some((z: string) => /^[A-Z]{2}C\d{3}$/.test(z))).flatMap((p: any) => p.areaDesc.split(";").map((s: string) => s.trim())).filter((s: string) => /^[A-Za-z .'-]+, [A-Z]{2}$/.test(s) && !/AK$|HI$/.test(s)))] as string[];
const hot = pick(counties, 8).map(s => s.replace(/, ([A-Z]{2})$/, " County, $1"));
const usCities = ["Denver, CO", "Atlanta, GA", "Dallas, TX", "Minneapolis, MN", "Kansas City, MO", "Salt Lake City, UT", "Albuquerque, NM", "Omaha, NE", "Louisville, KY", "Columbus, OH", "Tucson, AZ", "Raleigh, NC"];
const quiet: string[] = []; for (const c of pick(usCities, usCities.length)) { if (quiet.length >= 4) break;
  const g = (await (await fetch(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: c, format: "jsonv2", limit: "1" })}`, { headers: ua })).json() as any[])[0]; await new Promise(r => setTimeout(r, 1200));
  const a = (await (await fetch(`https://api.weather.gov/alerts/active?point=${Number(g.lat).toFixed(4)},${Number(g.lon).toFixed(4)}`, { headers: ua })).json() as any).features.filter((f: any) => STORMY.test(f.properties.event));
  if (!a.length) quiet.push(c); }
const abroad = pick(["Nairobi", "Madrid, Spain", "Hanoi", "Buenos Aires", "Toronto", "Mumbai", "Reykjavik", "Auckland"], 4);
type Case = { location: string; hours?: string; want: "alert" | "quiet" | "abroad" | "cannot" | "bad"; note: string };
const cases: Case[] = [
  ...hot.map(l => ({ location: l, want: "alert" as const, note: "US county under an NWS storm alert" })),
  ...quiet.map(l => ({ location: l, want: "quiet" as const, note: "US city with no storm alert at its point" })),
  ...abroad.map(l => ({ location: l, want: "abroad" as const, note: "city outside the US, forecast only" })),
  { location: quiet[0].toLowerCase(), hours: "240", want: "quiet", note: "odd: lower case, longest window" },
  { location: "  tokyo  ", hours: "6", want: "abroad", note: "odd: spaces around it, 6 hours" },
  { location: "Zqxvbn Fjordplatz Nowhere", want: "cannot", note: "odd: a place that does not exist" },
  { location: "Chicago, IL", hours: "0", want: "bad", note: "odd: window of 0 hours, must answer 400" },
];
let right = 0, missedAlert = 0; const ms: number[] = [];
for (const c of cases) {
  const t = Date.now(), r = await fetch(`${BASE}/storm?${new URLSearchParams({ location: c.location, ...(c.hours ? { window_hours: c.hours } : {}) })}`), b = await r.json() as Record<string, any>; ms.push(Date.now() - t);
  const ok = c.want === "bad" ? r.status === 400 : r.status === 200 && (c.want === "alert" ? b.status === "found" && b.alerts?.length > 0 && b.risk_level !== "LOW"
    : c.want === "quiet" ? b.status === "clear" && typeof b.risk_score === "number" : c.want === "abroad" ? b.status === "found" && typeof b.risk_score === "number" && /forecast alone/.test(b.summary) : b.status === "cannot_clear" && b.risk_score === null);
  if (c.want === "alert" && b.status === "clear") missedAlert++; if (ok) right++;
  console.log(`${ok ? "ok  " : "MISS"} HTTP ${r.status} ${String(b.status).padEnd(12)} ${String(b.risk_level).padEnd(8)} ${c.note.padEnd(40)} ${c.location.padEnd(26)} | ${String(b.summary).slice(0, 150)}`);
}
ms.sort((a, b) => a - b);
console.log(`\n${right} of ${cases.length} right. Places under an alert graded as quiet: ${missedAlert}. Slowest reply ${ms.at(-1)} ms, 95th percentile ${ms[Math.ceil(ms.length * 0.95) - 1]} ms.`);
process.exit(right >= 18 && missedAlert === 0 ? 0 : 1);
