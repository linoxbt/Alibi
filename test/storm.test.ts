import { expect, test, vi } from "vitest";
import { withAlibi } from "../src/alibi.js";
import { alertCheck, alertScore, forecastCheck, forecastScore, levelOf, STORMY } from "../src/miners/storm.js";

test("storm alerts are told apart from cold, heat and fire alerts", () => {
  for (const e of ["Winter Storm Warning", "High Wind Watch", "Gale Warning", "Flood Advisory", "Tornado Warning", "Hurricane Warning", "Freezing Rain Advisory"]) expect(STORMY.test(e)).toBe(true);
  for (const e of ["Wind Chill Advisory", "Extreme Cold Warning", "Heat Advisory", "Air Quality Alert", "Red Flag Warning", "Frost Advisory", "Rip Current Statement"]) expect(STORMY.test(e)).toBe(false);
});
test("scores follow gusts and rain, the forecast alone never reaches SEVERE, and alerts set the floor", () => {
  expect(forecastScore(30, 20, 0, 24)).toBe(0.02); expect(levelOf(forecastScore(30, 20, 0, 24))).toBe("LOW");
  expect(levelOf(forecastScore(70, null, 0, 24))).toBe("MODERATE"); expect(levelOf(forecastScore(95, null, 0, 24))).toBe("HIGH"); expect(levelOf(forecastScore(200, null, 300, 24))).toBe("HIGH");
  expect(levelOf(forecastScore(null, 60, 0, 24))).toBe("MODERATE");
  expect(levelOf(alertScore({ id: "", event: "Hurricane Warning", severity: "Severe", headline: "", onset: null, ends: null, zones: [] }))).toBe("SEVERE");
  expect(levelOf(alertScore({ id: "", event: "Wind Advisory", severity: "Minor", headline: "", onset: null, ends: null, zones: [] }))).toBe("MODERATE");
});
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
test("alerts: a zone under an alert is found, a quiet zone is cleared only when the alerted zones are caught", async () => {
  const live = [{ properties: { id: "a", event: "Winter Storm Warning", severity: "Severe", status: "Actual", geocode: { UGC: ["MEZ001", "MEZ002", "MEZ003", "MEZ004"] } } },
    { properties: { id: "b", event: "High Wind Warning", severity: "Severe", status: "Actual", geocode: { UGC: ["COZ010"] } } }, { properties: { id: "c", event: "Flood Watch", severity: "Moderate", status: "Actual", geocode: { UGC: ["TXC201"] } } }];
  vi.stubGlobal("fetch", (async (u: string) => { const zs = new URL(u).searchParams.get("zone")?.split(",") ?? null;
    return json({ features: zs ? live.filter(f => f.properties.geocode.UGC.some(z => zs.includes(z))) : live }); }) as unknown as typeof fetch);
  try {
    const hot = await withAlibi(alertCheck(), ["MEZ002", "MEC005"]); expect(hot.status).toBe("found");
    const calm = await withAlibi(alertCheck(), ["NYZ010", "NYC029"]); expect(calm.status).toBe("clear"); expect(calm.alibi.caught).toBe(3);
  } finally { vi.unstubAllGlobals(); }
});
test("a broken alert or forecast service answers cannot_clear, never calm", async () => {
  vi.stubGlobal("fetch", (async () => new Response("down", { status: 503 })) as unknown as typeof fetch);
  try { expect((await withAlibi(alertCheck(), ["NYZ010", "NYC029"])).status).toBe("cannot_clear");
    expect((await withAlibi(forecastCheck(), { lat: 10.5, lon: 20.5, from: 0, to: 24 })).status).toBe("cannot_clear"); } finally { vi.unstubAllGlobals(); }
});
test("forecast: the window keeps only its own steps, and the dud past the forecast's end returns none", async () => {
  const t0 = Date.UTC(2027, 0, 1, 0), steps = Array.from({ length: 60 }, (_, h) => ({ time: new Date(t0 + h * 36e5).toISOString(), data: { instant: { details: { wind_speed: 5, wind_speed_of_gust: 10 } }, next_1_hours: { details: { precipitation_amount: 1 } } } }));
  vi.stubGlobal("fetch", (async () => json({ properties: { timeseries: steps } })) as unknown as typeof fetch);
  try { const c = forecastCheck(() => t0), v = await withAlibi(c, { lat: 1.25, lon: 2.25, from: 0, to: 24 });
    expect(v.status).toBe("found"); expect(v.hits.length).toBe(24); expect(v.alibi.dud_ignored).toBe(true); expect(v.alibi.caught).toBe(3);
  } finally { vi.unstubAllGlobals(); }
});
