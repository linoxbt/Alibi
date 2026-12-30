// Proves the blocklist controls on the live lists: clean domains come back Safe only after 3 controls, each from a different source
// (Phishing.Database, Block List Project, Cloudflare's test name, Quad9's test name), were flagged and the harmless control was not.
// Then the same for addresses with an IP host (IPsum, Tor exit list). Then breaks the lookup.
//   npx tsx test/run-blocklists.ts
import { withAlibi } from "../src/alibi.js"; import { blocklistCheck, ipUrlCheck, blp, isStale, refreshBlp, refreshCert, cert } from "../src/miners/blocklists.js"; import { lists, refresh } from "../src/miners/threat.js";
const kept = [...await refresh(), ...await refreshBlp(), ...await refreshCert()]; if (kept.length) console.log("kept:", kept.join("; "));
console.log(`Phishing.Database: ${lists.phish.size} domains, read ${lists.fetched.phish}. Block List Project: ${blp.domains.size} domains, last changed ${blp.modified}${isStale(blp.modified) ? " (stale: its no is not counted)" : ""}.`);
let bad = 0; const check = blocklistCheck();
for (const d of ["alibi-check-one.example", "github.com", "nasa.gov", "mozilla.org", "python.org"]) {
  const v = await withAlibi(check, d), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${d.padEnd(26)} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} controls ${v.alibi.controls.join(" ")} ${v.alibi.ms} ms${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...check, lookup: async () => [] }, d); if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL broken lookup answered ${broken.status}`); }
}
for (const ip of ["192.0.2.55", "198.51.100.200"]) {
  const v = await withAlibi(ipUrlCheck(), ip), ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${ip.padEnd(26)} ${v.status} ${v.alibi.caught}/${v.alibi.planted} dud_ignored=${v.alibi.dud_ignored} controls ${v.alibi.controls.join(" ")} ${v.alibi.ms} ms${ok ? "" : " | " + v.why}`);
  const broken = await withAlibi({ ...ipUrlCheck(), lookup: async () => [] }, ip); if (broken.status !== "cannot_clear") { bad++; console.log(`FAIL broken lookup answered ${broken.status}`); }
}
console.log(bad ? `${bad} FAILED` : "5 of 5 clean domains Safe with 3 of 3 controls caught (each from a different source) and the harmless control ignored; 2 of 2 unlisted IP hosts clear the same way; 7 broken lookups refused");
process.exit(bad ? 1 : 0);
