// Opens the console page in a browser and runs every check with its example inputs, as a person would:
// open the menu, pick the check on its own page, press Fill an example, press Run check, then read what the page shows.
//   BASE=http://localhost:8787 node test/run-console.cjs
const { chromium } = require("playwright");
(async () => {
  const BASE = process.env.BASE ?? "http://localhost:8787", b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(BASE + "/"); await p.waitForSelector("#menu a[data-slug]", { state: "attached" });
  await p.click("#burger"); await p.waitForSelector("#drawer.on a[data-slug]");
  const slugs = await p.$$eval("#menu a[data-slug]", as => as.map(a => a.dataset.slug));
  await p.click(`#menu a[data-slug="${slugs[0]}"]`); await p.waitForSelector("#app:not([hidden]) #form:not([hidden])");
  if (!(await p.$eval("#landing", e => e.hidden))) errs.push("the landing page still shows on a check's page");
  let shown = 0, proof = 0;
  for (const s of slugs) {
    await p.goto(`${BASE}/#/check/${s}`); await p.waitForSelector("#form:not([hidden])");
    await p.click("#example"); const t = Date.now(); await p.click("#run");
    const ok = await p.waitForSelector(".verdict", { timeout: 45000 }).then(() => true, () => false);
    const word = ok ? await p.$eval(".verdict .word", e => e.textContent) : "no answer shown";
    const sum = ok ? await p.$eval(".verdict .summary", e => e.textContent) : await p.$eval("#wait", e => e.textContent);
    const ev = await p.$eval(".evidence h2", e => e.textContent).catch(() => "no proof block");
    const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (ok) shown++; if (/planted entries caught/.test(ev)) proof++;
    console.log(`${ok ? "ok  " : "MISS"} ${String(Date.now() - t).padStart(6)} ms ${s.padEnd(17)} ${String(word).padEnd(13)} ${ev.padEnd(58)} ${wide ? "TOO WIDE " : ""}| ${String(sum).slice(0, 140)}`);
  }
  console.log(`\n${shown} of ${slugs.length} checks showed an answer; ${proof} showed a proof block. Page errors: ${errs.length ? JSON.stringify(errs) : "none"}.`);
  await b.close(); process.exit(shown === slugs.length && !errs.length ? 0 : 1);
})();
