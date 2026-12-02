import { describe, expect, it } from "vitest";
import { DAY, dca, dcaSeries, priceAt, schedule, summarize, validateDca, type PricePoint } from "./dca";

// Data SINTETIS untuk tes (bukan harga pasar): mulai 1 Jan 2024 UTC, harga harian.
const T0 = Date.UTC(2024, 0, 1) / 1000;
const synth = (prices: number[], step = DAY): PricePoint[] => prices.map((p, i) => ({ t: T0 + i * step, p }));

describe("priceAt (harga terakhir yang diketahui)", () => {
  const pts = synth([100, 200, 300], 7 * DAY); // mingguan
  it("tepat, di antara, sebelum, dan sesudah data", () => {
    expect(priceAt(pts, T0)?.p).toBe(100);
    expect(priceAt(pts, T0 + 8 * DAY)?.p).toBe(200);
    expect(priceAt(pts, T0 - 1)).toBeNull();
    expect(priceAt(pts, T0 + 999 * DAY)?.p).toBe(300);
  });
});

describe("jadwal pembelian", () => {
  it("harian dan mingguan inklusif", () => {
    expect(schedule(T0, T0 + 3 * DAY, "harian")).toHaveLength(4);
    expect(schedule(T0, T0 + 14 * DAY, "mingguan")).toEqual([T0, T0 + 7 * DAY, T0 + 14 * DAY]);
    expect(schedule(T0 + DAY, T0, "harian")).toEqual([]);
  });
  it("bulanan: tanggal 31 dipotong ke akhir bulan (Feb 2024 kabisat = 29)", () => {
    const s = schedule(Date.UTC(2024, 0, 31) / 1000, Date.UTC(2024, 4, 1) / 1000, "bulanan");
    expect(s.map((t) => new Date(t * 1000).toISOString().slice(0, 10))).toEqual(["2024-01-31", "2024-02-29", "2024-03-31", "2024-04-30"]);
  });
  it("jam dalam hari diabaikan (UTC)", () => {
    expect(schedule(T0 + 3600, T0 + DAY + 7200, "harian")).toEqual([T0, T0 + DAY]);
  });
});

describe("kalkulator DCA (dihitung tangan)", () => {
  // Harga 100, 50, 200, 100 per minggu; beli 100 USD tiap minggu.
  const pts = synth([100, 50, 200, 100], 7 * DAY);
  const r = dca(pts, { amount: 100, interval: "mingguan", start: T0, end: T0 + 21 * DAY });
  it("total investasi, jumlah BTC, nilai, perubahan, rata-rata biaya", () => {
    expect(r.purchases).toHaveLength(4);
    expect(r.invested).toBe(400);
    expect(r.btc).toBeCloseTo(1 + 2 + 0.5 + 1, 12); // 4,5 koin
    expect(r.endPrice).toBe(100);
    expect(r.value).toBeCloseTo(450, 9);
    expect(r.change).toBeCloseTo(0.125, 12);
    expect(r.avgCost).toBeCloseTo(400 / 4.5, 9); // rata-rata harmonik, bukan rata-rata harga (112,5)
  });
  it("harian di atas data mingguan memakai harga terakhir yang diketahui dan mencatat jaraknya", () => {
    const d = dca(pts, { amount: 10, interval: "harian", start: T0, end: T0 + 9 * DAY });
    expect(d.purchases).toHaveLength(10);
    expect(d.purchases[8].price).toBe(50); // hari ke-8 → harga minggu ke-2
    expect(d.maxGapDays).toBe(6);
  });
  it("tanggal sebelum data pertama dilewati dan dihitung", () => {
    const d = dca(pts, { amount: 10, interval: "harian", start: T0 - 3 * DAY, end: T0 + DAY });
    expect(d.skipped).toBe(3);
    expect(d.purchases).toHaveLength(2);
  });
  it("deret grafik: total disetor bertangga, nilai mengikuti harga", () => {
    const s = dcaSeries(pts, r, T0, T0 + 21 * DAY);
    expect(s.map((x) => x.invested)).toEqual([100, 200, 300, 400]);
    expect(s.map((x) => Math.round(x.value))).toEqual([100, 150, 700, 450]);
  });
  it("validasi masukan", () => {
    expect(validateDca([], { amount: 1, interval: "harian", start: 0, end: 1 })).toMatch(/Belum ada data/);
    expect(validateDca(pts, { amount: 0, interval: "harian", start: T0, end: T0 + DAY })).toMatch(/Nominal/);
    expect(validateDca(pts, { amount: 1, interval: "harian", start: T0 + DAY, end: T0 })).toMatch(/akhir/);
    expect(validateDca(pts, { amount: 1, interval: "harian", start: T0 - 99 * DAY, end: T0 - 50 * DAY })).toMatch(/sebelum data/);
    expect(() => dca(pts, { amount: -1, interval: "harian", start: T0, end: T0 + DAY })).toThrow();
  });
  it("ringkasan deret harga", () => {
    const s = summarize(pts)!;
    expect([s.min.p, s.max.p, s.first.p, s.last.p, s.change]).toEqual([50, 200, 100, 100, 0]);
    expect(summarize([])).toBeNull();
  });
});
