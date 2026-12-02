import { describe, expect, it } from "vitest";
import { DAY, type PricePoint } from "./dca";
import {
  alignedReturns, annualVol, dailySince, excessKurtosis, logReturns, maxDrawdown, pearson, periodsPerYear, regularize, riskSummary,
  rollingCorrelation, sharpe, simpleReturns, stdev,
} from "./risk";

// Data SINTETIS (bukan harga pasar).
const T0 = Date.UTC(2024, 0, 1) / 1000;
const ser = (ps: number[], step = DAY): PricePoint[] => ps.map((p, i) => ({ t: T0 + i * step, p }));

describe("return", () => {
  it("log return dapat dijumlahkan, return sederhana tidak", () => {
    const pts = ser([100, 110, 99]);
    const lr = logReturns(pts).map((x) => x.r), sr = simpleReturns(pts).map((x) => x.r);
    expect(lr[0]).toBeCloseTo(Math.log(1.1), 12);
    expect(lr[1]).toBeCloseTo(Math.log(0.9), 12);
    expect(lr[0] + lr[1]).toBeCloseTo(Math.log(99 / 100), 12);
    expect(sr[0] + sr[1]).toBeCloseTo(0, 12); // +10% lalu −10% "jumlahnya 0", padahal harga turun 1%
  });
  it("naik 100% lalu turun 50%: log return +0,693 dan −0,693", () => {
    const lr = logReturns(ser([1, 2, 1])).map((x) => x.r);
    expect(lr[0]).toBeCloseTo(Math.LN2, 12);
    expect(lr[1]).toBeCloseTo(-Math.LN2, 12);
  });
});

describe("statistik dasar", () => {
  it("simpangan baku sampel [1,2,3,4] = √(5/3)", () => expect(stdev([1, 2, 3, 4])).toBeCloseTo(Math.sqrt(5 / 3), 12));
  it("kurtosis berlebih: [−1,1,−1,1] = −2 (tanpa ekor)", () => expect(excessKurtosis([-1, 1, -1, 1])).toBeCloseTo(-2, 12));
  it("volatilitas tahunan = σ × √periode per tahun", () => {
    expect(periodsPerYear(1)).toBe(365);
    expect(periodsPerYear(7)).toBeCloseTo(52.142857, 5);
    expect(annualVol([0.01, -0.01, 0.01, -0.01], 365)).toBeCloseTo(stdev([0.01, -0.01, 0.01, -0.01]) * Math.sqrt(365), 12);
  });
  it("Pearson: contoh buku x=[1..5], y=[2,4,5,4,5] → 0,7746; sempurna ±1", () => {
    expect(pearson([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])).toBeCloseTo(Math.sqrt(0.6), 12);
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 12);
    expect(pearson([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1, 12);
  });
});

describe("max drawdown", () => {
  it("puncak 130 → lembah 65 = −50%, belum pulih", () => {
    const d = maxDrawdown(ser([100, 120, 90, 130, 65, 70]));
    expect(d.dd).toBeCloseTo(-0.5, 12);
    expect([d.peakP, d.troughP, d.peakT, d.troughT]).toEqual([130, 65, T0 + 3 * DAY, T0 + 4 * DAY]);
    expect(d.recoveryT).toBeNull();
    expect(d.underwater.map((x) => Math.round(x.v * 100))).toEqual([0, 0, -25, 0, -50, -46]);
  });
  it("pulih saat kembali ke puncak", () => {
    expect(maxDrawdown(ser([100, 50, 100])).recoveryT).toBe(T0 + 2 * DAY);
    expect(maxDrawdown(ser([1, 2, 3])).dd).toBe(0);
  });
});

describe("rasio Sharpe ex post", () => {
  it("return [10%, −5%, 2%, 3%] per kuartal, bebas risiko 0 → 0,8147", () => {
    // rata-rata 0,025; σ sampel 0,061373; per periode 0,40734; × √4
    expect(sharpe([0.1, -0.05, 0.02, 0.03], 4)).toBeCloseTo(0.81468, 4);
  });
  it("bebas risiko menurunkan Sharpe", () => {
    expect(sharpe([0.1, -0.05, 0.02, 0.03], 4, 0.04)).toBeLessThan(sharpe([0.1, -0.05, 0.02, 0.03], 4));
  });
});

describe("grid tetap dan data tidak harian", () => {
  const weekly = ser([100, 200, 300], 7 * DAY);
  it("grid harian di atas data mingguan → harga basi sampai 6 hari", () => {
    const r = regularize(weekly, T0, T0 + 14 * DAY, 1);
    expect(r.points).toHaveLength(15);
    expect(r.maxStaleDays).toBe(6);
    expect(regularize(weekly, T0, T0 + 14 * DAY, 7).maxStaleDays).toBe(0);
  });
  it("tanggal mulai data harian", () => {
    const mixed = [...ser([1, 2], 7 * DAY), ...[0, 1, 2].map((i) => ({ t: T0 + 14 * DAY + i * DAY, p: 3 + i }))];
    expect(dailySince(mixed)).toBe(T0 + 14 * DAY);
    expect(dailySince(weekly)).toBeNull();
  });
  it("return sejajar dua aset melewati tanggal yang basi di salah satunya", () => {
    const a = ser([100, 110, 121, 133.1]);
    const b = [{ t: T0, p: 10 }, { t: T0 + DAY, p: 20 }, { t: T0 + 3 * DAY, p: 40 }]; // hari ke-2 tidak ada
    const rs = alignedReturns(a, b, T0, T0 + 3 * DAY, 1, 0);
    expect(rs.map((x) => x.t)).toEqual([T0 + DAY, T0 + 3 * DAY]);
    expect(rs[1].ra).toBeCloseTo(Math.log(133.1 / 110), 12); // dua hari, sejajar dengan b
    expect(rs[1].rb).toBeCloseTo(Math.log(2), 12);
  });
  it("korelasi bergulir", () => {
    const rs = [1, 2, 3, 4].map((i) => ({ t: i, ra: i, rb: i % 2 ? i : -i }));
    expect(rollingCorrelation(rs, 3)).toHaveLength(2);
    const flat = [1, 2, 3, 4].map((i) => ({ t: i, ra: i < 4 ? 0 : 1, rb: i }));
    expect(rollingCorrelation(flat, 3).map((x) => x.t)).toEqual([4]); // jendela pertama σ = 0 → dilewati
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNaN();
  });
});

describe("ringkasan", () => {
  it("Σ log return = ln(akhir/awal), terbaik dan terburuk", () => {
    const s = riskSummary(ser([100, 120, 90, 130, 65, 70]), 1);
    expect(s.totalLog).toBeCloseTo(Math.log(0.7), 12);
    expect(s.best.t).toBe(T0 + 3 * DAY);
    expect(s.worst.r).toBeCloseTo(Math.log(0.5), 12);
    expect(s.dd.dd).toBeCloseTo(-0.5, 12);
    expect(() => riskSummary(ser([1, 2]), 1)).toThrow();
  });
});
