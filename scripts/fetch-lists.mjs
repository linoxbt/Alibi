// Downloads the sanctions lists, and the SEC company list used as a harmless test set, into data/. A failed or short download never replaces the last good copy.
import { writeFileSync, renameSync, mkdirSync, existsSync, statSync, readFileSync } from "node:fs";
const L = [["sdn.csv", "https://www.treasury.gov/ofac/downloads/sdn.csv", 4e6], ["alt.csv", "https://www.treasury.gov/ofac/downloads/alt.csv", 7e5], ["cons_prim.csv", "https://www.treasury.gov/ofac/downloads/consolidated/cons_prim.csv", 1e5],
  ["consolidated.xml", "https://scsanctions.un.org/resources/xml/en/consolidated.xml", 1e6], ["uk.csv", "https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.csv", 3e7], ["eu.xml", "https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw", 2e7], ["company_tickers.json", "https://www.sec.gov/files/company_tickers.json", 4e5]];
const UA = process.env.CONTACT_UA ?? "Alibi/1.0"; // SEC refuses requests without a contact
mkdirSync("data", { recursive: true }); const meta = existsSync("data/lists.json") ? JSON.parse(readFileSync("data/lists.json", "utf8")) : {}; let bad = 0;
for (const [f, u, min] of L) try {
  const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(180000) }), b = Buffer.from(await r.arrayBuffer()); if (!r.ok) throw new Error(`HTTP ${r.status}`); if (b.length < min) throw new Error(`only ${b.length} bytes`);
  writeFileSync(`data/${f}.tmp`, b); renameSync(`data/${f}.tmp`, `data/${f}`); meta[f] = { fetched_at: new Date().toISOString(), last_modified: r.headers.get("last-modified"), bytes: b.length }; console.log("ok  ", f, b.length, meta[f].last_modified ?? "");
} catch (e) { if (f !== "company_tickers.json") bad++; console.log("KEPT", f, e.message, existsSync(`data/${f}`) ? `last good copy ${statSync(`data/${f}`).mtime.toISOString()}` : "no copy"); }
writeFileSync("data/lists.json", JSON.stringify(meta, null, 2)); process.exit(bad ? 1 : 0);
