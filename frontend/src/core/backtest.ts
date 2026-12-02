// Modul 4 Mahir: backtest ATURAN CONTOH dengan pencegahan look-ahead bias, plus fee dan slippage. Murni, tanpa jaringan.
// Aturan di sini adalah bahan belajar tentang cara backtest bisa menyesatkan. Bukan strategi yang disarankan, bukan sinyal
// beli/jual, bukan saran investasi. Hasil atas data masa lalu tidak menjamin apa pun tentang masa depan.
import { DAY, type Interval, type PricePoint, schedule } from "./dca";

/** Dilempar saat aturan membaca data yang belum ada pada waktu keputusan. */
export class LookAheadError extends Error {
  constructor(readonly decisionT: number, readonly requestedT: number) {
    super(`LOOK-AHEAD: keputusan untuk ${iso(decisionT)} mencoba membaca harga ${iso(requestedT)}, padahal saat itu hanya data sampai ${iso(decisionT - DAY)} yang tersedia.`);
    this.name = "LookAheadError";
  }
}
const iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);

/**
 * Jendela data masa lalu. Keputusan untuk hari ke-i hanya boleh memakai data s.d. hari i−1 (harga hari i adalah harga
 * penutupan yang baru diketahui di akhir hari). Membaca indeks > i−1 melempar LookAheadError, kecuali mode "curang"
 * dinyalakan untuk demonstrasi; setiap intipan ke masa depan tetap dihitung.
 */
export class PastView {
  peeks = 0;
  constructor(private readonly pts: PricePoint[], readonly decisionIdx: number, private readonly allowFuture = false) {}
  get cutoff(): number { return this.decisionIdx - 1; }
  get decisionT(): number { return this.pts[this.decisionIdx].t; }
  get length(): number { return this.pts.length; }
  at(i: number): PricePoint {
    if (i < 0 || i >= this.pts.length) throw new RangeError("indeks di luar data");
    if (i > this.cutoff) {
      if (!this.allowFuture) throw new LookAheadError(this.decisionT, this.pts[i].t);
      this.peeks++;
    }
    return this.pts[i];
  }
  /** Rata-rata harga `n` hari yang berakhir di indeks `end` (bawaan: hari terakhir yang boleh dibaca). null bila riwayat kurang. */
  mean(n: number, end = this.cutoff): number | null {
    if (end - n + 1 < 0) return null;
    let s = 0;
    for (let i = end - n + 1; i <= end; i++) s += this.at(i).p;
    return s / n;
  }
}

export interface Decision { spend: number; execIdx: number; note?: "riwayat-kurang" }
export interface Rule {
  id: RuleId;
  label: string;
  honest: boolean; // false = sengaja memakai data masa depan (contoh look-ahead)
  explain: string;
  decide(v: PastView, base: number): Decision;
}
export type RuleId = "dca" | "ma" | "ma-bocor" | "terendah";
export const MA_DAYS = 200;

export const RULES: Record<RuleId, Rule> = {
  dca: {
    id: "dca", label: "DCA tetap", honest: true,
    explain: "Setor jumlah yang sama pada setiap jadwal; tidak membaca harga sama sekali.",
    decide: (v, base) => ({ spend: base, execIdx: v.decisionIdx }),
  },
  ma: {
    id: "ma", label: `Aturan contoh: rata-rata ${MA_DAYS} hari (jujur)`, honest: true,
    explain: `Bila harga KEMARIN di bawah rata-rata ${MA_DAYS} hari s.d. kemarin, setor 2×; selain itu 0,5×. Hanya memakai data yang sudah ada saat keputusan.`,
    decide: (v, base) => {
      const ma = v.mean(MA_DAYS);
      if (ma === null) return { spend: base, execIdx: v.decisionIdx, note: "riwayat-kurang" };
      return { spend: v.at(v.cutoff).p < ma ? 2 * base : 0.5 * base, execIdx: v.decisionIdx };
    },
  },
  "ma-bocor": {
    id: "ma-bocor", label: `Aturan yang sama, BOCOR satu hari`, honest: false,
    explain: `Sama, tetapi memakai harga HARI INI (yang baru diketahui di akhir hari) dan rata-rata yang ikut memuatnya, lalu membeli di harga itu. Kesalahan "off-by-one" yang umum.`,
    decide: (v, base) => {
      const ma = v.mean(MA_DAYS, v.decisionIdx);
      if (ma === null) return { spend: base, execIdx: v.decisionIdx, note: "riwayat-kurang" };
      return { spend: v.at(v.decisionIdx).p < ma ? 2 * base : 0.5 * base, execIdx: v.decisionIdx };
    },
  },
  terendah: {
    id: "terendah", label: "Beli di harga terendah 7 hari ke depan (MUSTAHIL)", honest: false,
    explain: "Menunggu sampai hari termurah dalam 7 hari mulai hari jadwal. Hanya bisa dihitung dengan melihat masa depan.",
    decide: (v, base) => {
      let best = v.decisionIdx;
      for (let i = v.decisionIdx; i < Math.min(v.length, v.decisionIdx + 7); i++) if (v.at(i).p < v.at(best).p) best = i;
      return { spend: base, execIdx: best };
    },
  },
};

