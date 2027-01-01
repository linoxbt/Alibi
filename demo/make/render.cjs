// Renders frames [from, to) of the stage at 30 fps and pipes them to ffmpeg as one segment.
//   node render.cjs <from> <to> <out.mp4>   (also writes cues.json when from is 0)
const { chromium } = require("playwright"); const path = require("path"); const { spawn } = require("child_process"); const fs = require("fs");
(async () => {
  const [from, to, out] = [+process.argv[2], +process.argv[3], process.argv[4]], FPS = 30;
  const b = await chromium.launch({ args: ["--disable-gpu-vsync", "--disable-frame-rate-limit"] }); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto("file://" + path.resolve(__dirname, "stage.html")); await p.waitForFunction(() => window.READY === true); await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))));
  if (from === 0) fs.writeFileSync(path.resolve(__dirname, "cues.json"), JSON.stringify(await p.evaluate(() => window.CUES)));
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-threads", "2", out], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  for (let f = from; f < to; f++) {
    await p.evaluate(t => render(t), f / FPS);
    const buf = await p.screenshot({ type: "jpeg", quality: 94 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
    if ((f - from) % 300 === 0) console.log(`${out}: frame ${f} (${((f - from) / ((Date.now() - t0) / 1000 + 1e-9)).toFixed(1)} fps)`);
  }
  ff.stdin.end(); await new Promise(r => ff.on("close", r)); await b.close();
  console.log(`${out}: done ${to - from} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s, errors: ${JSON.stringify(errs)}`);
})();
