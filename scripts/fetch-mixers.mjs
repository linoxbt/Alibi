// Copies the Tornado Cash addresses out of OFAC's two 2022 notices into snapshots/tornado-cash-ofac-2022.json.
// OFAC delisted Tornado Cash on 21 March 2025, so these addresses are no longer sanctioned; they are still the mixer's own contracts.
// Only addresses inside the TORNADO CASH entries are kept. Run: node scripts/fetch-mixers.mjs
import { writeFileSync } from "node:fs";
const urls = ["https://ofac.treasury.gov/recent-actions/20220808", "https://ofac.treasury.gov/recent-actions/20221108"];
const found = new Set();
for (const u of urls) {
  const r = await fetch(u, { headers: { "user-agent": process.env.CONTACT_UA ?? "Alibi https://github.com/linoxbt/Alibi" } });
  if (!r.ok) throw new Error(`${u} answered HTTP ${r.status}`);
  const t = (await r.text()).replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ");
  // Each entry runs from "TORNADO CASH" to its program tag, such as [CYBER2].
  const entries = t.match(/TORNADO CASH[^\[]*?Digital Currency Address[^\[]*\[/g) ?? [];
  if (!entries.length) throw new Error(`no TORNADO CASH entry in ${u}`);
  for (const e of entries) for (const a of e.match(/0x[0-9a-fA-F]{40}/g) ?? []) found.add(a.toLowerCase());
}
if (found.size < 30) throw new Error(`only ${found.size} addresses found`);
const out = { source: urls, entity: "TORNADO CASH (a.k.a. TORNADO CASH CLASSIC; a.k.a. TORNADO CASH NOVA)", note: "Named by OFAC on 8 August and 8 November 2022; removed from the SDN list on 21 March 2025.", copied: new Date().toISOString(), addresses: [...found].sort() };
writeFileSync("snapshots/tornado-cash-ofac-2022.json", JSON.stringify(out, null, 1) + "\n");
console.log(`${found.size} Tornado Cash addresses saved from ${urls.length} OFAC notices`);
