// Modul 4 Expert: simulasi Monte Carlo DCA dan lump sum dari return historis. Murni, tanpa jaringan, deterministik per benih.
// Hasilnya rentang KEMUNGKINAN DI BAWAH ASUMSI MODEL (return masa depan "mirip" sampel masa lalu), bukan prediksi,
// bukan sinyal, bukan saran investasi. Mengganti asumsi (metode, tren, periode sampel) mengubah hasil secara besar.
import { mulberry32 } from "./consensus";
import type { PricePoint } from "./dca";
import { logReturns, regularize } from "./risk";
import { numFmt } from "./numfmt";

export type McMethod = "bootstrap" | "blok" | "normal";
export type McDrift = "historis" | "nol";

export interface McInput {
  returns: number[]; // log return per langkah dari sampel historis
  horizon: number; // jumlah langkah (mis. minggu)
  paths: number;
  seed: number;
  method: McMethod;
  block?: number; // panjang blok untuk bootstrap blok (langkah)
  drift: McDrift; // "nol": rata-rata sampel dikurangkan, sehingga median jalur tidak naik/turun karena tren masa lalu
  keep?: number; // simpan lintasan lengkap jalur 0..keep−1 (untuk digambar); tidak mengubah urutan bilangan acak
}

export interface Band { k: number; q05: number; q25: number; q50: number; q75: number; q95: number }
export interface McResult {
  dca: Float64Array; // nilai akhir ÷ total disetor, per jalur, TERURUT naik
  lump: Float64Array; // harga akhir ÷ harga awal (beli sekaligus di awal), TERURUT naik
  bands: Band[]; // pita persentil nilai DCA ÷ disetor setelah tiap langkah
  pLossDca: number;
  pLossLump: number;
  stepMean: number; // rata-rata log return per langkah yang dipakai model (setelah pengaturan tren)
  stepSd: number;
  kept: Float32Array; // rasio DCA ÷ disetor jalur 0..keep−1 setelah tiap langkah: [jalur × horizon + langkah]
  keptN: number;
}

/** Kuantil sampel terurut dengan interpolasi linear (metode 7, bawaan R/NumPy). */
export function quantile(sorted: ArrayLike<number>, q: number): number {
  const n = sorted.length;
  if (!n) return NaN;
  const h = (n - 1) * q, lo = Math.floor(h), hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

const meanOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sdOf = (xs: number[]) => { const m = meanOf(xs); return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)); };

/**
 * Peringatan bila sampel return lebih pendek dari horizon: bootstrap lalu mengulang minggu-minggu yang sama berkali-kali,
 * jadi seluruh rentang hanya mencerminkan periode sampel itu (mis. backend hanya punya 365 hari). null = tidak perlu.
 */
export function shortSampleWarning(n: number, horizon: number): string | null {
  if (n >= horizon) return null;
  const x = numFmt({ maximumFractionDigits: 1 }).format(horizon / n);
  return `PERINGATAN: sampel hanya ${n} return mingguan, lebih pendek dari horizon ${horizon} minggu. Tiap jalur memakai ulang minggu-minggu yang sama rata-rata ±${x}× kali, jadi seluruh rentang hanya mencerminkan periode sampel itu. Anggap hasilnya sangat kasar.`;
}

export function validateMc(inp: McInput): string | null {
  if (inp.returns.length < 20) return "Sampel return terlalu sedikit (minimal 20).";
  if (!(inp.horizon >= 2 && inp.horizon <= 520)) return "Horizon harus 2–520 langkah.";
  if (!(inp.paths >= 100 && inp.paths <= 20_000)) return "Jumlah jalur harus 100–20.000.";
  if (inp.method === "blok" && !((inp.block ?? 0) >= 2 && (inp.block ?? 0) <= inp.returns.length)) return "Panjang blok tidak valid.";
  return null;
}

/**
 * Tiap jalur: harga awal 1, lalu `horizon` log return yang diambil dari model. DCA membeli 1 satuan uang di awal setiap langkah
 * (pada harga sebelum return langkah itu), lalu dinilai di akhir. Lump sum membeli `horizon` satuan sekaligus di awal.
 */
export function simulate(inp: McInput): McResult {
  const err = validateMc(inp);
  if (err) throw new Error(err);
  const H = inp.horizon, N = inp.paths, src = inp.returns, L = src.length;
  const m = meanOf(src), sd = sdOf(src);
  const shift = inp.drift === "nol" ? m : 0;
  const rnd = mulberry32(inp.seed);
  const gauss = () => { const u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const block = inp.block ?? 1;
  const ratio = new Float64Array(H * N); // [langkah][jalur]
  const dca = new Float64Array(N), lump = new Float64Array(N);
  for (let j = 0; j < N; j++) {
    let logP = 0, coins = 0, pos = 0, left = 0;
    for (let k = 0; k < H; k++) {
      coins += Math.exp(-logP); // beli 1 satuan uang pada harga saat ini
      let r: number;
      if (inp.method === "normal") r = m + sd * gauss();
      else if (inp.method === "blok") {
        if (left === 0) { pos = Math.floor(rnd() * L); left = block; }
        r = src[pos % L]; pos++; left--;
      } else r = src[Math.floor(rnd() * L)];
      logP += r - shift;
      ratio[k * N + j] = (coins * Math.exp(logP)) / (k + 1);
    }
    dca[j] = ratio[(H - 1) * N + j];
    lump[j] = Math.exp(logP);
  }
  const bands: Band[] = [];
  const col = new Float64Array(N);
  for (let k = 0; k < H; k++) {
    for (let j = 0; j < N; j++) col[j] = ratio[k * N + j];
    col.sort();
    bands.push({ k: k + 1, q05: quantile(col, 0.05), q25: quantile(col, 0.25), q50: quantile(col, 0.5), q75: quantile(col, 0.75), q95: quantile(col, 0.95) });
  }
  const K = Math.max(0, Math.min(N, Math.floor(inp.keep ?? 0)));
  const kept = new Float32Array(K * H);
  for (let j = 0; j < K; j++) for (let k = 0; k < H; k++) kept[j * H + k] = ratio[k * N + j];
  dca.sort(); lump.sort();
  const below = (a: Float64Array) => { let c = 0; for (const x of a) if (x < 1) c++; return c / a.length; };
  return { dca, lump, bands, pLossDca: below(dca), pLossLump: below(lump), stepMean: m - shift, stepSd: sd, kept, keptN: K };
}

/** Log return MINGGUAN dari tanggal mulai, pada grid yang dijangkarkan ke tanggal data (data lama BTC mingguan). */
export function weeklyReturns(pts: PricePoint[], from: number): { t0: number; t1: number; rs: number[] } {
  const anchor = pts.find((p) => p.t >= from) ?? pts[0];
  const g = regularize(pts, anchor.t, pts[pts.length - 1].t, 7).points;
  return { t0: g[0].t, t1: g[g.length - 1].t, rs: logReturns(g).map((x) => x.r) };
}
