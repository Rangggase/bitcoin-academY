// Modul 4 Menengah: DCA vs beli sekaligus (lump sum), dan konversi harga ke Rupiah. Murni, tanpa jaringan.
// SIMULASI EDUKATIF atas data masa lalu: bukan saran investasi, bukan sinyal beli/jual, bukan prediksi.
import { DAY, type DcaInput, type DcaResult, type PricePoint, dca, priceAt } from "./dca";

/** Harga BTC dalam Rupiah = harga USD × kurs USD/IDR terakhir yang diketahui pada/sebelum hari itu. */
export function convertSeries(btcUsd: PricePoint[], usdIdr: PricePoint[]): { points: PricePoint[]; skipped: number; maxGapDays: number } {
  const points: PricePoint[] = [];
  let skipped = 0, maxGap = 0;
  for (const b of btcUsd) {
    const r = priceAt(usdIdr, b.t);
    if (!r) { skipped++; continue; }
    points.push({ t: b.t, p: Math.round(b.p * r.p * 100) / 100 });
    maxGap = Math.max(maxGap, (b.t - r.t) / DAY);
  }
  return { points, skipped, maxGapDays: maxGap };
}

export interface LumpResult {
  t: number; // tanggal beli (sama dengan pembelian DCA pertama)
  priceT: number;
  price: number;
  invested: number; // sama dengan total setoran DCA
  btc: number;
  endT: number;
  endPrice: number;
  value: number;
  change: number;
}

export interface SeriesPoint {
  t: number;
  dcaInvested: number;
  dcaValue: number;
  lumpValue: number;
}

export interface Worst {
  t: number;
  ratio: number; // nilai / setoran − 1 pada titik terburuk (≤ 0 bila pernah rugi di atas kertas)
}

export interface Comparison {
  dca: DcaResult;
  lump: LumpResult;
  series: SeriesPoint[];
  diff: number; // nilai lump sum − nilai DCA pada tanggal akhir
  lumpAheadShare: number; // porsi titik di mana nilai lump sum > nilai DCA
  dcaWorst: Worst;
  lumpWorst: Worst;
}

const dayStart = (t: number) => Math.floor(t / DAY) * DAY;

/**
 * Bandingkan dua cara menempatkan JUMLAH UANG YANG SAMA: DCA (dicicil sesuai jadwal) vs lump sum (seluruhnya pada tanggal
 * pembelian DCA pertama, dengan harga yang sama). Uang DCA yang belum dibelikan dianggap diam (tanpa bunga).
 */
export function compareDcaLump(points: PricePoint[], inp: DcaInput): Comparison {
  const d = dca(points, inp);
  if (!d.purchases.length) throw new Error("Tidak ada pembelian di dalam rentang data.");
  const first = d.purchases[0];
  const lumpBtc = d.invested / first.price;
  const lump: LumpResult = {
    t: first.t, priceT: first.priceT, price: first.price, invested: d.invested, btc: lumpBtc,
    endT: d.endT, endPrice: d.endPrice, value: lumpBtc * d.endPrice, change: (lumpBtc * d.endPrice) / d.invested - 1,
  };
  const series: SeriesPoint[] = [];
  let i = 0, inv = 0, coins = 0, ahead = 0;
  let dcaWorst: Worst = { t: first.t, ratio: 0 }, lumpWorst: Worst = { t: first.t, ratio: 0 };
  const s0 = dayStart(first.t), e0 = dayStart(inp.end);
  for (const pt of points) {
    if (pt.t < s0 || pt.t > e0) continue;
    while (i < d.purchases.length && d.purchases[i].t <= pt.t) { inv += d.purchases[i].usd; coins += d.purchases[i].btc; i++; }
    const sp = { t: pt.t, dcaInvested: inv, dcaValue: coins * pt.p, lumpValue: lumpBtc * pt.p };
    series.push(sp);
    if (sp.lumpValue > sp.dcaValue) ahead++;
    if (inv > 0 && sp.dcaValue / inv - 1 < dcaWorst.ratio) dcaWorst = { t: pt.t, ratio: sp.dcaValue / inv - 1 };
    if (sp.lumpValue / d.invested - 1 < lumpWorst.ratio) lumpWorst = { t: pt.t, ratio: sp.lumpValue / d.invested - 1 };
  }
  return { dca: d, lump, series, diff: lump.value - d.value, lumpAheadShare: series.length ? ahead / series.length : 0, dcaWorst, lumpWorst };
}
