// Loads the real phishing list and proves the URL controls: harmless pages come back safe only with all three kinds of control
// caught (a listed domain, a name Cloudflare blocks, the EICAR file); a blind scanner and private addresses are refused.
//   npx tsx test/run-urlscan.ts
import { withAlibi } from "../src/alibi.js"; import { lists, refresh } from "../src/miners/threat.js"; import { fetchCapped, urlCheck, urlOf } from "../src/miners/urlscan.js";
const failed = await refresh(); console.log(`Phishing.Database ${lists.phish.size} domains${failed.length ? `; failed: ${failed.join("; ")}` : ""}`); let bad = 0;
for (const u of ["https://www.mozilla.org/", "https://docs.python.org/3/", "https://en.wikipedia.org/wiki/Certificate_authority"]) {
  const v = await withAlibi(urlCheck(), u); const ok = v.status === "clear" && v.alibi.caught === 3 && v.alibi.dud_ignored; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${u} ${v.status} ${v.alibi.caught}/${v.alibi.planted} controls ${v.alibi.controls.join(", ")}${ok ? "" : " | " + v.why}`); }
const blind = await withAlibi(urlCheck(fetch, async u => ({ ...(await fetchCapped(u)), body: Buffer.from("") })), "https://www.mozilla.org/");
console.log(`scanner that never reads the content: ${blind.status}`); if (blind.status !== "cannot_clear") bad++;
for (const p of ["http://127.0.0.1/", "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://10.0.0.5/"]) { const ok = urlOf(p) === null; if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} refused: ${p}`); }
// A public name that points to 127.0.0.1 cannot be resolved in this container; that case is in test/fresh-urlscan.ts, run on the hosted miner.
console.log(bad ? `${bad} FAILED` : "harmless pages safe with 3 of 3 controls caught; blind scanner, and private addresses refused");
process.exit(bad ? 1 : 0);
