import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { placeLabels } from "./labelLayout";

// DOM tiruan secukupnya: zona Visual 0..400 × 0..300, kendali mulai y = 260, tanpa bilah tab.
type Rect = { left: number; right: number; top: number; bottom: number; height: number };
const rect = (left: number, top: number, right: number, bottom: number): Rect => ({ left, right, top, bottom, height: bottom - top });
function fakeDom(zone = rect(0, 0, 400, 300), controlsTop = 260) {
  const zoneEl = {
    getBoundingClientRect: () => zone,
    querySelector: (sel: string) => (sel === ".lr-controls" ? { getBoundingClientRect: () => rect(0, controlsTop, 400, 300) } : null),
  };
  (globalThis as { document?: unknown }).document = {
    getElementById: (id: string) => (id === "lr-visual" ? zoneEl : null),
    querySelector: () => null,
  };
}
const label = (w = 120, hgt = 20) => ({ offsetWidth: w, offsetHeight: hgt, hidden: false, style: { transform: "" } }) as unknown as HTMLElement;
const pos = (el: HTMLElement) => {
  const m = /translate\((-?\d+)px, (-?\d+)px\)/.exec(el.style.transform);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
};

afterEach(() => { delete (globalThis as { document?: unknown }).document; });

describe("placeLabels", () => {
  it("dua label di titik yang sama tidak ditumpuk: label kedua digeser satu baris", () => {
    fakeDom();
    const a = label(), b = label();
    placeLabels([{ el: a, x: 200, y: 150, visible: true }, { el: b, x: 210, y: 150, visible: true }]);
    const pa = pos(a)!, pb = pos(b)!;
    expect(a.hidden).toBe(false);
    expect(b.hidden).toBe(false);
    expect(pa.y).toBe(150);
    expect(Math.abs(pb.y - pa.y)).toBeGreaterThanOrEqual(20); // setinggi label: tidak bertumpuk
  });

  it("label berdampingan yang tidak bersinggungan tetap di posisinya", () => {
    fakeDom();
    const a = label(100), b = label(100);
    placeLabels([{ el: a, x: 80, y: 150, visible: true }, { el: b, x: 300, y: 150, visible: true }]);
    expect(pos(a)!.y).toBe(150);
    expect(pos(b)!.y).toBe(150);
  });

  it("label di luar zona atau di bawah kendali disembunyikan; label di tepi ditahan di dalam zona", () => {
    fakeDom();
    const out = label(), low = label(), edge = label(120);
    placeLabels([{ el: out, x: 900, y: 100, visible: true }, { el: low, x: 200, y: 280, visible: true }, { el: edge, x: 5, y: 100, visible: true }]);
    expect(out.hidden).toBe(true);
    expect(low.hidden).toBe(true);
    expect(pos(edge)!.x).toBe(66); // 0 + 6 + 120/2
  });

  it("label tetap (fixed) yang bertabrakan disembunyikan, bukan digeser", () => {
    fakeDom();
    const a = label(), b = label();
    placeLabels([{ el: a, x: 200, y: 150, visible: true }, { el: b, x: 200, y: 150, visible: true, fixed: true }]);
    expect(a.hidden).toBe(false);
    expect(b.hidden).toBe(true);
  });

  it("modul ini tanpa impor, sehingga aman dipakai berkas kunci", () => {
    expect(/^\s*import\b/m.test(readFileSync("src/ui/labelLayout.ts", "utf8"))).toBe(false);
  });
});
