// Data untuk visual Modul 4 Expert: "Monte Carlo sebagai ratusan jalur tipis yang menyebar (fan chart), dengan pita
// persentil yang lebih terang". Murni, tanpa DOM/three. Hasilnya rentang KEMUNGKINAN DI BAWAH ASUMSI MODEL (core/montecarlo),
// bukan prediksi, bukan sinyal, bukan saran investasi.
import { type Band, type McResult, quantile } from "../../core/montecarlo";

/** Jumlah jalur tipis yang digambar (dari seluruh jalur simulasi; pita persentil dihitung dari SEMUA jalur). */
export const DRAWN = 300;

/** Persentil hasil akhir (semua jalur) yang menentukan tinggi bidang; jalur tipis di luarnya terpotong di tepi bidang. */
export const RANGE_Q = 0.01;

/** Rentang sumbu nilai dalam log(rasio): semua pita 5–95, persentil 1–99 hasil akhir SEMUA jalur, dan impas (rasio 1), ditambah 4%.
 *  Tidak memakai jalur tipis terekstrem, agar satu jalur langka tidak memampatkan kipas. */
export function fanRange(bands: Band[], finals: ArrayLike<number>): { lo: number; hi: number } {
  let lo = 0, hi = 0;
  for (const b of bands) { lo = Math.min(lo, Math.log(b.q05)); hi = Math.max(hi, Math.log(b.q95)); }
  if (finals.length) {
    const a = quantile(finals, RANGE_Q), b = quantile(finals, 1 - RANGE_Q);
    if (a > 0) lo = Math.min(lo, Math.log(a));
    if (b > 0) hi = Math.max(hi, Math.log(b));
  }
  const pad = (hi - lo) * 0.04 || 0.1;
  return { lo: lo - pad, hi: hi + pad };
}

const CANDIDATES = [0.05, 0.1, 0.25, 0.5, 1, 2, 3, 5, 10, 20, 50, 100];
/** Garis skala (rasio nilai ÷ disetor) di dalam rentang log; impas (1) selalu ada; paling banyak `max`, merata di skala log. */
export function fanTicks(lo: number, hi: number, max = 5): number[] {
  const inside = CANDIDATES.filter((c) => Math.log(c) >= lo && Math.log(c) <= hi);
  if (inside.length <= max) return inside;
  const others = inside.filter((c) => c !== 1);
  const pick = new Set([1]);
  for (let i = 0; i < max - 1; i++) pick.add(others[Math.round((i * (others.length - 1)) / Math.max(1, max - 2))]);
  return [...pick].sort((a, b) => a - b);
}

/** Pita pada langkah k (0 = awal, semua rasio 1; k = 1..H = setelah langkah ke-k). */
export function fanAt(r: McResult, k: number): Band {
  if (k <= 0) return { k: 0, q05: 1, q25: 1, q50: 1, q75: 1, q95: 1 };
  return r.bands[Math.min(k, r.bands.length) - 1];
}

export interface FanView {
  kind: "fan";
  dataKey: string;
  steps: number; // horizon (langkah)
  kept: Float32Array; // [jalur × steps + langkah], rasio DCA ÷ disetor
  keptN: number;
  q05: number[]; q25: number[]; q50: number[]; q75: number[]; q95: number[]; // per langkah 1..steps
  lo: number; hi: number; // rentang log(rasio)
  ticks: number[]; // rasio untuk garis skala
  head: number; // jumlah langkah yang sudah "menyebar" (0..steps)
  illustration: boolean;
}

export function fanView(r: McResult, head: number, dataKey: string, illustration: boolean): FanView {
  const { lo, hi } = fanRange(r.bands, r.dca);
  const pick = (f: (b: Band) => number) => r.bands.map(f);
  return {
    kind: "fan", dataKey, illustration, steps: r.bands.length, kept: r.kept, keptN: r.keptN,
    q05: pick((b) => b.q05), q25: pick((b) => b.q25), q50: pick((b) => b.q50), q75: pick((b) => b.q75), q95: pick((b) => b.q95),
    lo, hi, ticks: fanTicks(lo, hi), head: Math.max(0, Math.min(r.bands.length, head)),
  };
}
