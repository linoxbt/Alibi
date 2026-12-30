// Controls run for alibi-storm against the live services: quiet US zones must clear with 3 of 3 alerted zones caught, forecasts for places
// outside the US must be read with 3 of 3 nearby points answering and the past-the-end dud empty, and broken services must be refused.
//   npx tsx test/run-storm.ts
import { withAlibi } from "../src/alibi.js"; import { alertCheck, forecastCheck } from "../src/miners/storm.js";
const ua = { "user-agent": process.env.CONTACT_UA ?? "Alibi https://github.com/linoxbt/Alibi" };
const pts: [string, number, number][] = [["Topeka KS", 39.0473, -95.6752], ["Boise ID", 43.615, -116.2023], ["Phoenix AZ", 33.4484, -112.074], ["Nashville TN", 36.1627, -86.7816]];
let bad = 0, n = 0;
for (const [name, lat, lon] of pts) { const p = await (await fetch(`https://api.weather.gov/points/${lat},${lon}`, { headers: ua })).json() as any;
  const zones = [p.properties.forecastZone, p.properties.county].map((u: string) => u.split("/").pop()!), v = await withAlibi(alertCheck(), zones); n++;
  const ok = v.status === "found" || (v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored); if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${name.padEnd(14)} ${zones.join(",")} ${v.status} ${v.alibi.caught}/3 dud_ignored=${v.alibi.dud_ignored} controls ${v.alibi.controls.join(" ")} ${v.alibi.ms} ms`); }
for (const [name, lat, lon] of [["Oslo", 59.91, 10.75], ["Lagos", 6.45, 3.39], ["Sydney", -33.87, 151.21], ["Lima", -12.05, -77.04]] as const) {
  const v = await withAlibi(forecastCheck(), { lat, lon, from: 0, to: 24 }); n++; const ok = v.status === "found" && v.alibi.caught === 3 && v.alibi.dud_ignored && v.hits.length >= 20; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${name.padEnd(14)} forecast ${v.status} ${v.hits.length} steps ${v.alibi.caught}/3 dud_ignored=${v.alibi.dud_ignored} ${v.alibi.ms} ms`); }
const real = globalThis.fetch; let refused = 0;
for (const mode of ["503", "throw"]) { globalThis.fetch = (async () => { if (mode === "throw") throw new Error("network down"); return new Response("x", { status: 503 }); }) as typeof fetch;
  const a = await withAlibi(alertCheck(), ["KSZ040", "KSC177"]), f = await withAlibi(forecastCheck(), { lat: 1.11, lon: 2.22, from: 0, to: 24 });
  for (const v of [a, f]) { if (v.status === "cannot_clear") refused++; console.log(`${v.status === "cannot_clear" ? "ok  " : "BAD "} broken (${mode}): ${v.status}`); } }
globalThis.fetch = real;
console.log(`\n${n - bad} of ${n} live checks passed with 3 of 3 controls caught and the harmless control ignored; ${refused} of 4 broken lookups refused`);
process.exit(bad === 0 && refused === 4 ? 0 : 1);