export interface Costs {
  feePct: number; // mis. 0,005 = 0,5% dari nilai order
  feeFixed: number; // biaya tetap per order (mata uang setoran)
  slipBps: number; // slippage: harga eksekusi lebih buruk sekian basis poin (1 bp = 0,01%)
}
export const NO_COSTS: Costs = { feePct: 0, feeFixed: 0, slipBps: 0 };

export interface BacktestInput { start: number; end: number; interval: Interval; base: number; costs: Costs; allowFuture?: boolean }
export interface BacktestResult {
  rule: RuleId;
  error: string | null; // LookAheadError saat penjaga aktif
  invested: number; // total uang keluar (termasuk biaya)
  fees: number;
  slippage: number; // nilai yang hilang karena harga eksekusi lebih buruk
  btc: number;
  value: number;
  endT: number;
  change: number;
  avgCost: number; // total uang keluar ÷ BTC (sudah termasuk biaya)
  buys: number;
  skipped: number; // order ≤ biaya tetap, tidak dieksekusi
  shortHistory: number; // keputusan tanpa riwayat cukup
  peeks: number; // jumlah pembacaan data masa depan (mode curang)
  series: { t: number; invested: number; value: number }[];
}

/** Indeks titik pertama dengan t ≥ x (pencarian biner). */
function firstAtOrAfter(pts: PricePoint[], x: number): number {
  let lo = 0, hi = pts.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m].t < x) lo = m + 1; else hi = m; }
  return lo;
}

/**
 * Jarak terbesar antar titik yang dipakai di [start, end + 7 hari]. Celah SEBELUM start hanya dihitung bila start jatuh di
 * dalam celah itu (harga di start basi). Backtest harian butuh data harian (≤ 1 hari).
 */
export function maxGapDays(pts: PricePoint[], start: number, end: number): number {
  const i0 = firstAtOrAfter(pts, start);
  let g = 0;
  for (let i = Math.max(1, i0 < pts.length && pts[i0].t === start ? i0 + 1 : i0); i < pts.length && pts[i - 1].t <= end + 7 * DAY; i++) g = Math.max(g, (pts[i].t - pts[i - 1].t) / DAY);
  return g;
}

export function validateBacktest(pts: PricePoint[], inp: BacktestInput): string | null {
  if (pts.length < 2) return "Belum ada data harga.";
  if (!(inp.base > 0)) return "Setoran dasar harus lebih dari 0.";
  if (!(inp.end > inp.start)) return "Tanggal akhir harus setelah tanggal mulai.";
  if (inp.start < pts[0].t || inp.end > pts[pts.length - 1].t) return "Rentang di luar data harga.";
  if (inp.costs.feePct < 0 || inp.costs.feePct >= 1 || inp.costs.feeFixed < 0 || inp.costs.slipBps < 0) return "Biaya tidak valid.";
  const g = maxGapDays(pts, inp.start, inp.end);
  if (g > 1) return `Backtest harian butuh data harian, tetapi rentang ini punya jarak data ${g} hari. Pilih rentang di periode data harian.`;
  return null;
}

