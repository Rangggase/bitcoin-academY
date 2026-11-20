// Alat dokumentasi (pengembangan saja): screenshot landing di 3 ukuran, mode gerakan dikurangi, dan mode 2D.
// Pakai: `npx vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/screenshots.mjs <folder-keluaran>`
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const URL = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/#/";
const out = process.argv[2] ?? "../docs/screenshots/tahap2";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const shots = [
  { name: "1440-hero", w: 1440, h: 900, at: "hero" },
  { name: "1440-rantai", w: 1440, h: 900, at: "rantai" },
  { name: "768-hero", w: 768, h: 1024, at: "hero" },
  { name: "768-rantai", w: 768, h: 1024, at: "rantai" },
  { name: "375-hero", w: 375, h: 812, at: "hero" },
  { name: "375-rantai", w: 375, h: 812, at: "rantai" },
  { name: "1440-gerakan-dikurangi", w: 1440, h: 900, at: "rantai", reduced: true },
  { name: "1440-mode-2d", w: 1440, h: 900, at: "rantai", quality: "off" },
];
for (const s of shots) {
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1, reducedMotion: s.reduced ? "reduce" : "no-preference", isMobile: s.w < 768, hasTouch: s.w < 768 });
  const page = await ctx.newPage();
  await page.addInitScript((q) => localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: q, motion: "normal", bloom: true, grain: true, parallax: true, reading: false, devFps: false })), s.quality ?? "auto");
  await page.goto(URL);
  await page.waitForTimeout(3500);
  if (s.at === "rantai") {
    await page.evaluate(() => { const c = document.getElementById("rantai"); window.scrollTo(0, c.offsetTop + (c.offsetHeight - innerHeight) * 0.9); });
    await page.waitForTimeout(1500);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: `${out}/${s.name}.jpg`, type: "jpeg", quality: 78 });
  console.log(`${s.name}: luapan horizontal ${overflow}px`);
  await ctx.close();
}
await browser.close();
