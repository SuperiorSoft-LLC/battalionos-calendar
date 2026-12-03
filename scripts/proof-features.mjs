import { chromium } from "playwright-core";
import fs from "node:fs";
const exe = process.env.LOCALAPPDATA + "/ms-playwright/chromium-1243/chrome-win64/chrome.exe";
const out = "C:/Users/antho/infantry-proof/cal-1/features"; fs.mkdirSync(out, { recursive: true });
const URL = (v) => `http://127.0.0.1:5191/#view=${v}&date=2026-12-01&now=2026-12-01T09:05&demo=1`; // demo=1 loads the sample month: run against `pnpm dev` (a shipped build ignores it)
const b = await chromium.launch({ executablePath: exe, headless: true });
const log = [];
async function fresh(v, vp = { width: 1128, height: 912 }, scheme = "light") {
  const ctx = await b.newContext({ viewport: vp, colorScheme: scheme, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await p.goto(URL(v)); await p.waitForSelector(".cv-root"); await p.waitForTimeout(300);
  return { ctx, p };
}
// 1. slot click in week view -> prefilled create form
{ const { ctx, p } = await fresh("week");
  const col = p.locator(".cv-tg-col").nth(5); const box = await col.boundingBox();
  const hour = 96; await p.$eval(".cv-tg-scroll", (e) => (e.scrollTop = 11 * 96)); await p.waitForTimeout(100);
  const colsTop = await p.$eval(".cv-tg-cols", (e) => e.getBoundingClientRect().top);
  await p.mouse.click(box.x + box.width / 2, colsTop + 14.25 * hour + 2);
  await p.waitForSelector(".cal-modal"); await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/01-create-form-prefilled-from-slot-click.png` });
  log.push("slot click start=" + await p.inputValue('input[name="start"]') + " end=" + await p.inputValue('input[name="end"]'));
  await ctx.close(); }
// 2. popover
{ const { ctx, p } = await fresh("week");
  await p.locator(".cv-block", { hasText: "Design review" }).click(); await p.waitForSelector(".cal-popover"); await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/02-event-popover.png` });
  await ctx.close(); }
// 3. recurring series: popover of a standup in month + agenda
{ const { ctx, p } = await fresh("month");
  await p.locator(".cv-chip", { hasText: "Daily st" }).nth(5).click(); await p.waitForSelector(".cal-popover"); await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/03a-recurring-series-month-popover.png` });
  await p.goto(URL("week").replace("2026-12-01&now", "2026-12-09&now")); await p.reload(); await p.waitForSelector(".cv-root"); await p.waitForTimeout(300);
  await p.$eval(".cv-tg-scroll", (e) => (e.scrollTop = 6.5 * 96));
  await p.screenshot({ path: `${out}/03b-recurring-series-week-dec6.png` });
  await ctx.close(); }
// 4. drag move and resize (pointer, headless)
{ const { ctx, p } = await fresh("week");
  const blk = p.locator(".cv-block", { hasText: "Lunch with Olivia" });
  await p.screenshot({ path: `${out}/04a-drag-before.png` });
  const bb = await blk.boundingBox();
  await p.mouse.move(bb.x + 40, bb.y + 20); await p.mouse.down();
  for (let i = 1; i <= 10; i++) await p.mouse.move(bb.x + 40 + i * 15.1, bb.y + 20 + i * 14.4);
  await p.screenshot({ path: `${out}/04b-drag-in-progress.png` });
  await p.mouse.up(); await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/04c-drag-after-move.png` });
  const moved = await p.locator(".cv-block", { hasText: "Lunch with Olivia" }).getAttribute("aria-label");
  log.push("after move: " + moved);
  await p.$eval(".cv-tg-scroll", (e) => (e.scrollTop = 10 * 96)); await p.waitForTimeout(150);
  await p.screenshot({ path: `${out}/04d-resize-before.png` });
  const seo = p.locator(".cv-block", { hasText: "SEO planning" }); const sb = await seo.boundingBox();
  await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height - 3); await p.mouse.down();
  for (let i = 1; i <= 6; i++) await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height - 3 + i * 12);
  await p.mouse.up(); await p.waitForTimeout(400);
  log.push("after resize: " + await p.locator(".cv-block", { hasText: "SEO planning" }).getAttribute("aria-label"));
  await p.screenshot({ path: `${out}/04e-resize-after.png` });
  await p.reload(); await p.waitForSelector(".cv-root"); await p.waitForTimeout(300);
  log.push("after reload: " + await p.locator(".cv-block", { hasText: "Lunch with Olivia" }).getAttribute("aria-label"));
  await ctx.close(); }
// 5. ics export
{ const { ctx, p } = await fresh("month");
  await p.click("[aria-label='Calendar options']");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("text=Export .ics")]);
  const file = `${out}/05-export.ics`; await dl.saveAs(file);
  const text = fs.readFileSync(file, "utf8");
  log.push("ics events: " + (text.match(/BEGIN:VEVENT/g) || []).length + " bytes " + text.length);
  const q = await ctx.newPage(); await q.setViewportSize({ width: 900, height: 1100 });
  await q.setContent(`<pre style="font:12px/1.4 Consolas,monospace;margin:12px;white-space:pre-wrap">${text.slice(0, 5200).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`);
  await q.screenshot({ path: `${out}/05-ics-export-opened-in-text.png` });
  // re-import the export into a fresh calendar: count doubles
  await p.click("[aria-label='Calendar options']");
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click("text=Import .ics")]);
  await fc.setFiles(file); await p.waitForTimeout(800);
  log.push("toast after import: " + await p.locator(".cal-toast").last().textContent());
  await ctx.close(); }
// 6. narrow 420 month, light and dark
for (const s of ["light", "dark"]) { const { ctx, p } = await fresh("month", { width: 420, height: 860 }, s);
  await p.screenshot({ path: `${out}/06-narrow-420-month-${s}.png` }); await ctx.close(); }
// 7. 12h vs 24h
{ const { ctx, p } = await fresh("week");
  await p.click("[aria-label='Calendar options']"); await p.click("text=24-hour time"); await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/07-week-24h.png` }); await ctx.close(); }
// 8. delete confirm
{ const { ctx, p } = await fresh("week");
  await p.locator(".cv-block", { hasText: "Team lunch" }).click(); await p.click(".cal-popover [aria-label='Delete event']"); await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/08-delete-confirm.png` }); await ctx.close(); }
// 9. edit form dark
{ const { ctx, p } = await fresh("week", undefined, "dark");
  await p.locator(".cv-block", { hasText: "Design review" }).click(); await p.click(".cal-popover [aria-label='Edit event']"); await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/09-edit-form-dark.png` }); await ctx.close(); }
await b.close();
fs.writeFileSync(`${out}/proof-log.txt`, log.join("\n") + "\n");
console.log(log.join("\n"));
