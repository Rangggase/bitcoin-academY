// Alat ukur (pengembangan saja, tidak dikirim ke pengguna): FPS landing per tingkat kualitas di Chromium Playwright.
// Pakai: jalankan `npx vite preview` lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/measure-fps.mjs [headed]`
import { chromium } from "playwright";

const URL = process.env.ACADEMY_URL ?? "http://127.0.0.1:4173/#/";
const headed = process.argv.includes("headed");
const browser = await chromium.launch({ headless: !headed, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--disable-gpu-vsync-off"] });
const sizes = [{ name: "desktop 1440×900", w: 1440, h: 900 }];
const results = [];
for (const size of sizes) {
  for (const quality of (process.env.Q ?? "high,medium,low").split(",")) {
    const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.addInitScript((q) => localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: q, motion: "normal", bloom: true, grain: true, parallax: true, reading: false, devFps: true })), quality);
    const t0 = Date.now();
    await page.goto(URL);
    await page.waitForSelector("h1");
    const textMs = Date.now() - t0;
    await page.waitForFunction(() => /FPS/.test(document.getElementById("hud-fps")?.textContent ?? ""), null, { timeout: 30000 });
    const sceneMs = Date.now() - t0;
    const renderer = await page.evaluate(() => {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2");
      const e = gl?.getExtension("WEBGL_debug_renderer_info");
      return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?";
    });
    const row = { size: size.name, quality, renderer, textMs, sceneMs, sections: {} };
    for (const [label, frac] of [["hero", 0], ["jaringan", null], ["rantai+pindai", 0.85]]) {
      await page.evaluate(([lab, f]) => {
        if (lab === "jaringan") document.getElementById("jaringan").scrollIntoView();
        else if (f === 0) window.scrollTo(0, 0);
        else { const c = document.getElementById("rantai"); window.scrollTo(0, c.offsetTop + (c.offsetHeight - innerHeight) * f); }
      }, [label, frac]);
      await page.waitForTimeout(1200);
      const fps = await page.evaluate(() => new Promise((res) => {
        let n = 0; const t0 = performance.now(); let worst = 0; let last = t0;
        const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < 4000) requestAnimationFrame(f); else res({ fps: +(n * 1000 / (t - t0)).toFixed(1), worstFrameMs: +worst.toFixed(1) }); };
        requestAnimationFrame(f);
      }));
      const hud = await page.evaluate(() => document.getElementById("hud-fps")?.textContent ?? "");
      const q = await page.evaluate(() => document.querySelector(".hud-legend")?.textContent.match(/Kualitas: [^·]*/)?.[0] ?? "");
      row.sections[label] = { ...fps, hud, q };
    }
    results.push(row);
    await ctx.close();
  }
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
