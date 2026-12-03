// Modul 4 Menengah: cuplik deret perbandingan DCA vs lump sum (core/compare) untuk dua jalur cahaya 3D, dan baca nilai
// pada posisi pemutaran. Murni, dites. SIMULASI EDUKATIF atas data masa lalu, bukan saran investasi.
import type { Comparison, SeriesPoint } from "../../core/compare";
import type { RaceView } from "./levelViews";

export const MAX_SAMPLES = 600;

/** Indeks cuplikan merata (selalu memuat indeks pertama dan terakhir), naik tegas. */
export function sampleIdx(n: number, max = MAX_SAMPLES): number[] {
  if (n <= 0) return [];
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  for (let k = 0; k < max; k++) out.push(Math.round((k * (n - 1)) / (max - 1)));
  return out;
}

export interface RaceAt {
  t: number;
  invested: number; // setoran DCA sampai tanggal ini
  total: number;
  dca: number;
  lump: number;
  diff: number; // lump − DCA
  done: boolean;
}

/** Nilai pada titik deret ke-i (indeks deret penuh). i = terakhir mengembalikan angka akhir persis dari core/compare. */
export function raceAt(c: Comparison, i: number): RaceAt {
  const n = c.series.length;
  const k = Math.max(0, Math.min(n - 1, Math.floor(i)));
  if (k === n - 1) return { t: c.dca.endT, invested: c.dca.invested, total: c.lump.invested, dca: c.dca.value, lump: c.lump.value, diff: c.diff, done: true };
  const s: SeriesPoint = c.series[k];
  return { t: s.t, invested: s.dcaInvested, total: c.lump.invested, dca: s.dcaValue, lump: s.lumpValue, diff: s.lumpValue - s.dcaValue, done: false };
}

export function raceView(c: Comparison, idx: number[], head: number, dataKey: string, illustration: boolean): RaceView {
  const pick = <T>(f: (s: SeriesPoint) => T) => idx.map((i) => f(c.series[i]));
  const dca = pick((s) => s.dcaValue), lump = pick((s) => s.lumpValue), invested = pick((s) => s.dcaInvested);
  let maxV = c.lump.invested;
  for (const s of c.series) maxV = Math.max(maxV, s.dcaValue, s.lumpValue);
  return { kind: "race", dataKey, t: pick((s) => s.t), dca, lump, invested, total: c.lump.invested, maxV, head: Math.max(0, Math.min(idx.length - 1, Math.floor(head))), illustration };
}
