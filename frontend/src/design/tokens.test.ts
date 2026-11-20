import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, over } from "./contrast";
import { color, contrastPairs, tokensCss } from "./tokens";

const resolve = (name: string): string => (name === "panel-on-deep" ? over(color["bg-panel"], color["bg-deep"]) : color[name as keyof typeof color]);

describe("token desain", () => {
  it("tokens.css sinkron dengan tokens.ts (jalankan `npm.cmd run tokens` bila gagal)", () => {
    expect(readFileSync("src/design/tokens.css", "utf8").replace(/\r\n/g, "\n")).toBe(tokensCss());
  });

  it("rumus kontras cocok dengan contoh WCAG (hitam-putih 21:1, abu #767676 di putih ≈ 4,54)", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#767676", "#FFFFFF")).toBeCloseTo(4.54, 2);
  });

  it("panel kaca dikomposit di atas bg-deep = #130c14", () => {
    expect(over(color["bg-panel"], color["bg-deep"])).toBe("#130c14");
  });

  for (const p of contrastPairs) {
    it(`kontras ${p.fg} di atas ${p.bg} ≥ ${p.min} (${p.note})`, () => {
      expect(contrast(color[p.fg], resolve(p.bg))).toBeGreaterThanOrEqual(p.min);
    });
  }

  it("teal-dim memang tidak layak untuk teks di atas glow (alasan larangan pemakaian sebagai teks)", () => {
    const glow55 = over("rgba(95, 245, 232, 0.55)", color["bg-deep"]);
    expect(contrast(color["teal-dim"], over(color["bg-panel"], glow55))).toBeLessThan(4.5);
  });
});
