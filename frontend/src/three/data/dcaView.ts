// Modul 4 Pemula: kelompokkan pembelian DCA (core/dca) ke kolom kalender untuk tumpukan koin 3D, dan hitung hasil
// sementara saat pemutaran. Murni, dites. SIMULASI EDUKATIF atas data masa lalu, bukan saran investasi.
import type { DcaResult } from "../../core/dca";
import type { DcaColView, DcaView } from "./levelViews";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const monthIndex = (t: number) => { const d = new Date(t * 1000); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };

/** Lebar kolom (bulan) agar jumlah kolom tetap sedikit: ≤ 13 bulan → 1, ≤ 3¼ tahun → 3, ≤ 6½ tahun → 6, selebihnya 12. */
export function monthsPerCol(start: number, end: number): 1 | 3 | 6 | 12 {
  const span = monthIndex(end) - monthIndex(start) + 1;
  return span <= 13 ? 1 : span <= 39 ? 3 : span <= 78 ? 6 : 12;
}

export function colLabel(mi: number, m: 1 | 3 | 6 | 12): { label: string; short: string } {
  const y = Math.floor(mi / 12), mo = mi % 12;
  if (m === 1) return { label: `${MONTHS[mo]} ${y}`, short: `${MONTHS[mo]} ${String(y).slice(2)}` };
  if (m === 3) return { label: `Kuartal ${mo / 3 + 1} ${y}`, short: `K${mo / 3 + 1} ${String(y).slice(2)}` };
  if (m === 6) return { label: `Semester ${mo / 6 + 1} ${y}`, short: `S${mo / 6 + 1} ${String(y).slice(2)}` };
  return { label: `Tahun ${y}`, short: String(y) };
}

export const COL_UNIT: Record<1 | 3 | 6 | 12, string> = { 1: "bulan", 3: "kuartal", 6: "semester", 12: "tahun" };

/** Kolom kalender dari tanggal mulai sampai akhir (termasuk kolom kosong), dan kolom tujuan tiap pembelian. */
export function dcaColumns(r: DcaResult, start: number, end: number): { m: 1 | 3 | 6 | 12; cols: DcaColView[]; coins: { col: number; btc: number }[] } {
  const m = monthsPerCol(start, end);
  const first = Math.floor(monthIndex(start) / m) * m; // kuartal/semester/tahun mengikuti kalender
  const last = monthIndex(end);
  const cols: DcaColView[] = [];
  for (let mi = first; mi <= last; mi += m) {
    const { label, short } = colLabel(mi, m);
    cols.push({ key: `c${mi}`, label, short, start: Date.UTC(Math.floor(mi / 12), mi % 12, 1) / 1000, count: 0, usd: 0, btc: 0, minPrice: Infinity, maxPrice: 0 });
  }
  const coins = r.purchases.map((p) => {
    const col = Math.min(cols.length - 1, Math.max(0, Math.floor((monthIndex(p.t) - first) / m)));
    const c = cols[col];
    c.count++; c.usd += p.usd; c.btc += p.btc;
    c.minPrice = Math.min(c.minPrice, p.price); c.maxPrice = Math.max(c.maxPrice, p.price);
    return { col, btc: p.btc };
  });
  for (const c of cols) if (!c.count) c.minPrice = 0;
  return { m, cols, coins };
}

export interface DcaProgress {
  k: number; // pembelian yang sudah terjadi
  n: number;
  invested: number;
  btc: number;
  /** Nilai BTC terkumpul pada harga tanggal penilaian (akhir: harga tanggal akhir; sementara: harga pembelian ke-k). */
  value: number;
  valueT: number;
  price: number;
  change: number;
  done: boolean;
}

/** BTC kumulatif setelah i pembelian (cum[0] = 0). */
export function cumulativeBtc(r: DcaResult): number[] {
  const cum = [0];
  for (const p of r.purchases) cum.push(cum[cum.length - 1] + p.btc);
  return cum;
}

/** Hasil sementara setelah k pembelian. k = n mengembalikan angka persis dari core/dca (sama dengan kalkulator). */
export function dcaProgress(r: DcaResult, cum: number[], k: number): DcaProgress {
  const n = r.purchases.length;
  const kk = Math.max(0, Math.min(n, Math.floor(k)));
  if (kk === n) return { k: n, n, invested: r.invested, btc: r.btc, value: r.value, valueT: r.endT, price: r.endPrice, change: r.change, done: true };
  if (kk === 0) return { k: 0, n, invested: 0, btc: 0, value: 0, valueT: r.purchases[0]?.priceT ?? r.endT, price: r.purchases[0]?.price ?? r.endPrice, change: 0, done: false };
  const p = r.purchases[kk - 1];
  let invested = 0;
  for (let i = 0; i < kk; i++) invested += r.purchases[i].usd;
  const btc = cum[kk];
  const value = btc * p.price;
  return { k: kk, n, invested, btc, value, valueT: p.priceT, price: p.price, change: invested > 0 ? value / invested - 1 : 0, done: false };
}

/** Indeks pembelian terakhir (eksklusif) di akhir kolom berikutnya setelah k; dipakai tombol "Satu kolom". */
export function nextColEnd(coins: { col: number }[], k: number): number {
  const n = coins.length;
  if (k >= n) return coins.length ? coinsEndOf(coins, coins[0].col) : 0;
  const c = coins[k].col;
  return coinsEndOf(coins, c);
}
function coinsEndOf(coins: { col: number }[], col: number): number {
  let i = 0;
  while (i < coins.length && coins[i].col <= col) i++;
  return i;
}

export function dcaView(r: DcaResult, start: number, end: number, shown: number, dataKey: string, illustration: boolean): DcaView {
  const { cols, coins } = dcaColumns(r, start, end);
  return { kind: "dca", dataKey, cols, coins, shown: Math.max(0, Math.min(coins.length, Math.floor(shown))), maxColBtc: Math.max(0, ...cols.map((c) => c.btc)), illustration };
}
