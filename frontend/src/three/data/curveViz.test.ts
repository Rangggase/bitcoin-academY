import { describe, expect, it } from "vitest";
import { addPoints, curvePoints, pointOrder, scalarMul } from "../../core/ec";
import { REAL_PRESETS, TOY, X_MIN, clipLine, realAdd, realPreset, realY, toyAdd, toyMul, toyOnCurve, toyOrder, toyPoints } from "./curveViz";

const C = { name: "mainan", p: 17n, b: 7n, g: { x: 1n, y: 5n } };
const big = (p: { x: number; y: number } | null) => (p === null ? null : { x: BigInt(p.x), y: BigInt(p.y) });

describe("matematika ilustrasi kurva (Modul 2 Mahir)", () => {
  it("titik, penjumlahan, dan orde sama persis dengan core/ec untuk SEMUA pasangan titik mod 17", () => {
    const pts = toyPoints();
    expect(pts.map(big)).toEqual(curvePoints(C));
    const all = [null, ...pts];
    for (const a of all) for (const b of all) {
      const mine = toyAdd(a, b);
      const ref = addPoints(C, big(a), big(b));
      expect(big(mine.result)).toEqual(ref.result);
      expect(mine.kind === "identitas" ? "identitas" : mine.kind).toBe(ref.kind);
      if (mine.third) {
        expect(toyOnCurve(mine.third)).toBe(true);
        expect(mine.line.some((q) => q.x === mine.third!.x && q.y === mine.third!.y)).toBe(true); // −R ada di garis terbungkus
        expect(mine.line.some((q) => q.x === a!.x && q.y === a!.y) && mine.line.some((q) => q.x === b!.x && q.y === b!.y)).toBe(true);
      }
    }
    expect(toyOrder(TOY.g)).toBe(pointOrder(C, C.g));
  });
  it("k·G langkah demi langkah sama dengan core/ec.scalarMul", () => {
    const n = toyOrder(TOY.g);
    for (let k = 1; k <= n; k++) {
      const steps = toyMul(k);
      expect(big(steps[steps.length - 1].acc)).toEqual(scalarMul(C, BigInt(k), C.g).point);
      expect(steps.filter((s) => s.op === "gandakan").length).toBe(k.toString(2).length);
    }
    expect(toyMul(n).at(-1)!.acc).toBeNull(); // n·G = O
  });
  it("kurva real: titik pilihan ada di kurva, penjumlahan menghasilkan titik di kurva, garis terpotong kotak", () => {
    for (const p of REAL_PRESETS) {
      const pt = realPreset(p.id)!;
      expect(pt.y ** 2).toBeCloseTo(pt.x ** 3 + 7, 9);
      expect(pt.x).toBeGreaterThan(X_MIN);
    }
    const r = realAdd(realPreset("A"), realPreset("B"));
    expect(r.result!.y ** 2).toBeCloseTo(r.result!.x ** 3 + 7, 6);
    expect(r.third!.y).toBeCloseTo(-r.result!.y, 12);
    const d = realAdd(realPreset("D"), realPreset("D"));
    expect(d.kind).toBe("double");
    expect(d.result!.y ** 2).toBeCloseTo(d.result!.x ** 3 + 7, 6);
    const pt = realPreset("A")!;
    expect(realAdd(pt, { x: pt.x, y: -pt.y }).result).toBeNull();
    const seg = clipLine(0.5, 0, 1, { minX: -3, maxX: 4, minY: -7, maxY: 7 })!;
    expect(seg[0].x).toBe(-3);
    expect(seg[1].x).toBe(4);
    expect(realY(2)).toBeCloseTo(Math.sqrt(15), 12);
  });
});
