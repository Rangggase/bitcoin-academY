import { describe, expect, it } from "vitest";
import { cubicBezier, easeInOut, flightControl, flightDuration, levelStatus, quadBezier, stationPosition, stationSummary, unlockHint } from "./orbit";

describe("status level dan petunjuk membuka", () => {
  it("prioritas: belum ada konten > selesai > terbuka/terkunci", () => {
    expect(levelStatus({ hasContent: false, unlocked: true, complete: false })).toBe("belum-ada");
    expect(levelStatus({ hasContent: true, unlocked: true, complete: true })).toBe("selesai");
    expect(levelStatus({ hasContent: true, unlocked: true, complete: false })).toBe("terbuka");
    expect(levelStatus({ hasContent: true, unlocked: false, complete: false })).toBe("terkunci");
  });
  it("petunjuk menyebut level sebelumnya dan syarat lulus", () => {
    const lv = ["selesai", "terbuka", "terkunci", "belum-ada"] as const;
    expect(unlockHint([...lv], 2)).toMatch(/Selesaikan level Menengah.*70%/);
    expect(unlockHint([...lv], 3)).toMatch(/belum dibuat/);
    expect(unlockHint([...lv], 1)).toBe("");
  });
  it("ringkasan stasiun", () => {
    expect(stationSummary(["selesai", "selesai", "terbuka", "belum-ada"]).text).toBe("2 dari 4 level selesai · 1 belum tersedia");
    expect(stationSummary(["terbuka", "terkunci", "terkunci", "terkunci"]).done).toBe(0);
  });
});

describe("tata letak orbit", () => {
  it("stasiun berjarak sama di lingkaran, stasiun pertama di depan (z positif)", () => {
    const ps = [0, 1, 2, 3].map((i) => stationPosition(i, 4, 8));
    for (const p of ps) expect(Math.hypot(p[0], p[2])).toBeCloseTo(8, 6);
    expect(ps[0][2]).toBeCloseTo(8, 6);
    const d01 = Math.hypot(ps[0][0] - ps[1][0], ps[0][2] - ps[1][2]);
    const d12 = Math.hypot(ps[1][0] - ps[2][0], ps[1][2] - ps[2][2]);
    expect(d01).toBeCloseTo(d12, 6);
  });
});

describe("penerbangan kamera", () => {
  it("durasi 1,2–1,8 detik sesuai jarak", () => {
    expect(flightDuration(0)).toBe(1.2);
    expect(flightDuration(30)).toBeCloseTo(1.5, 6);
    expect(flightDuration(500)).toBeCloseTo(1.8, 9);
  });
  it("easing cubic-bezier cocok dengan nilai referensi dan simetris", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 4);
    expect(easeInOut(0.25) + easeInOut(0.75)).toBeCloseTo(1, 4);
    expect(easeInOut(0.1)).toBeLessThan(0.05); // mulai pelan
    const linear = cubicBezier(0, 0, 1, 1);
    for (const x of [0.1, 0.33, 0.8]) expect(linear(x)).toBeCloseTo(x, 4);
    const out = cubicBezier(0.16, 1, 0.3, 1); // easing keluar token
    expect(out(0.3)).toBeGreaterThan(0.8);
  });
  it("lintasan melengkung di atas: mulai di A, berakhir di B, puncak lebih tinggi dari keduanya", () => {
    const a: [number, number, number] = [0, 1, 10], b: [number, number, number] = [0, 20, -60];
    const c = flightControl(a, b);
    expect(quadBezier(a, c, b, 0)).toEqual(a);
    expect(quadBezier(a, c, b, 1)).toEqual(b);
    const mid = quadBezier(a, c, b, 0.5);
    expect(mid[1]).toBeGreaterThan((a[1] + b[1]) / 2);
  });
});
