// Loads the real threat lists and proves the indicator controls: for each kind, harmless entries come back clear with 3 of 3
// controls caught, and an empty list or a broken resolver is refused.   npx tsx test/run-indicator.ts
import { withAlibi } from "../src/alibi.js"; import { indicatorCheck, lists, refresh } from "../src/miners/threat.js";
const bad0 = await refresh(); console.log(`lists: IPsum ${lists.ipsum.size}, Tor ${lists.tor.size}, Phishing.Database ${lists.phish.size}, CISA KEV ${lists.kev.size}${bad0.length ? `; failed: ${bad0.join("; ")}` : ""}`);
let bad = bad0.length;
const harmless: [("ip" | "domain" | "cve"), string][] = [["ip", "8.8.4.4"], ["ip", "1.0.0.1"], ["domain", "mozilla.org"], ["domain", "python.org"], ["cve", "CVE-2020-0001"], ["cve", "CVE-2016-0001"]];
for (const [k, q] of harmless) { const v = await withAlibi(indicatorCheck(k), q); const ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${k.padEnd(6)} ${q.padEnd(14)} ${v.status} ${v.alibi.caught}/${v.alibi.planted} controls ${v.alibi.controls.join(", ")}${ok ? "" : " | " + v.why}`); }
// Broken on purpose: an empty list, and a resolver that never blocks anything.
const keep = lists.ipsum; lists.ipsum = new Map(); const e = await withAlibi(indicatorCheck("ip"), "8.8.4.4"); lists.ipsum = keep;
const blind = await withAlibi(indicatorCheck("domain", (async () => new Response(JSON.stringify({ Status: 0, Answer: [] }), { status: 200 })) as unknown as typeof fetch), "mozilla.org");
console.log(`empty IPsum: ${e.status}; resolver that blocks nothing: ${blind.status}`); if (e.status !== "cannot_clear") bad++; if (blind.status !== "cannot_clear") bad++;
console.log(bad ? `${bad} FAILED` : "all harmless entries clear with 3 of 3 controls caught; empty list and blind resolver refused");
process.exit(bad ? 1 : 0);
