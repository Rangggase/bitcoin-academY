import { describe, expect, it } from "vitest";
import { LookAheadError, MA_DAYS, NO_COSTS, PastView, backtest, costScenarios, maxGapDays, validateBacktest } from "./backtest";
import { DAY, type PricePoint } from "./dca";

// Data SINTETIS harian (bukan harga pasar).
const T0 = Date.UTC(2024, 0, 1) / 1000;
const ser = (ps: number[]): PricePoint[] => ps.map((p, i) => ({ t: T0 + i * DAY, p }));
const flat = (n: number, p = 100) => ser(Array.from({ length: n }, () => p));

describe("PastView: penjaga look-ahead", () => {
  const pts = ser([10, 20, 30, 40]);
  it("hanya data s.d. kemarin yang boleh dibaca", () => {
    const v = new PastView(pts, 2);
    expect(v.at(1).p).toBe(20);
    expect(() => v.at(2)).toThrow(LookAheadError);
    expect(() => v.at(3)).toThrow(/LOOK-AHEAD: keputusan untuk 2024-01-03 mencoba membaca harga 2024-01-04/);
    expect(v.mean(2)).toBe(15);
    expect(v.mean(3)).toBeNull();
  });
  it("mode curang: boleh membaca, tetapi setiap intipan dihitung", () => {
    const v = new PastView(pts, 1, true);
    expect(v.at(3).p).toBe(40);
    v.at(2);
    expect(v.peeks).toBe(2);
  });
});

describe("backtest dengan biaya (dihitung tangan)", () => {
  const pts = ser([100, 100, 100, 100, 100, 100, 100, 200]);
  const inp = { start: T0, end: T0 + 7 * DAY, interval: "mingguan" as const, base: 100, costs: NO_COSTS };
  it("tanpa biaya: 2 pembelian, 1,5 BTC, nilai 300", () => {
    const r = backtest(pts, "dca", inp);
    expect([r.buys, r.invested, r.btc, r.value]).toEqual([2, 200, 1.5, 300]);
    expect(r.change).toBeCloseTo(0.5, 12);
  });
  it("fee 1% + tetap 1 + slippage 100 bp", () => {
    const r = backtest(pts, "dca", { ...inp, costs: { feePct: 0.01, feeFixed: 1, slipBps: 100 } });
    // Order 1: net = 100×0,99 − 1 = 98; harga 101 → 0,970297 BTC. Order 2: net 98; harga 202 → 0,485149 BTC.
    expect(r.fees).toBeCloseTo(4, 12);
    expect(r.btc).toBeCloseTo(98 / 101 + 98 / 202, 12);
    expect(r.slippage).toBeCloseTo(98 - (98 / 101) * 100 + 98 - (98 / 202) * 200, 9);
    expect(r.avgCost).toBeCloseTo(200 / r.btc, 9);
    expect(r.value).toBeCloseTo(r.btc * 200, 9);
  });
  it("order ≤ biaya tetap tidak dieksekusi", () => {
    const r = backtest(pts, "dca", { ...inp, base: 1, costs: { feePct: 0, feeFixed: 1, slipBps: 0 } });
    expect([r.buys, r.skipped]).toEqual([0, 2]);
  });
});

