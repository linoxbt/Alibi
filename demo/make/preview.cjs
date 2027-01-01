// Renders stills at given times into one contact sheet, to review the motion.
const { chromium } = require("playwright"); const path = require("path");
(async () => {
  const times = process.argv.slice(3).map(Number), out = process.argv[2];
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto("file://" + path.resolve(__dirname, "stage.html")); await p.waitForFunction(() => window.READY === true || window.__err); await p.evaluate(() => document.fonts.ready);
  for (const t of times) { await p.evaluate(t => render(t), t); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/f-${String(t).padStart(6, "0")}.jpg`, type: "jpeg", quality: 80 }); }
  console.log("errors:", JSON.stringify(errs)); await b.close();
})();
