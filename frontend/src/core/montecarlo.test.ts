import { describe, expect, it } from "vitest";
import { DAY, type PricePoint } from "./dca";
import { quantile, shortSampleWarning, simulate, validateMc } from "./montecarlo";
import { monthlyStarts, perBuy, randomWeekdayTrials, startSensitivity, weekdayAvgCost, weekdayStudy } from "./sensitivity";

// Data SINTETIS (bukan harga pasar).
const base = { horizon: 2, paths: 100, seed: 7, method: "bootstrap" as const, drift: "historis" as const };
const rep = (x: number, n = 20) => Array.from({ length: n }, () => x);

describe("kuantil", () => {
  it("interpolasi linear (metode 7)", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantile([5], 0.9)).toBe(5);
  });
});

describe("Monte Carlo DCA (dihitung tangan)", () => {
  it("return tetap ln 2: DCA 2 langkah = (1 + 0,5) × 4 / 2 = 3; lump sum = 4", () => {
    const r = simulate({ ...base, returns: rep(Math.LN2) });
    expect(r.dca[0]).toBeCloseTo(3, 12);
    expect(r.dca[99]).toBeCloseTo(3, 12);
    expect(r.lump[50]).toBeCloseTo(4, 12);
    expect(r.bands.map((b) => b.q50)).toEqual([expect.closeTo(2, 12), expect.closeTo(3, 12)]);
    expect(r.pLossDca).toBe(0);
  });
  it("tren dinolkan: return tetap menjadi 0, semua rasio = 1", () => {
    const r = simulate({ ...base, returns: rep(Math.LN2), drift: "nol" });
    expect(r.dca[0]).toBeCloseTo(1, 12);
    expect(r.lump[99]).toBeCloseTo(1, 12);
    expect(r.stepMean).toBeCloseTo(0, 12);
  });
  it("bootstrap hanya memakai nilai dari sampel: harga akhir = 2^k", () => {
    const r = simulate({ ...base, horizon: 10, returns: [...rep(Math.LN2, 10), ...rep(-Math.LN2, 10)] });
    for (const x of r.lump) expect(Math.abs(Math.log2(x) - Math.round(Math.log2(x)))).toBeLessThan(1e-9);
  });
  it("bootstrap blok sepanjang sampel = rotasi sampel: Σ return sama di semua jalur", () => {
    const s = Array.from({ length: 24 }, (_, i) => Math.sin(i) / 10);
    const r = simulate({ ...base, horizon: 24, method: "blok", block: 24, returns: s });
    const want = Math.exp(s.reduce((a, b) => a + b, 0));
    expect(r.lump[0]).toBeCloseTo(want, 9);
    expect(r.lump[99]).toBeCloseTo(want, 9);
  });
  it("benih sama → hasil sama; benih lain → berbeda; normal memakai rata-rata dan σ sampel", () => {
    const s = Array.from({ length: 50 }, (_, i) => ((i * 37) % 11) / 100 - 0.05);
    const a = simulate({ ...base, horizon: 52, paths: 500, method: "normal", returns: s });
    const b = simulate({ ...base, horizon: 52, paths: 500, method: "normal", returns: s });
    const c = simulate({ ...base, horizon: 52, paths: 500, method: "normal", returns: s, seed: 8 });
    expect(Array.from(a.dca)).toEqual(Array.from(b.dca));
    expect(a.dca[250]).not.toBe(c.dca[250]);
    expect(a.bands[51].q05).toBeLessThan(a.bands[51].q50);
    expect(a.bands[51].q50).toBeLessThan(a.bands[51].q95);
  });
  it("lintasan yang disimpan: tidak mengubah hasil, sama dengan pita bila semua jalur disimpan", () => {
    const s = Array.from({ length: 50 }, (_, i) => ((i * 37) % 11) / 100 - 0.05);
    const a = simulate({ ...base, horizon: 30, paths: 200, returns: s });
    const b = simulate({ ...base, horizon: 30, paths: 200, returns: s, keep: 200 });
    expect(Array.from(a.dca)).toEqual(Array.from(b.dca));
    expect(a.keptN).toBe(0);
    expect(b.keptN).toBe(200);
    for (const k of [0, 14, 29]) {
      const col = Array.from({ length: 200 }, (_, j) => b.kept[j * 30 + k]).sort((x, y) => x - y);
      expect(quantile(col, 0.5)).toBeCloseTo(b.bands[k].q50, 5); // Float32: presisi ±1e-6
    }
    const last = Array.from({ length: 200 }, (_, j) => b.kept[j * 30 + 29]).sort((x, y) => x - y);
    expect(last[0]).toBeCloseTo(b.dca[0], 5);
    expect(last[199]).toBeCloseTo(b.dca[199], 5);
    const r = simulate({ ...base, returns: rep(Math.LN2), keep: 3 });
    expect(Array.from(r.kept)).toEqual([2, 3, 2, 3, 2, 3]);
  });
  it("validasi", () => {
    expect(validateMc({ ...base, returns: [0.1] })).toMatch(/terlalu sedikit/);
    expect(validateMc({ ...base, returns: rep(0), paths: 5 })).toMatch(/jalur/);
  });
});

