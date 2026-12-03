import { describe, expect, it } from "vitest";
import { compareDcaLump } from "../../core/compare";
import { DAY, type PricePoint } from "../../core/dca";
import { raceAt, raceView, sampleIdx } from "./raceView";

const T0 = Date.UTC(2024, 0, 1) / 1000;
/** Harga per hari: minggu ke-k berpola 100, 50, 200, 100 (sama dengan uji compare.test.ts). */
const pts: PricePoint[] = Array.from({ length: 28 }, (_, i) => ({ t: T0 + i * DAY, p: [100, 50, 200, 100][Math.floor(i / 7)] }));
const c = compareDcaLump(pts, { amount: 100, interval: "mingguan", start: T0, end: T0 + 21 * DAY });

describe("raceView: dua jalur DCA vs lump sum", () => {
  it("cuplikan memuat ujung, naik tegas, dan tidak lebih dari batas", () => {
    expect(sampleIdx(5)).toEqual([0, 1, 2, 3, 4]);
    const s = sampleIdx(6000, 600);
    expect(s).toHaveLength(600);
    expect(s[0]).toBe(0);
    expect(s.at(-1)).toBe(5999);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]);
    expect(sampleIdx(0)).toEqual([]);
  });

  it("nilai akhir = hitungan tangan (DCA 450, lump sum 400, selisih −50)", () => {
    const a = raceAt(c, c.series.length - 1);
    expect(a).toMatchObject({ done: true, invested: 400, total: 400 });
    expect(a.dca).toBeCloseTo(450, 9);
    expect(a.lump).toBeCloseTo(400, 9);
    expect(a.diff).toBeCloseTo(-50, 9);
  });

  it("nilai di tengah: minggu ke-2 (harga 50) setelah dua setoran", () => {
    const i = c.series.findIndex((s) => s.t === T0 + 7 * DAY);
    const a = raceAt(c, i);
    expect(a.done).toBe(false);
    expect(a.invested).toBe(200);
    expect(a.dca).toBeCloseTo((1 + 2) * 50, 9); // 1 BTC @100 + 2 BTC @50
    expect(a.lump).toBeCloseTo(4 * 50, 9); // 4 BTC @100
    expect(a.diff).toBeCloseTo(50, 9);
    expect(raceAt(c, -3).t).toBe(c.series[0].t);
  });

  it("view: skala bersama = nilai tertinggi kedua jalur dan setoran; head dibatasi", () => {
    const v = raceView(c, sampleIdx(c.series.length), 999, "k", false);
    expect(v.t).toHaveLength(c.series.length);
    expect(v.maxV).toBeCloseTo(Math.max(...c.series.map((s) => Math.max(s.dcaValue, s.lumpValue)), 400), 9);
    expect(v.maxV).toBeCloseTo(800, 9); // lump sum 4 BTC × 200
    expect(v.head).toBe(c.series.length - 1);
    expect(v.total).toBe(400);
    expect(v.invested.at(-1)).toBe(400);
    expect(raceView(c, sampleIdx(c.series.length), -1, "k", true)).toMatchObject({ head: 0, illustration: true });
  });
});
