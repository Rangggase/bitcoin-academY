import { describe, expect, it } from "vitest";
import { compareDcaLump, convertSeries } from "./compare";
import { DAY, type PricePoint } from "./dca";

// Data SINTETIS (bukan harga pasar).
const T0 = Date.UTC(2024, 0, 1) / 1000;
const synth = (prices: number[], step = DAY): PricePoint[] => prices.map((p, i) => ({ t: T0 + i * step, p }));

describe("DCA vs lump sum (dihitung tangan)", () => {
  // Harga 100, 50, 200, 100 per minggu. DCA 100/minggu → setor 400, 4,5 koin, nilai 450.
  // Lump sum 400 pada minggu pertama (harga 100) → 4 koin, nilai 400.
  const pts = synth([100, 50, 200, 100], 7 * DAY);
  const c = compareDcaLump(pts, { amount: 100, interval: "mingguan", start: T0, end: T0 + 21 * DAY });
  it("jumlah uang sama, hasil akhir berbeda", () => {
    expect(c.lump.invested).toBe(400);
    expect(c.lump.btc).toBe(4);
    expect(c.lump.value).toBe(400);
    expect(c.lump.change).toBe(0);
    expect(c.dca.value).toBeCloseTo(450, 9);
    expect(c.diff).toBeCloseTo(-50, 9);
  });
  it("deret: lump sum di atas DCA pada 3 dari 4 titik", () => {
    expect(c.series.map((s) => s.lumpValue)).toEqual([400, 200, 800, 400]);
    expect(c.series.map((s) => Math.round(s.dcaValue))).toEqual([100, 150, 700, 450]);
    expect(c.series.map((s) => s.dcaInvested)).toEqual([100, 200, 300, 400]);
    expect(c.lumpAheadShare).toBe(0.75);
  });
  it("titik terburuk (rugi di atas kertas): DCA −25%, lump sum −50%, keduanya di minggu ke-2", () => {
    expect(c.dcaWorst).toEqual({ t: T0 + 7 * DAY, ratio: -0.25 });
    expect(c.lumpWorst).toEqual({ t: T0 + 7 * DAY, ratio: -0.5 });
  });
  it("lump sum dibeli pada pembelian DCA pertama, bukan pada tanggal sebelum data", () => {
    const c2 = compareDcaLump(pts, { amount: 100, interval: "mingguan", start: T0 - 14 * DAY, end: T0 + 21 * DAY });
    expect(c2.dca.skipped).toBe(2);
    expect(c2.lump.t).toBe(T0);
    expect(c2.lump.invested).toBe(400);
  });
  it("harga naik terus: lump sum lebih tinggi; harga turun terus: DCA lebih tinggi (bukan aturan umum, hanya ilustrasi)", () => {
    const up = compareDcaLump(synth([100, 110, 120, 130], 7 * DAY), { amount: 100, interval: "mingguan", start: T0, end: T0 + 21 * DAY });
    const down = compareDcaLump(synth([130, 120, 110, 100], 7 * DAY), { amount: 100, interval: "mingguan", start: T0, end: T0 + 21 * DAY });
    expect(up.diff).toBeGreaterThan(0);
    expect(down.diff).toBeLessThan(0);
  });
});

describe("konversi ke Rupiah", () => {
  it("harga × kurs terakhir yang diketahui; titik sebelum kurs pertama dilewati", () => {
    const btc = synth([100, 200, 300, 400]);
    const fx = [{ t: T0 + DAY, p: 10_000 }, { t: T0 + 3 * DAY, p: 11_000 }]; // hari ke-2 tanpa kurs (mis. akhir pekan)
    const r = convertSeries(btc, fx);
    expect(r.skipped).toBe(1);
    expect(r.points).toEqual([{ t: T0 + DAY, p: 2_000_000 }, { t: T0 + 2 * DAY, p: 3_000_000 }, { t: T0 + 3 * DAY, p: 4_400_000 }]);
    expect(r.maxGapDays).toBe(1);
  });
  it("DCA dalam Rupiah = DCA atas deret harga Rupiah (setoran Rupiah tetap)", () => {
    const btc = synth([100, 100], 7 * DAY);
    const fx = [{ t: T0, p: 15_000 }, { t: T0 + 7 * DAY, p: 16_000 }]; // Rupiah melemah, harga USD tetap
    const idr = convertSeries(btc, fx).points;
    const c = compareDcaLump(idr, { amount: 1_500_000, interval: "mingguan", start: T0, end: T0 + 7 * DAY });
    // Minggu 1: 1,5 jt / 1,5 jt = 1 koin. Minggu 2: 1,5 jt / 1,6 jt = 0,9375 koin. Nilai 1,9375 × 1,6 jt = 3,1 jt.
    expect(c.dca.btc).toBeCloseTo(1.9375, 12);
    expect(c.dca.value).toBeCloseTo(3_100_000, 6);
    expect(c.dca.change).toBeCloseTo(3.1 / 3 - 1, 12); // untung dalam Rupiah murni karena kurs, harga USD tidak berubah
  });
});
