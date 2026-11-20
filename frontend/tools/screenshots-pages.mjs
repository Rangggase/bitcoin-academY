// Alat dokumentasi (pengembangan saja): screenshot halaman non-landing di 3 ukuran + gerakan dikurangi.
// Pakai: `npx.cmd vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/screenshots-pages.mjs <folder>`
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/";
const out = process.argv[2] ?? "../docs/screenshots/tahap3";
mkdirSync(out, { recursive: true });
const pages = [["katalog", "#/katalog"], ["glosarium", "#/glosarium"], ["modul-m1", "#/modul/m1"], ["level-m1-pemula", "#/modul/m1/pemula"], ["keamanan", "#/keamanan"]];
const sizes = [[1440, 900], [768, 1024], [375, 812]];
const browser = await chromium.launch();
for (const [w, hgt] of sizes) {
  for (const [name, hash] of pages) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, isMobile: w < 768, hasTouch: w < 768 });
    const page = await ctx.newPage();
    await page.goto(BASE + hash);
    await page.waitForTimeout(1200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: `${out}/${w}-${name}.jpg`, type: "jpeg", quality: 75 });
    console.log(`${w}-${name}: luapan horizontal ${overflow}px`);
    await ctx.close();
  }
}
// Gerakan dikurangi + palette dan modal terbuka (1440)
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const page = await ctx.newPage();
await page.goto(BASE + "#/katalog");
await page.waitForTimeout(1000);
await page.getByRole("button", { name: "Buka konfirmasi siaran (DEMO)" }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/1440-modal-siaran-gerakan-dikurangi.jpg`, type: "jpeg", quality: 75 });
await page.keyboard.press("Escape");
await page.keyboard.press("Control+k");
await page.keyboard.type("hash");
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/1440-command-palette.jpg`, type: "jpeg", quality: 75 });
await browser.close();