describe("sensitivitas tanggal mulai dan interval", () => {
  const T0 = Date.UTC(2020, 0, 1) / 1000;
  const flat = (n: number, p = 100): PricePoint[] => Array.from({ length: n }, (_, i) => ({ t: T0 + i * DAY, p }));
  it("anggaran bulanan sama per interval", () => {
    expect(perBuy(365, "harian")).toBe(12);
    expect(perBuy(365, "mingguan")).toBe(84);
    expect(perBuy(365, "bulanan")).toBe(365);
  });
  it("tanggal mulai bulanan selama mulai + horizon di dalam data", () => {
    const s = monthlyStarts(T0, T0 + 120 * DAY, 30);
    expect(s.map((t) => new Date(t * 1000).toISOString().slice(0, 10))).toEqual(["2020-01-01", "2020-02-01", "2020-03-01"]);
  });
  it("harga datar → semua hasil 0%; harga naik dua kali lipat di tengah → mulai belakangan lebih buruk", () => {
    const f = startSensitivity(flat(200), T0, 60, 300);
    expect(f.stats.harian.max).toBeCloseTo(0, 12);
    expect(f.intervalSpread).toBeCloseTo(0, 12);
    const jump = flat(200).map((x, i) => ({ ...x, p: i < 100 ? 100 : 200 }));
    const r = startSensitivity(jump, T0, 60, 300);
    // Harga 100 sampai 9 Apr 2020, lalu 200. Mulai 1 Mar: beli 1 Mar dan 1 Apr di 100, dinilai 30 Apr di 200 → +100%.
    expect(r.rows.find((x) => x.start === Date.UTC(2020, 2, 1) / 1000)!.change.bulanan).toBeCloseTo(1, 12);
    expect(r.rows.find((x) => x.start === Date.UTC(2020, 3, 1) / 1000)!.change.bulanan).toBeCloseTo(0.5, 12); // 100 lalu 200
    expect(r.rows[0].change.bulanan).toBeCloseTo(0, 12);
    expect(r.rows[r.rows.length - 1].change.bulanan).toBeCloseTo(0, 12); // semua dibeli di 200
    expect(r.startSpread).toBeGreaterThan(r.intervalSpread);
  });
});

describe("overfitting: hari beli terbaik", () => {
  const T0 = Date.UTC(2024, 0, 1) / 1000; // Senin
  it("rata-rata biaya per hari = rata-rata harmonik harga hari itu", () => {
    const pts = Array.from({ length: 28 }, (_, i) => ({ t: T0 + i * DAY, p: new Date((T0 + i * DAY) * 1000).getUTCDay() === 1 ? 50 : 100 }));
    expect(weekdayAvgCost(pts, T0, T0 + 28 * DAY, 1)).toBe(50);
    expect(weekdayAvgCost(pts, T0, T0 + 28 * DAY, 2)).toBe(100);
    const s = weekdayStudy(pts, T0, T0 + 28 * DAY);
    expect(s.bestIn).toBe(1);
    expect(s.bestInOutRank).toBe(1); // pola yang benar-benar ada bertahan di paruh kedua
    expect(s.rows[1].inRel).toBeCloseTo(50 / ((50 + 6 * 100) / 7) - 1, 12);
  });
  it("data mingguan ditolak", () => {
    expect(() => weekdayStudy([0, 1, 2, 3].map((i) => ({ t: T0 + i * 7 * DAY, p: 1 })), T0, T0 + 21 * DAY)).toThrow(/HARIAN/);
  });
  it("data acak: hari terbaik in-sample jarang tetap terbaik, keunggulannya menyusut", () => {
    const rs = Array.from({ length: 200 }, (_, i) => Math.sin(i * 1.7) * 0.03);
    const r = randomWeekdayTrials(rs, 364, 300, 42);
    expect(r.keptBest).toBeLessThan(0.35); // sekitar 1/7 bila tidak ada pola nyata
    expect(r.meanInAdv).toBeLessThan(r.meanOutAdv); // in-sample tampak lebih murah daripada kenyataannya
    expect(Math.abs(r.meanOutAdv)).toBeLessThan(Math.abs(r.meanInAdv));
  });
});

describe("shortSampleWarning", () => {
  it("hanya bila sampel lebih pendek dari horizon", () => {
    expect(shortSampleWarning(674, 156)).toBeNull();
    expect(shortSampleWarning(156, 156)).toBeNull();
    expect(shortSampleWarning(52, 156)).toMatch(/hanya 52 return mingguan.*horizon 156 minggu.*±3×/);
    expect(shortSampleWarning(52, 260)).toMatch(/±5×/);
  });
});
