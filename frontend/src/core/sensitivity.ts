// Modul 4 Expert: analisis sensitivitas DCA terhadap tanggal mulai dan interval, serta demonstrasi overfitting
// ("hari beli terbaik"). Murni, tanpa jaringan. Deskripsi data masa lalu, bukan saran dan bukan sinyal.
import { maxGapDays } from "./backtest";
import { mulberry32 } from "./consensus";
import { DAY, type Interval, type PricePoint, dca, priceAt } from "./dca";
import { quantile } from "./montecarlo";

export const INTERVALS: Interval[] = ["harian", "mingguan", "bulanan"];
/** Nominal per pembelian untuk anggaran bulanan yang sama: harian ×12/365, mingguan ×12·7/365, bulanan ×1. */
export const perBuy = (monthly: number, iv: Interval) => (iv === "harian" ? (monthly * 12) / 365 : iv === "mingguan" ? (monthly * 12 * 7) / 365 : monthly);

export interface SensRow { start: number; end: number; change: Record<Interval, number> }
export interface SensStat { min: number; q25: number; median: number; q75: number; max: number; lossShare: number }
export interface SensResult {
  rows: SensRow[];
  stats: Record<Interval, SensStat>;
  startSpread: number; // median (antar interval) dari selisih hasil terbaik−terburuk ANTAR TANGGAL MULAI
  intervalSpread: number; // median (antar tanggal mulai) dari selisih hasil terbaik−terburuk ANTAR INTERVAL
  maxGapDays: number; // harga basi terjauh yang terpakai (data lama mingguan)
}

/** Tanggal mulai: tanggal 1 tiap bulan dari `from`, selama mulai + horizon masih di dalam data. */
export function monthlyStarts(from: number, lastT: number, horizonDays: number): number[] {
  const d = new Date(from * 1000);
  const out: number[] = [];
  for (let i = 0; ; i++) {
    const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 1) / 1000;
    if (t < from) continue;
    if (t + horizonDays * DAY > lastT) break;
    out.push(t);
  }
  return out;
}

export function startSensitivity(pts: PricePoint[], from: number, horizonDays: number, monthly: number): SensResult {
  if (pts.length < 2) throw new Error("Belum ada data harga.");
  const starts = monthlyStarts(Math.max(from, pts[0].t), pts[pts.length - 1].t, horizonDays);
  if (starts.length < 3) throw new Error("Rentang terlalu pendek untuk horizon ini.");
  let gap = 0;
  const rows: SensRow[] = starts.map((s) => {
    const end = s + horizonDays * DAY;
    const change = {} as Record<Interval, number>;
    for (const iv of INTERVALS) {
      const r = dca(pts, { amount: perBuy(monthly, iv), interval: iv, start: s, end });
      change[iv] = r.change;
      gap = Math.max(gap, r.maxGapDays);
    }
    return { start: s, end, change };
  });
  const stats = {} as Record<Interval, SensStat>;
  for (const iv of INTERVALS) {
    const xs = Float64Array.from(rows.map((r) => r.change[iv])).sort();
    stats[iv] = { min: xs[0], q25: quantile(xs, 0.25), median: quantile(xs, 0.5), q75: quantile(xs, 0.75), max: xs[xs.length - 1], lossShare: rows.filter((r) => r.change[iv] < 0).length / rows.length };
  }
  const med = (a: number[]) => quantile(Float64Array.from(a).sort(), 0.5);
  const startSpread = med(INTERVALS.map((iv) => stats[iv].max - stats[iv].min));
  const intervalSpread = med(rows.map((r) => Math.max(...INTERVALS.map((iv) => r.change[iv])) - Math.min(...INTERVALS.map((iv) => r.change[iv]))));
  return { rows, stats, startSpread, intervalSpread, maxGapDays: gap };
}

// ---------- Overfitting: "hari beli terbaik" ----------
export const WEEKDAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** Rata-rata biaya DCA mingguan (nominal tetap) bila selalu membeli pada hari `wd` (0 = Minggu) di [start, end). */
export function weekdayAvgCost(pts: PricePoint[], start: number, end: number, wd: number): number {
  let t = Math.floor(start / DAY) * DAY;
  while (new Date(t * 1000).getUTCDay() !== wd) t += DAY;
  let n = 0, coins = 0;
  for (; t < end; t += 7 * DAY) {
    const p = priceAt(pts, t);
    if (!p) continue;
    n++; coins += 1 / p.p;
  }
  return n / coins;
}

export interface WeekdayRow { wd: number; inRel: number; outRel: number } // rata-rata biaya relatif terhadap rata-rata 7 hari (− = lebih murah)
export interface WeekdayResult { rows: WeekdayRow[]; bestIn: number; bestInOutRank: number; split: number }

/** Pilih hari termurah di paruh pertama (in-sample), lalu lihat peringkatnya di paruh kedua (out-of-sample). */
export function weekdayStudy(pts: PricePoint[], start: number, end: number): WeekdayResult {
  if (maxGapDays(pts, start, end) > 1) throw new Error("Studi hari beli butuh data HARIAN di seluruh rentang.");
  const split = Math.floor((start + (end - start) / 2) / DAY) * DAY;
  const rel = (a: number, b: number) => {
    const c = WEEKDAYS.map((_, wd) => weekdayAvgCost(pts, a, b, wd));
    const m = c.reduce((x, y) => x + y, 0) / 7;
    return c.map((x) => x / m - 1);
  };
  const ins = rel(start, split), outs = rel(split, end);
  const rows = WEEKDAYS.map((_, wd) => ({ wd, inRel: ins[wd], outRel: outs[wd] }));
  const bestIn = rows.reduce((a, b) => (b.inRel < a.inRel ? b : a)).wd;
  const bestInOutRank = 1 + rows.filter((r) => r.outRel < rows[bestIn].outRel).length;
  return { rows, bestIn, bestInOutRank, split };
}

export interface RandomWeekdayResult { trials: number; keptBest: number; meanInAdv: number; meanOutAdv: number }
/**
 * Uji acak: harga harian dibuat dari return yang diacak (urutan hari tidak bermakna), jadi TIDAK ADA hari yang benar-benar
 * lebih murah. Tetap saja hari "terbaik" di paruh pertama tampak unggul; di paruh kedua keunggulannya hilang.
 */
export function randomWeekdayTrials(dailyReturns: number[], days: number, trials: number, seed: number): RandomWeekdayResult {
  if (dailyReturns.length < 20 || days < 56) throw new Error("Sampel atau panjang simulasi terlalu kecil.");
  const rnd = mulberry32(seed);
  const T0 = Date.UTC(2001, 0, 1) / 1000;
  let kept = 0, inAdv = 0, outAdv = 0;
  for (let k = 0; k < trials; k++) {
    const pts: PricePoint[] = [];
    let lp = 0;
    for (let i = 0; i < days; i++) { pts.push({ t: T0 + i * DAY, p: Math.exp(lp) }); lp += dailyReturns[Math.floor(rnd() * dailyReturns.length)]; }
    const r = weekdayStudy(pts, T0, T0 + days * DAY);
    if (r.bestInOutRank === 1) kept++;
    inAdv += r.rows[r.bestIn].inRel;
    outAdv += r.rows[r.bestIn].outRel;
  }
  return { trials, keptBest: kept / trials, meanInAdv: inAdv / trials, meanOutAdv: outAdv / trials };
}