describe("aturan contoh dan look-ahead", () => {
  // MA_DAYS hari harga 100, lalu turun ke 50 dan naik ke 150, berselang-seling per hari.
  const tail = Array.from({ length: 28 }, (_, i) => (i % 2 ? 150 : 50));
  const pts = ser([...Array.from({ length: MA_DAYS }, () => 100), ...tail]);
  const start = T0 + MA_DAYS * DAY, end = start + 27 * DAY;
  const inp = { start, end, interval: "harian" as const, base: 10, costs: NO_COSTS };
  it("aturan jujur hanya memakai harga kemarin", () => {
    const r = backtest(pts, "ma", inp);
    expect(r.error).toBeNull();
    // Hari pertama (harga 50): kemarin = 100 = rata-rata → 0,5×. Lalu 14 hari ber-harga 150 yang kemarinnya 50 (< rata-rata)
    // → 2×, dan 13 hari ber-harga 50 yang kemarinnya 150 → 0,5×. Aturan jujur justru membeli banyak di hari mahal di sini.
    expect(r.invested).toBe(5 + 14 * 20 + 13 * 5);
    expect(r.avgCost).toBeCloseTo(350 / (5 / 50 + 280 / 150 + 65 / 50), 9);
  });
  it("aturan bocor DITOLAK oleh penjaga, dan menang palsu bila penjaga dimatikan", () => {
    const g = backtest(pts, "ma-bocor", inp);
    expect(g.error).toMatch(/^LOOK-AHEAD/);
    const cheat = backtest(pts, "ma-bocor", { ...inp, allowFuture: true });
    const honest = backtest(pts, "ma", inp);
    expect(cheat.peeks).toBeGreaterThan(0);
    expect(cheat.avgCost).toBeLessThan(honest.avgCost); // membeli banyak tepat di hari murah: mustahil di dunia nyata
  });
  it("harga terendah 7 hari ke depan: ditolak, dan rata-rata biaya palsu = harga terendah", () => {
    const w = { ...inp, interval: "mingguan" as const };
    expect(backtest(pts, "terendah", w).error).toMatch(/LOOK-AHEAD/);
    const c = backtest(pts, "terendah", { ...w, allowFuture: true });
    expect(c.avgCost).toBe(50);
    expect(backtest(pts, "dca", w).avgCost).toBeGreaterThan(50);
  });
  it("riwayat kurang dari rata-rata: setoran dasar, dihitung", () => {
    const r = backtest(flat(30), "ma", { start: T0, end: T0 + 10 * DAY, interval: "harian", base: 10, costs: NO_COSTS });
    expect(r.shortHistory).toBe(11);
    expect(r.invested).toBe(110);
  });
});

describe("validasi dan skenario biaya", () => {
  it("celah sebelum tanggal mulai tidak dihitung bila mulai tepat di titik data harian pertama", () => {
    const mixed = [...[0, 1].map((i) => ({ t: T0 + i * 7 * DAY, p: 100 })), ...[0, 1, 2, 3].map((i) => ({ t: T0 + 14 * DAY + i * DAY, p: 100 }))];
    expect(maxGapDays(mixed, T0 + 14 * DAY, T0 + 17 * DAY)).toBe(1);
    expect(maxGapDays(mixed, T0 + 13 * DAY, T0 + 17 * DAY)).toBe(7); // harga di hari ke-13 basi
  });
  it("data tidak harian ditolak", () => {
    const weekly = [0, 1, 2, 3].map((i) => ({ t: T0 + i * 7 * DAY, p: 100 }));
    expect(validateBacktest(weekly, { start: T0, end: T0 + 14 * DAY, interval: "mingguan", base: 1, costs: NO_COSTS })).toMatch(/data harian/);
  });
  it("anggaran bulanan sama: biaya tetap paling terasa pada pembelian harian", () => {
    const pts = flat(400);
    const s = costScenarios(pts, T0, T0 + 364 * DAY, 300, { feePct: 0, feeFixed: 1, slipBps: 0 });
    const by = Object.fromEntries(s.map((x) => [x.interval, x]));
    expect(by.harian.buys).toBe(365);
    expect(by.harian.lostPct).toBeCloseTo(365 / 3600, 9); // per order ±9,86 USD, biaya 1 USD
    expect(by.bulanan.lostPct).toBeCloseTo(1 / 300, 9);
    expect(by.harian.lostPct).toBeGreaterThan(by.mingguan.lostPct);
    expect(by.mingguan.lostPct).toBeGreaterThan(by.bulanan.lostPct);
  });
});
