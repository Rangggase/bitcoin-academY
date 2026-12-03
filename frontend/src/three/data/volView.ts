// Data untuk visual Modul 4 Mahir: "permukaan 3D (terrain) volatilitas, dengan sumbu waktu, periode, dan nilai. Drawdown
// terlihat sebagai lembah." Murni, tanpa DOM/three. Semua angka = DESKRIPSI DATA MASA LALU (bukan prediksi, bukan sinyal).
//  - Baris permukaan = panjang jendela (periode) volatilitas bergulir; kolom = waktu; tinggi = volatilitas tahunan.
//  - Lembah = drawdown (harga ÷ puncak tertinggi sejauh ini − 1) pada sumbu waktu yang sama.
import { type PricePoint } from "../../core/dca";
import { logReturns, maxDrawdown, periodsPerYear } from "../../core/risk";

export const MAX_COLS = 240;

export interface VolWindow { n: number; label: string; short: string }

/** Jendela volatilitas bergulir (jumlah return) untuk grid harian atau mingguan; yang lebih dari separuh deret dilewati. */
export function windowsFor(stepDays: number, returns: number): VolWindow[] {
  const all: VolWindow[] = stepDays === 1
    ? [7, 14, 30, 60, 90, 180, 365].map((n) => ({ n, label: `${n} hari`, short: `${n} h` }))
    : [4, 8, 13, 26, 52, 104].map((n) => ({ n, label: `${n} minggu`, short: `${n} mg` }));
  return all.filter((w) => w.n * 2 <= returns);
}

/**
 * Volatilitas tahunan bergulir: simpangan baku SAMPEL (n − 1) dari `w` log return terakhir × √(periode per tahun), pada tiap
 * indeks return. Indeks sebelum jendela penuh = null. Jumlah berjalan (O(n)); dibandingkan dengan `core/risk.stdev` di uji.
 */
export function rollingVol(rs: number[], w: number, ppy: number): (number | null)[] {
  const out: (number | null)[] = new Array(rs.length).fill(null);
  if (w < 2) return out;
  let s = 0, q = 0;
  for (let i = 0; i < rs.length; i++) {
    s += rs[i]; q += rs[i] * rs[i];
    if (i >= w) { s -= rs[i - w]; q -= rs[i - w] * rs[i - w]; }
    if (i >= w - 1) out[i] = Math.sqrt(Math.max(0, (q - (s * s) / w) / (w - 1)) * ppy);
  }
  return out;
}

/** Indeks kolom merata dari 0 sampai n − 1 (ujung persis), paling banyak `max`. */
export function colIdx(n: number, max = MAX_COLS): number[] {
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  return [...new Set(Array.from({ length: max }, (_, k) => Math.round((k * (n - 1)) / (max - 1))))];
}

/** Batas atas skala tinggi: kelipatan 50% di atas volatilitas tertinggi (agar garis skala mudah dibaca). */
export const niceTop = (v: number) => Math.max(0.5, Math.ceil(v / 0.5 - 1e-9) * 0.5);
/** Skala tinggi + jarak garis skala: 25% bila puncak ≤ 100%, selain itu 50%. */
export function niceScale(v: number): { top: number; step: number } {
  if (v <= 1 + 1e-9) return { top: Math.max(0.25, Math.ceil(v / 0.25 - 1e-9) * 0.25), step: 0.25 };
  return { top: niceTop(v), step: 0.5 };
}

export interface VolSurface {
  t: number[]; // tanggal tiap return (deret penuh)
  rows: { win: VolWindow; vals: (number | null)[] }[]; // deret penuh per jendela
  dd: number[]; // drawdown pada tanggal yang sama dengan return
  ddMin: { v: number; t: number; peakT: number; recoveryT: number | null };
  maxVol: { v: number; t: number; row: number };
  stepDays: number;
}

/** Permukaan lengkap dari grid harga berjarak tetap (`core/risk.regularize`). */
export function volSurface(grid: PricePoint[], stepDays: number): VolSurface {
  if (grid.length < 16) throw new Error("Data terlalu sedikit untuk permukaan volatilitas (minimal 16 titik).");
  const lr = logReturns(grid);
  const rs = lr.map((x) => x.r);
  const ppy = periodsPerYear(stepDays);
  const wins = windowsFor(stepDays, rs.length);
  const rows = wins.map((win) => ({ win, vals: rollingVol(rs, win.n, ppy) }));
  const d = maxDrawdown(grid);
  // Drawdown diselaraskan ke tanggal return (titik harga pertama tidak punya return).
  const dd = d.underwater.slice(1).map((u) => u.v);
  let maxVol = { v: 0, t: lr[0].t, row: 0 };
  rows.forEach((r, ri) => r.vals.forEach((v, i) => { if (v !== null && v > maxVol.v) maxVol = { v, t: lr[i].t, row: ri }; }));
  return { t: lr.map((x) => x.t), rows, dd, ddMin: { v: d.dd, t: d.troughT, peakT: d.peakT, recoveryT: d.recoveryT }, maxVol, stepDays };
}

export interface VolAt { t: number; dd: number; vols: (number | null)[] }
export const volAt = (s: VolSurface, i: number): VolAt => ({ t: s.t[i], dd: s.dd[i], vols: s.rows.map((r) => r.vals[i]) });

export interface VolView {
  kind: "vol";
  dataKey: string;
  t: number[]; // tanggal per kolom (cuplikan)
  rows: { short: string; vals: number[] }[]; // −1 = jendela belum penuh
  dd: number[]; // drawdown per kolom (≤ 0)
  top: number; // volatilitas untuk tinggi penuh
  step: number; // jarak garis skala (0,25 atau 0,5)
  sel: number; // baris (jendela) yang disorot
  cursor: number | null; // kolom yang sedang dibaca
  illustration: boolean;
}

export function volView(s: VolSurface, cols: number[], scale: { top: number; step: number }, sel: number, cursor: number | null, dataKey: string, illustration: boolean): VolView {
  return {
    kind: "vol", dataKey, illustration, top: scale.top, step: scale.step, sel, cursor,
    t: cols.map((i) => s.t[i]),
    rows: s.rows.map((r) => ({ short: r.win.short, vals: cols.map((i) => r.vals[i] ?? -1) })),
    dd: cols.map((i) => s.dd[i]),
  };
}
