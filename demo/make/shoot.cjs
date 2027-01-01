// Screenshots of the live app for the video, at 1600x1000 CSS pixels, 2x.
const { chromium } = require("playwright");
const OUT = process.argv[2], B = "https://alibi.linoxbt.tech";
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
  const BOX = {};
  const shot = async (n, opts = {}) => { await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${n}.png`, ...opts });
    BOX[n] = await p.evaluate(() => { const r = {}, pick = (k, sel, all) => { const els = all ? [...document.querySelectorAll(sel)] : [document.querySelector(sel)]; const bs = els.filter(Boolean).map(e => e.getBoundingClientRect()).filter(b => b.width && b.bottom > 0 && b.top < innerHeight).map(b => [b.left / innerWidth, b.top / innerHeight, b.width / innerWidth, b.height / innerHeight].map(v => +v.toFixed(4))); if (bs.length) r[k] = all ? bs : bs[0]; };
      pick("word", ".verdict .word"); pick("summary", ".verdict .summary"); pick("exhibits", ".exhibit", true); pick("facts", ".head .facts"); pick("head", ".head h1"); pick("burger", "#burger"); pick("drawer", "#drawer.on"); pick("run", "#run"); pick("input", "#req input"); pick("evh", ".evidence h2"); pick("filed", ".evidence .filed"); pick("table", ".answer table"); pick("hero", ".hero h1"); pick("ask", ".ask"); return r; });
    console.log("shot", n); };
  await p.goto(B + "/", { waitUntil: "networkidle" }); await p.waitForSelector("#ask-a:not(:empty)"); await p.waitForTimeout(2500);
  await shot("landing");
  await p.evaluate(() => document.getElementById("checks").scrollIntoView()); await p.evaluate(() => window.scrollBy(0, -90)); await shot("cards");
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click("#burger"); await p.waitForTimeout(600); await shot("menu"); await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  const run = async (slug, fill, name) => {
    await p.goto(`${B}/#/check/${slug}`, { waitUntil: "networkidle" }); await p.waitForSelector("#form:not([hidden])");
    for (const [k, v] of Object.entries(fill)) { const sel = `#f-${k}`; const tag = await p.$eval(sel, e => e.tagName); if (tag === "SELECT") await p.selectOption(sel, v); else await p.fill(sel, v); }
    await shot(`${name}-form`);
    await p.click("#run"); await p.waitForSelector(".verdict", { timeout: 60000 }); await p.waitForTimeout(1200);
    await p.evaluate(() => { const c = document.querySelector(".case"); window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 24); });
    await shot(`${name}-verdict`);
    await p.evaluate(() => { const c = document.querySelector(".evidence"); window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 24); });
    await shot(`${name}-proof`);
  };
  await run("alibi-sanctions", { name: "Acme Trading Ltd" }, "acme");
  await run("alibi-sanctions", { name: "Karner doo Ljubljana" }, "karner");
  await run("alibi-dns", { name: "github.com", record_type: "MX" }, "dns");
  await run("alibi-cve", { cve_id: "CVE-2024-3094" }, "cve");
  await run("alibi-storm", { location: "Miami, Florida" }, "storm");
  require("fs").writeFileSync(`${OUT}/boxes.json`, JSON.stringify(BOX, null, 1));
  await b.close();
})();