export function backtest(pts: PricePoint[], ruleId: RuleId, inp: BacktestInput): BacktestResult {
  const err = validateBacktest(pts, inp);
  if (err) throw new Error(err);
  const rule = RULES[ruleId];
  const endIdx = firstAtOrAfter(pts, inp.end + 1) - 1;
  const slip = inp.costs.slipBps / 10_000;
  const r: BacktestResult = { rule: ruleId, error: null, invested: 0, fees: 0, slippage: 0, btc: 0, value: 0, endT: pts[endIdx].t, change: 0, avgCost: 0, buys: 0, skipped: 0, shortHistory: 0, peeks: 0, series: [] };
  const fills: { idx: number; spend: number; coins: number }[] = [];
  for (const d of schedule(inp.start, inp.end, inp.interval)) {
    const i = firstAtOrAfter(pts, d);
    if (i > endIdx) break;
    const view = new PastView(pts, i, !!inp.allowFuture);
    let dec: Decision;
    try {
      dec = rule.decide(view, inp.base);
    } catch (e) {
      if (e instanceof LookAheadError) { r.error = e.message; return r; }
      throw e;
    }
    r.peeks += view.peeks;
    if (dec.note === "riwayat-kurang") r.shortHistory++;
    if (dec.execIdx < i) throw new Error("Eksekusi tidak boleh sebelum hari keputusan.");
    if (dec.spend <= inp.costs.feeFixed) { r.skipped++; continue; }
    const net = dec.spend * (1 - inp.costs.feePct) - inp.costs.feeFixed;
    const px = pts[Math.min(dec.execIdx, pts.length - 1)].p * (1 + slip);
    const coins = net / px;
    r.invested += dec.spend;
    r.fees += dec.spend - net;
    r.slippage += net - coins * pts[Math.min(dec.execIdx, pts.length - 1)].p;
    r.btc += coins;
    r.buys++;
    fills.push({ idx: Math.min(dec.execIdx, pts.length - 1), spend: dec.spend, coins });
  }
  r.value = r.btc * pts[endIdx].p;
  r.change = r.invested > 0 ? r.value / r.invested - 1 : 0;
  r.avgCost = r.btc > 0 ? r.invested / r.btc : 0;
  // Deret nilai harian: uang dihitung keluar pada hari eksekusi.
  fills.sort((a, b) => a.idx - b.idx);
  let k = 0, inv = 0, c = 0;
  for (let i = firstAtOrAfter(pts, inp.start); i <= endIdx; i++) {
    while (k < fills.length && fills[k].idx <= i) { inv += fills[k].spend; c += fills[k].coins; k++; }
    r.series.push({ t: pts[i].t, invested: inv, value: c * pts[i].p });
  }
  return r;
}

export interface CostScenario { interval: Interval; perBuy: number; buys: number; invested: number; lost: number; lostPct: number; value: number; valueNoCost: number }
/**
 * Anggaran bulanan yang sama dibagi ke jadwal harian/mingguan/bulanan, dengan biaya tertentu. `lost` = biaya + slippage.
 * Menunjukkan mengapa biaya TETAP per order sangat terasa pada pembelian kecil yang sering.
 */
export function costScenarios(pts: PricePoint[], start: number, end: number, monthly: number, costs: Costs): CostScenario[] {
  const per: Record<Interval, number> = { harian: (monthly * 12) / 365, mingguan: (monthly * 12 * 7) / 365, bulanan: monthly };
  return (["harian", "mingguan", "bulanan"] as Interval[]).map((interval) => {
    const inp = { start, end, interval, base: per[interval], costs };
    const a = backtest(pts, "dca", inp), b = backtest(pts, "dca", { ...inp, costs: NO_COSTS });
    const lost = a.fees + a.slippage;
    return { interval, perBuy: per[interval], buys: a.buys, invested: a.invested, lost, lostPct: a.invested > 0 ? lost / a.invested : 0, value: a.value, valueNoCost: b.value };
  });
}
