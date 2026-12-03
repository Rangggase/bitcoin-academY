import { describe, expect, it } from "vitest";
import { numFmt } from "./numfmt";

describe("numFmt", () => {
  it("memakai ulang formatter untuk opsi yang sama", () => {
    expect(numFmt({ maximumFractionDigits: 1 })).toBe(numFmt({ maximumFractionDigits: 1 }));
    expect(numFmt({ maximumFractionDigits: 1 })).not.toBe(numFmt({ maximumFractionDigits: 2 }));
  });
  it("hasilnya sama dengan Intl.NumberFormat id-ID baru", () => {
    const cases: [Intl.NumberFormatOptions, number][] = [
      [{}, 1234567], [{ maximumFractionDigits: 1, minimumFractionDigits: 1 }, -12.345],
      [{ style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }, 98765.4],
      [{ maximumFractionDigits: 1, notation: "compact" }, 1_250_000],
    ];
    for (const [o, v] of cases) expect(numFmt(o).format(v)).toBe(new Intl.NumberFormat("id-ID", o).format(v));
  });
});
