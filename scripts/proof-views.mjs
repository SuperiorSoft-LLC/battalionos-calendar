// usage: node shoot.mjs <outdir> [views...]  -- our views, light+dark, 1128x912, fixed clock; then side-by-sides vs ref
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "node:fs";
const exe = process.env.LOCALAPPDATA + "/ms-playwright/chromium-1243/chrome-win64/chrome.exe";
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const views = process.argv.slice(3).length ? process.argv.slice(3) : ["month", "week", "day", "agenda"];
const REF = "C:/Users/antho/infantry-proof/cal-1/ref/";
const URL = (v) => `http://127.0.0.1:5191/#view=${v}&date=2026-12-01&now=2026-12-01T09:05`;
const b = await chromium.launch({ executablePath: exe, headless: true });
for (const scheme of ["light", "dark"]) {
  const ctx = await b.newContext({ viewport: { width: 1128, height: 912 }, colorScheme: scheme });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text()));
  for (const v of views) {
    await p.goto(URL(v)); await p.reload();
    await p.waitForSelector(".cv-root"); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${v}-${scheme}.png` });
  }
  await ctx.close();
}
await b.close();
const read = (f) => PNG.sync.read(fs.readFileSync(f));
for (const v of views) for (const scheme of ["light", "dark"]) {
  const refFile = `${REF}ref-${v}-${scheme}.png`;
  if (!fs.existsSync(refFile)) continue;
  const a = read(refFile), c = read(`${out}/${v}-${scheme}.png`);
  const gap = 16, W = a.width + gap + c.width, H = Math.max(a.height, c.height);
  const o = new PNG({ width: W, height: H });
  o.data.fill(scheme === "dark" ? 40 : 200);
  PNG.bitblt(a, o, 0, 0, a.width, a.height, 0, 0);
  PNG.bitblt(c, o, 0, 0, c.width, c.height, a.width + gap, 0);
  fs.writeFileSync(`${out}/side-${v}-${scheme}.png`, PNG.sync.write(o));
}
console.log("ok", out);
