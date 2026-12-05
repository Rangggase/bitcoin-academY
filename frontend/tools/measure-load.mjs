// Ukur muat awal ponsel dengan throttling SUNGGUHAN (bukan simulasi lantern Lighthouse): emulasi ponsel 412×823 DPR 1,75
// + sentuh, CPU diperlambat 4× dan jaringan dibatasi lewat CDP (slow4g: 1,6 Mbps / RTT 150 ms; 4g: 9 Mbps / RTT 60 ms).
// Dicatat per muat: FCP, LCP, "siap" (teks utama halaman muncul: .lead di landing, h1 di peta, status visual di level),
// TBT setelah FCP, total blokir (semua long task), dan byte terunduh. Median dari N putaran.
// Pakai: `vite preview` (4173) + backend (8010), lalu
//   `$env:PLAYWRIGHT_BROWSERS_PATH="0"; $env:NET="slow4g"; node tools/measure-load.mjs`
// A/B: BUILDS="lama|http://127.0.0.1:4175/,baru|http://127.0.0.1:4173/" (build lama di-preview di port lain).
// Level selain Pemula: UNLOCK=1 dan PAGES="m2a|#/modul/m2/mahir,…".
// Batas: GPU tidak diperlambat; ini perkiraan ponsel, bukan ponsel sungguhan.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const NETS = { slow4g: { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }, "4g": { latency: 60, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (3 * 1024 * 1024) / 8 } };
const builds = (process.env.BUILDS ?? "build|http://127.0.0.1:4173/").split(",").map((x) => x.split("|"));
const pages = (process.env.PAGES ?? "landing|,peta|#/peta,m1p|#/modul/m1/pemula,m3p|#/modul/m3/pemula").split(",").map((x) => x.split("|"));
const net = process.env.NET ?? "slow4g", N = Number(process.env.N ?? 3);
// UNLOCK=1: isi progres "selesai" untuk semua level (dari src/content/meta.ts) agar level selain Pemula bisa diukur.
const META = JSON.parse(readFileSync(new URL("../src/content/meta.ts", import.meta.url), "utf8").replace(/^[\s\S]*?= \[/, "[").replace(/;\s*$/, ""));
const UNLOCKED = JSON.stringify(Object.fromEntries(META.map((x) => [`${x.module}/${x.level}`, { quizBest: 1, checklist: Object.fromEntries(x.checklistIds.map((i) => [i, true])), exercises: Object.fromEntries(x.exerciseIds.map((i) => [i, true])) }])));
const rows = [];
for (let r = 0; r < N; r++) for (const [pname, hash] of pages) for (const [bname, base] of builds) {
  const b = await chromium.launch({ args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
  const ctx = await b.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true });
  if (process.env.UNLOCK) await ctx.addInitScript((st) => { localStorage.setItem("bitcoin-academy:progress:v1", st); }, UNLOCKED);
  await ctx.addInitScript((sel) => {
    window.__m = { lcp: 0, fcp: 0, lt: [], ready: 0 };
    const mo = new MutationObserver(() => { const e = document.querySelector(sel); if (e && e.textContent.trim()) { window.__m.ready = performance.now(); mo.disconnect(); } });
    document.addEventListener("DOMContentLoaded", () => mo.observe(document.body, { childList: true, subtree: true, characterData: true }));
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === "first-contentful-paint") window.__m.fcp = e.startTime; }).observe({ type: "paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lt.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true });
  }, hash.includes("/modul/") ? ".level-room .lr-status" : hash.includes("peta") ? "main h1" : "main .lead");
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, ...NETS[net] });
  let js = 0;
  cdp.on("Network.loadingFinished", (e) => { js += e.encodedDataLength; });
  const t0 = Date.now();
  await p.goto(base + hash, { waitUntil: "load" });
  await p.waitForTimeout(10000);
  const m = await p.evaluate(() => window.__m);
  const fcp = m.fcp, lcp = m.lcp;
  const tbt = m.lt.filter(([s]) => s >= fcp).reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
  const tbtAll = m.lt.reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
  rows.push({ pname, bname, fcp, lcp, tbt, tbtAll, kb: js / 1024, ready: m.ready });
  console.log(`${net} ${pname.padEnd(8)} ${bname.padEnd(5)} FCP ${Math.round(fcp)} LCP ${Math.round(lcp)} siap ${Math.round(m.ready)} TBT(setelah FCP) ${Math.round(tbt)} blokir-total ${Math.round(tbtAll)} unduhan ${Math.round(js / 1024)} KB`);
  await b.close();
}
console.log("\n== median");
for (const [pname] of pages) for (const [bname] of builds) {
  const xs = rows.filter((x) => x.pname === pname && x.bname === bname);
  const med = (k) => { const v = xs.map((x) => x[k]).sort((a, b) => a - b); return Math.round(v[Math.floor(v.length / 2)]); };
  console.log(`${net} ${pname.padEnd(8)} ${bname.padEnd(5)} FCP ${med("fcp")} LCP ${med("lcp")} siap ${med("ready")} TBT ${med("tbt")} blokir-total ${med("tbtAll")} unduhan ${med("kb")} KB`);
}
