import { describe, expect, it } from "vitest";
import { quantile, simulate } from "../../core/montecarlo";
import { fanAt, fanRange, fanTicks, fanView } from "./fanView";

const rs = Array.from({ length: 60 }, (_, i) => ((i * 37) % 11) / 100 - 0.05);

describe("fanView", () => {
  it("rentang mencakup pita, persentil 1–99 hasil akhir, dan impas; tidak mengikuti jalur terekstrem", () => {
    const r = simulate({ returns: rs, horizon: 40, paths: 500, seed: 3, method: "bootstrap", drift: "nol", keep: 50 });
    const { lo, hi } = fanRange(r.bands, r.dca);
    expect(lo).toBeLessThan(0);
    expect(hi).toBeGreaterThan(0);
    for (const b of r.bands) { expect(Math.log(b.q05)).toBeGreaterThan(lo); expect(Math.log(b.q95)).toBeLessThan(hi); }
    expect(Math.log(quantile(r.dca, 0.01))).toBeGreaterThan(lo);
    expect(Math.log(quantile(r.dca, 0.99))).toBeLessThan(hi);
    expect(Math.log(r.dca[r.dca.length - 1])).toBeGreaterThan(hi - (hi - lo) * 0.04 - 1e-12); // jalur teratas boleh keluar bidang
  });

  it("hitung tangan: return tetap ln 2 dua langkah → rasio 2 lalu 3; rentang log 0 … ln 3 (+4%)", () => {
    const r = simulate({ returns: Array.from({ length: 20 }, () => Math.LN2), horizon: 2, paths: 100, seed: 1, method: "bootstrap", drift: "historis", keep: 5 });
    const { lo, hi } = fanRange(r.bands, r.dca);
    const pad = Math.log(3) * 0.04;
    expect(lo).toBeCloseTo(-pad, 6);
    expect(hi).toBeCloseTo(Math.log(3) + pad, 6);
    expect(fanAt(r, 0).q50).toBe(1);
    expect(fanAt(r, 1).q50).toBeCloseTo(2, 12);
    expect(fanAt(r, 2).q95).toBeCloseTo(3, 12);
    expect(fanAt(r, 9).k).toBe(2);
  });

  it("garis skala: impas selalu ada, paling banyak 5, di dalam rentang", () => {
    expect(fanTicks(Math.log(0.4), Math.log(4))).toEqual([0.5, 1, 2, 3]);
    const t = fanTicks(Math.log(0.04), Math.log(150));
    expect(t.length).toBe(5);
    expect(t).toContain(1);
    expect(t[0]).toBe(0.05);
    expect(t.at(-1)).toBe(100);
    expect(fanTicks(-0.1, 0.1)).toEqual([1]);
  });

  it("tampilan: kepala dibatasi 0…horizon, larik pita sepanjang horizon", () => {
    const r = simulate({ returns: rs, horizon: 12, paths: 100, seed: 3, method: "normal", drift: "nol", keep: 10 });
    const v = fanView(r, 99, "k", false);
    expect(v.head).toBe(12);
    expect(v.q50.length).toBe(12);
    expect(v.keptN).toBe(10);
    expect(v.kept.length).toBe(120);
    expect(fanView(r, -3, "k", false).head).toBe(0);
  });
});
