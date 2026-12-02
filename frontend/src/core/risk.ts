// Modul 4 Mahir: metrik risiko dan statistik atas deret harga. Murni, tanpa jaringan.
// Semua angka adalah DESKRIPSI DATA MASA LALU untuk belajar, bukan prediksi, bukan sinyal, bukan saran investasi.
import { DAY, type PricePoint, priceAt } from "./dca";

const dayStart = (t: number) => Math.floor(t / DAY) * DAY;

/**
 * Deret dengan jarak tetap (`stepDays`): tiap titik grid memakai harga terakhir yang diketahui pada/sebelum titik itu.
 * `maxStaleDays` = selisih terbesar antara titik grid dan tanggal harga yang dipakai. Bila > 0 pada grid harian, data
 * sumbernya tidak harian dan metrik harian akan menyesatkan (return nol palsu, lalu lompatan besar).
 */
export function regularize(points: PricePoint[], start: number, end: number, stepDays: number): { points: PricePoint[]; maxStaleDays: number } {
  const out: PricePoint[] = [];
  let stale = 0;
  for (let t = dayStart(start); t <= dayStart(end); t += stepDays * DAY) {
    const p = priceAt(points, t);
    if (!p) continue;
    out.push({ t, p: p.p });
    stale = Math.max(stale, (t - p.t) / DAY);
  }
  return { points: out, maxStaleDays: stale };
}

/** Tanggal mulai data harian: setelah titik ini, jarak antar titik tidak pernah lebih dari 1 hari. */
export function dailySince(points: PricePoint[]): number | null {
  if (points.length < 2) return null;
  let i = points.length - 1;
  while (i > 0 && points[i].t - points[i - 1].t <= DAY) i--;
  return i === points.length - 1 ? null : points[i].t;
}

export interface Ret { t: number; r: number }
/** Log return: ln(P_t / P_{t−1}). Dapat dijumlahkan antar periode: Σ log return = ln(P_akhir / P_awal). */
export const logReturns = (pts: PricePoint[]): Ret[] => pts.slice(1).map((p, i) => ({ t: p.t, r: Math.log(p.p / pts[i].p) }));
/** Return sederhana: P_t / P_{t−1} − 1. */
export const simpleReturns = (pts: PricePoint[]): Ret[] => pts.slice(1).map((p, i) => ({ t: p.t, r: p.p / pts[i].p - 1 }));

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
/** Simpangan baku SAMPEL (pembagi n − 1). */
export function stdev(xs: number[]): number {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}
/** Kurtosis berlebih (momen: m4 / m2² − 3). Distribusi normal ≈ 0; nilai positif = "ekor gemuk", kejadian ekstrem lebih sering. */
export function excessKurtosis(xs: number[]): number {
  if (xs.length < 4) return NaN;
  const m = mean(xs);
  const m2 = mean(xs.map((x) => (x - m) ** 2)), m4 = mean(xs.map((x) => (x - m) ** 4));
  return m4 / m2 ** 2 - 3;
}

/** Periode per tahun. Bitcoin diperdagangkan setiap hari, jadi harian = 365 (bukan 252 hari bursa saham). */
export const periodsPerYear = (stepDays: number) => 365 / stepDays;
/** Volatilitas tahunan = simpangan baku log return per periode × √(periode per tahun). Mengandaikan return antar periode independen. */
export const annualVol = (rs: number[], ppy: number) => stdev(rs) * Math.sqrt(ppy);

export interface Drawdown {
  dd: number; // penurunan terdalam dari puncak sebelumnya (≤ 0)
  peakT: number; peakP: number;
  troughT: number; troughP: number;
  recoveryT: number | null; // pertama kali kembali ≥ puncak itu; null = belum pulih dalam rentang
  underwater: { t: number; v: number }[]; // P_t / puncak sejauh ini − 1
}
export function maxDrawdown(pts: PricePoint[]): Drawdown {
  if (!pts.length) throw new Error("Deret kosong.");
  let peak = pts[0], best: Drawdown = { dd: 0, peakT: pts[0].t, peakP: pts[0].p, troughT: pts[0].t, troughP: pts[0].p, recoveryT: null, underwater: [] };
  const uw: { t: number; v: number }[] = [];
  for (const p of pts) {
    if (p.p > peak.p) peak = p;
    const d = p.p / peak.p - 1;
    uw.push({ t: p.t, v: d });
    if (d < best.dd) best = { ...best, dd: d, peakT: peak.t, peakP: peak.p, troughT: p.t, troughP: p.p };
  }
  const rec = pts.find((p) => p.t > best.troughT && p.p >= best.peakP);
  return { ...best, recoveryT: best.dd < 0 && rec ? rec.t : null, underwater: uw };
}

