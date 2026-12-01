import { chromium } from "playwright-core";
const exe = process.env.LOCALAPPDATA + "/ms-playwright/chromium-1243/chrome-win64/chrome.exe";
const out = "C:/Users/antho/infantry-proof/cal-1/ref/";
const b = await chromium.launch({ executablePath: exe, headless: true });
for (const scheme of ["light", "dark"]) {
const p = await b.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, colorScheme: scheme });
await p.goto("https://www.untitledui.com/react/components/calendars", { waitUntil: "networkidle", timeout: 90000 });
await p.waitForTimeout(2500);
for (const [name, title] of [["month", "Calendar month view"], ["week", "Calendar week view"], ["day", "Calendar day view"]]) {
  const box = await p.evaluate((title) => {
    const h = [...document.querySelectorAll("h3")].find((e) => e.textContent.trim() === title);
    // walk up until the ancestor also contains a big box (the preview)
    let el = h.parentElement;
    while (el && el.getBoundingClientRect().height < 500) el = el.parentElement;
    // inside el, find the largest descendant that does not contain h
    let best = null;
    for (const d of el.querySelectorAll("div")) { if (d.contains(h)) continue; const r = d.getBoundingClientRect(); if (r.height > 500 && r.height < 1200 && (!best || r.height*r.width > best.height*best.width)) best = r; }
    return best && { x: best.x, y: best.y + scrollY, width: best.width, height: best.height };
  }, title);
  console.log(scheme, name, JSON.stringify(box));
  await p.screenshot({ path: `${out}ref-${name}-${scheme}.png`, fullPage: true, clip: box });
}
await p.close();
}
await b.close();
