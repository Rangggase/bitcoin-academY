import { describe, expect, it } from "vitest";
import { DAY } from "../../core/dca";
import { maxDrawdown, stdev } from "../../core/risk";
import { colIdx, niceScale, niceTop, rollingVol, volAt, volSurface, volView, windowsFor } from "./volView";

const grid = (ps: number[]) => ps.map((p, i) => ({ t: 1_700_000_000 + i * DAY, p }));

describe("volView", () => {
  it("jendela harian/mingguan, yang terlalu panjang dilewati", () => {
    expect(windowsFor(1, 364).map((w) => w.n)).toEqual([7, 14, 30, 60, 90, 180]);
    expect(windowsFor(1, 2000).map((w) => w.n)).toEqual([7, 14, 30, 60, 90, 180, 365]);
    expect(windowsFor(7, 600).map((w) => w.label)).toEqual(["4 minggu", "8 minggu", "13 minggu", "26 minggu", "52 minggu", "104 minggu"]);
  });

  it("volatilitas bergulir = simpangan baku sampel × √periode per tahun (dibandingkan dengan core/risk)", () => {
    const rs = [0.01, -0.02, 0.03, 0.005, -0.04, 0.02, 0.0, 0.015, -0.01, 0.025];
    const v = rollingVol(rs, 4, 365);
    expect(v.slice(0, 3)).toEqual([null, null, null]);
    for (let i = 3; i < rs.length; i++) expect(v[i]).toBeCloseTo(stdev(rs.slice(i - 3, i + 1)) * Math.sqrt(365), 12);
  });

  it("hitung tangan: return 0,1 dan −0,1 bergantian, jendela 2 → σ = 0,1414…, × √365", () => {
    const v = rollingVol([0.1, -0.1, 0.1], 2, 365);
    expect(v[1]).toBeCloseTo(Math.sqrt(0.02) * Math.sqrt(365), 12);
    expect(v[2]).toBeCloseTo(Math.sqrt(0.02) * Math.sqrt(365), 12);
  });

  it("kolom cuplikan merata dengan ujung persis; skala atas kelipatan 50%", () => {
    expect(colIdx(5, 10)).toEqual([0, 1, 2, 3, 4]);
    const c = colIdx(1000, 240);
    expect(c[0]).toBe(0);
    expect(c.at(-1)).toBe(999);
    expect(c.length).toBe(240);
    expect(niceTop(0.62)).toBe(1);
    expect(niceTop(1.0)).toBe(1);
    expect(niceTop(0.1)).toBe(0.5);
    expect(niceScale(0.49)).toEqual({ top: 0.5, step: 0.25 });
    expect(niceScale(0.62)).toEqual({ top: 0.75, step: 0.25 });
    expect(niceScale(1.47)).toEqual({ top: 1.5, step: 0.5 });
  });

  it("permukaan: drawdown = core/risk, lembah terdalam dan volatilitas tertinggi tercatat", () => {
    const ps = [100, 110, 120, 90, 66, 80, 100, 130, 125, 140, 70, 75, 90, 100, 110, 120, 150, 160];
    const s = volSurface(grid(ps), 1);
    const d = maxDrawdown(grid(ps));
    expect(s.t.length).toBe(ps.length - 1);
    expect(s.dd).toEqual(d.underwater.slice(1).map((u) => u.v));
    expect(s.ddMin.v).toBeCloseTo(70 / 140 - 1, 12);
    expect(s.ddMin.t).toBe(grid(ps)[10].t);
    expect(s.rows.map((r) => r.win.n)).toEqual([7]);
    const at = volAt(s, s.t.length - 1);
    expect(at.dd).toBe(0);
    expect(at.vols[0]).toBeCloseTo(stdev(ps.slice(-8).map((p, i, a) => (i ? Math.log(p / a[i - 1]) : 0)).slice(1)) * Math.sqrt(365), 12);
    expect(s.maxVol.v).toBe(Math.max(...(s.rows[0].vals.filter((x) => x !== null) as number[])));
  });

  it("tampilan 3D: kolom cuplikan, −1 untuk jendela yang belum penuh", () => {
    const ps = Array.from({ length: 40 }, (_, i) => 100 + 10 * Math.sin(i));
    const s = volSurface(grid(ps), 1);
    const v = volView(s, colIdx(s.t.length, 10), { top: 1, step: 0.5 }, 0, null, "k", false);
    expect(v.t.length).toBe(10);
    expect(v.rows[0].vals[0]).toBe(-1);
    expect(v.rows[0].vals.at(-1)).toBeCloseTo(s.rows[0].vals.at(-1) as number, 12);
    expect(v.dd.every((x) => x <= 0)).toBe(true);
  });
});