/**
 * Rasio Sharpe ex post sederhana (Sharpe 1994): rata-rata return selisih (return − bebas risiko) ÷ simpangan bakunya,
 * dari return SEDERHANA per periode, disetahunkan dengan √(periode per tahun). `rfAnnual` mis. 0,04 = 4% per tahun.
 */
export function sharpe(simple: number[], ppy: number, rfAnnual = 0): number {
  const rf = (1 + rfAnnual) ** (1 / ppy) - 1;
  const d = simple.map((r) => r - rf);
  return (mean(d) / stdev(d)) * Math.sqrt(ppy);
}

/** Koefisien korelasi Pearson. */
export function pearson(x: number[], y: number[]): number {
  if (x.length !== y.length || x.length < 3) return NaN;
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxy / Math.sqrt(sxx * syy);
}

/**
 * Korelasi log return dua aset pada grid yang SAMA. Hanya tanggal grid yang punya harga segar (≤ `maxStaleDays`) di
 * KEDUA deret yang dipakai; return dihitung antar titik berurutan yang lolos, sehingga periode keduanya selalu sejajar.
 */
export function alignedReturns(a: PricePoint[], b: PricePoint[], start: number, end: number, stepDays: number, maxStaleDays: number): { t: number; ra: number; rb: number }[] {
  const pts: { t: number; pa: number; pb: number }[] = [];
  for (let t = dayStart(start); t <= dayStart(end); t += stepDays * DAY) {
    const x = priceAt(a, t), y = priceAt(b, t);
    if (!x || !y || (t - x.t) / DAY > maxStaleDays || (t - y.t) / DAY > maxStaleDays) continue;
    pts.push({ t, pa: x.p, pb: y.p });
  }
  return pts.slice(1).map((p, i) => ({ t: p.t, ra: Math.log(p.pa / pts[i].pa), rb: Math.log(p.pb / pts[i].pb) }));
}

/** Korelasi bergulir: Pearson atas `window` return terakhir pada tiap titik. Jendela yang salah satu deretnya tidak bergerak dilewati. */
export function rollingCorrelation(rs: { t: number; ra: number; rb: number }[], window: number): { t: number; v: number }[] {
  const out: { t: number; v: number }[] = [];
  for (let i = window - 1; i < rs.length; i++) {
    const w = rs.slice(i - window + 1, i + 1);
    const v = pearson(w.map((x) => x.ra), w.map((x) => x.rb));
    if (Number.isFinite(v)) out.push({ t: rs[i].t, v }); // jendela tanpa gerak (σ = 0): korelasi tidak terdefinisi, dilewati
  }
  return out;
}

export interface RiskSummary {
  n: number; // jumlah return
  stepDays: number;
  totalLog: number; // Σ log return = ln(P_akhir/P_awal)
  meanLog: number;
  vol: number; // tahunan
  kurt: number;
  sharpe: number;
  best: Ret; worst: Ret; // log return terbesar/terkecil
  dd: Drawdown;
}
export function riskSummary(pts: PricePoint[], stepDays: number, rfAnnual = 0): RiskSummary {
  if (pts.length < 4) throw new Error("Data terlalu sedikit untuk menghitung metrik (minimal 4 titik).");
  const lr = logReturns(pts), sr = simpleReturns(pts).map((x) => x.r), ppy = periodsPerYear(stepDays);
  const rs = lr.map((x) => x.r);
  let best = lr[0], worst = lr[0];
  for (const x of lr) { if (x.r > best.r) best = x; if (x.r < worst.r) worst = x; }
  return { n: lr.length, stepDays, totalLog: rs.reduce((a, b) => a + b, 0), meanLog: mean(rs), vol: annualVol(rs, ppy), kurt: excessKurtosis(rs), sharpe: sharpe(sr, ppy, rfAnnual), best, worst, dd: maxDrawdown(pts) };
}
