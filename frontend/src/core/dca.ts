// Modul 4 Pemula: kalkulator DCA (dollar-cost averaging) atas histori harga. Murni, tanpa jaringan.
// Ini SIMULASI EDUKATIF atas data masa lalu, bukan saran investasi dan bukan prediksi.

export const DAY = 86_400;
export type Interval = "harian" | "mingguan" | "bulanan";

/** Satu titik harga: t = awal hari UTC (detik unix), p = harga USD. Terurut naik menurut t. */
export interface PricePoint {
  t: number;
  p: number;
}

/** Harga terakhir yang diketahui pada atau sebelum waktu t (pencarian biner). null bila t sebelum data pertama. */
export function priceAt(points: PricePoint[], t: number): PricePoint | null {
  let lo = 0, hi = points.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans < 0 ? null : points[ans];
}

const dayStart = (t: number) => Math.floor(t / DAY) * DAY;

/** Tanggal pembelian dari start sampai end (inklusif). Bulanan: tanggal yang sama tiap bulan, dipotong ke akhir bulan. */
export function schedule(start: number, end: number, interval: Interval, maxCount = 10_000): number[] {
  const s = dayStart(start), e = dayStart(end);
  if (e < s) return [];
  const out: number[] = [];
  if (interval === "bulanan") {
    const d0 = new Date(s * 1000);
    const day = d0.getUTCDate();
    for (let i = 0; out.length < maxCount; i++) {
      const y = d0.getUTCFullYear(), m = d0.getUTCMonth() + i;
      const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const t = Date.UTC(y, m, Math.min(day, last)) / 1000;
      if (t > e) break;
      out.push(t);
    }
    return out;
  }
  const step = interval === "harian" ? DAY : 7 * DAY;
  for (let t = s; t <= e && out.length < maxCount; t += step) out.push(t);
  return out;
}

export interface Purchase {
  t: number; // tanggal rencana beli
  priceT: number; // tanggal harga yang dipakai (≤ t)
  price: number;
  usd: number;
  btc: number;
}

export interface DcaInput {
  amount: number; // USD per pembelian
  interval: Interval;
  start: number;
  end: number;
}

export interface DcaResult {
  purchases: Purchase[];
  skipped: number; // tanggal sebelum data pertama (tidak dihitung)
  invested: number;
  btc: number;
  endT: number; // tanggal harga penilaian (≤ end)
  endPrice: number;
  value: number;
  change: number; // value / invested − 1
  avgCost: number; // invested / btc
  maxGapDays: number; // jarak terjauh antara tanggal beli dan tanggal harga yang tersedia
}

export function validateDca(points: PricePoint[], inp: DcaInput): string | null {
  if (!points.length) return "Belum ada data harga.";
  if (!(inp.amount > 0) || !Number.isFinite(inp.amount)) return "Nominal per pembelian harus lebih dari 0.";
  if (!(inp.end > inp.start)) return "Tanggal akhir harus setelah tanggal mulai.";
  if (inp.end < points[0].t) return "Rentang tanggal sebelum data harga pertama.";
  if (inp.start > points[points.length - 1].t) return "Tanggal mulai sesudah data harga terakhir.";
  return null;
}

export function dca(points: PricePoint[], inp: DcaInput): DcaResult {
  const err = validateDca(points, inp);
  if (err) throw new Error(err);
  const purchases: Purchase[] = [];
  let skipped = 0, invested = 0, btc = 0, maxGap = 0;
  for (const t of schedule(inp.start, inp.end, inp.interval)) {
    const pp = priceAt(points, t);
    if (!pp) { skipped++; continue; }
    const coins = inp.amount / pp.p;
    purchases.push({ t, priceT: pp.t, price: pp.p, usd: inp.amount, btc: coins });
    invested += inp.amount;
    btc += coins;
    maxGap = Math.max(maxGap, (t - pp.t) / DAY);
  }
  const endP = priceAt(points, dayStart(inp.end))!;
  const value = btc * endP.p;
  return {
    purchases, skipped, invested, btc, endT: endP.t, endPrice: endP.p, value,
    change: invested > 0 ? value / invested - 1 : 0,
    avgCost: btc > 0 ? invested / btc : 0,
    maxGapDays: maxGap,
  };
}

/** Deret untuk grafik: total disetor dan nilai portofolio pada setiap titik harga di dalam rentang. */
export function dcaSeries(points: PricePoint[], r: DcaResult, start: number, end: number): { t: number; invested: number; value: number }[] {
  const out: { t: number; invested: number; value: number }[] = [];
  let i = 0, inv = 0, coins = 0;
  for (const pt of points) {
    if (pt.t < dayStart(start) || pt.t > dayStart(end)) continue;
    while (i < r.purchases.length && r.purchases[i].t <= pt.t) { inv += r.purchases[i].usd; coins += r.purchases[i].btc; i++; }
    out.push({ t: pt.t, invested: inv, value: coins * pt.p });
  }
  return out;
}

/** Ringkasan deret harga untuk teks alternatif grafik. */
export function summarize(points: PricePoint[]): { first: PricePoint; last: PricePoint; min: PricePoint; max: PricePoint; change: number } | null {
  if (!points.length) return null;
  let min = points[0], max = points[0];
  for (const p of points) { if (p.p < min.p) min = p; if (p.p > max.p) max = p; }
  const first = points[0], last = points[points.length - 1];
  return { first, last, min, max, change: last.p / first.p - 1 };
}
