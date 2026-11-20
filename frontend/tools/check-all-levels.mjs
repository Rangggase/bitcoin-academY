// Audit axe di SEMUA level yang sudah punya konten (pengembangan saja). Memakai server dev Vite (impor modul sumber)
// untuk membaca registry konten lalu mengisi progres "selesai" di localStorage agar semua level terbuka.
// Pakai: `npm.cmd run dev` (port 5173) lalu `$env:PLAYWRIGHT_BROWSERS_PATH="0"; node tools/check-all-levels.mjs`
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.ACADEMY_DEV ?? "http://127.0.0.1:5173/";
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(BASE + "#/glosarium");
await page.waitForTimeout(1500);
const levels = await page.evaluate(async () => {
  const reg = await import("/src/content/registry.ts");
  const state = {};
  const out = [];
  for (const m of reg.MODULES) for (const l of ["pemula", "menengah", "mahir", "expert"]) {
    const c = reg.getLevel(m.id, l);
    if (!c) continue;
    state[`${m.id}/${l}`] = { quizBest: 1, checklist: Object.fromEntries(c.checklist.map((x) => [x.id, true])), exercises: Object.fromEntries(c.exercises.map((x) => [x.id, true])) };
    out.push(`${m.id}/${l}`);
  }
  localStorage.setItem("bitcoin-academy:progress:v1", JSON.stringify(state));
  localStorage.setItem("bitcoin-academy:visual:v1", JSON.stringify({ quality: "low" }));
  return out;
});
let fails = 0;
for (const lv of levels) {
  await page.goto(`${BASE}#/modul/${lv}`);
  await page.waitForTimeout(1800);
  await page.evaluate(axeSrc);
  const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((x) => `${x.id}(${x.impact})×${x.nodes.length}: ${x.nodes[0].target.join(" ")}`));
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const okLv = v.length === 0 && over === 0;
  if (!okLv) fails++;
  console.log(`${okLv ? "✔" : "✘"} ${lv}${v.length ? ` — ${v.join(" | ")}` : ""}${over ? ` — luapan ${over}px` : ""}`);
}
console.log(`galat halaman: ${errors.length}${errors.length ? ` — ${errors.slice(0, 2).join(" | ")}` : ""}`);
console.log(`\n${levels.length - fails}/${levels.length} level lulus axe + tanpa luapan`);
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
