import { describe, expect, it } from "vitest";
import { DAY, type PricePoint, dca } from "../../core/dca";
import { colLabel, cumulativeBtc, dcaColumns, dcaProgress, dcaView, monthsPerCol, nextColEnd } from "./dcaView";

const T = (s: string) => Date.parse(`${s}T00:00:00Z`) / 1000;
/** Harga harian buatan: 100 → naik 1 per hari (deterministik). */
function pts(from: string, days: number, f = (i: number) => 100 + i): PricePoint[] {
  const t0 = T(from);
  return Array.from({ length: days }, (_, i) => ({ t: t0 + i * DAY, p: f(i) }));
}

describe("dcaView: kolom kalender", () => {
  it("lebar kolom mengikuti panjang rentang", () => {
    expect(monthsPerCol(T("2024-01-01"), T("2024-12-31"))).toBe(1);
    expect(monthsPerCol(T("2023-12-03"), T("2026-12-03"))).toBe(3);
    expect(monthsPerCol(T("2021-12-03"), T("2026-12-03"))).toBe(6);
    expect(monthsPerCol(T("2010-07-18"), T("2026-12-03"))).toBe(12);
  });

  it("label kolom", () => {
    expect(colLabel(2024 * 12 + 0, 1)).toEqual({ label: "Jan 2024", short: "Jan 24" });
    expect(colLabel(2024 * 12 + 3, 3)).toEqual({ label: "Kuartal 2 2024", short: "K2 24" });
    expect(colLabel(2024 * 12 + 6, 6)).toEqual({ label: "Semester 2 2024", short: "S2 24" });
    expect(colLabel(2024 * 12, 12)).toEqual({ label: "Tahun 2024", short: "2024" });
  });

  it("bulanan 12 bulan: 12 kolom, satu koin per kolom, BTC = USD ÷ harga", () => {
    const p = pts("2024-01-01", 400);
    const inp = { amount: 100, interval: "bulanan" as const, start: T("2024-01-01"), end: T("2024-12-31") };
    const r = dca(p, inp);
    const { m, cols, coins } = dcaColumns(r, inp.start, inp.end);
    expect(m).toBe(1);
    expect(cols).toHaveLength(12);
    expect(cols.every((c) => c.count === 1)).toBe(true);
    expect(coins.map((c) => c.col)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(cols[0].btc).toBeCloseTo(100 / 100, 12);
    expect(cols[1].btc).toBeCloseTo(100 / 131, 12); // 1 Feb = hari ke-31
  });

  it("kuartal mengikuti kalender, kolom kosong tetap ada, jumlah per kolom cocok dengan total", () => {
    const p = pts("2023-12-01", 1200, (i) => 100 + (i % 90));
    const inp = { amount: 50, interval: "mingguan" as const, start: T("2023-12-03"), end: T("2026-12-03") };
    const r = dca(p, inp);
    const { m, cols, coins } = dcaColumns(r, inp.start, inp.end);
    expect(m).toBe(3);
    expect(cols[0].label).toBe("Kuartal 4 2023");
    expect(cols.at(-1)!.label).toBe("Kuartal 4 2026");
    expect(cols).toHaveLength(13);
    expect(coins).toHaveLength(r.purchases.length);
    const sum = cols.reduce((a, c) => a + c.btc, 0);
    expect(sum).toBeCloseTo(r.btc, 10);
    expect(cols.reduce((a, c) => a + c.usd, 0)).toBeCloseTo(r.invested, 6);
    // Kolom tanpa pembelian (bila ada) bernilai nol.
    expect(cols.filter((c) => c.count === 0).every((c) => c.minPrice === 0 && c.btc === 0)).toBe(true);
    // Koin urut waktu → kolom tidak pernah mundur.
    for (let i = 1; i < coins.length; i++) expect(coins[i].col).toBeGreaterThanOrEqual(coins[i - 1].col);
    for (const c of cols) if (c.count) expect(c.minPrice).toBeLessThanOrEqual(c.maxPrice);
  });
});

describe("dcaView: hasil sementara", () => {
  const p = pts("2024-01-01", 400);
  const inp = { amount: 100, interval: "bulanan" as const, start: T("2024-01-01"), end: T("2024-12-31") };
  const r = dca(p, inp);
  const cum = cumulativeBtc(r);

  it("k = n sama persis dengan kalkulator (core/dca)", () => {
    const g = dcaProgress(r, cum, r.purchases.length);
    expect(g).toMatchObject({ done: true, invested: r.invested, btc: r.btc, value: r.value, change: r.change, valueT: r.endT });
  });

  it("k = 0 kosong; k di tengah dinilai pada harga pembelian ke-k", () => {
    expect(dcaProgress(r, cum, 0)).toMatchObject({ k: 0, invested: 0, btc: 0, value: 0, change: 0 });
    const g = dcaProgress(r, cum, 3);
    expect(g.invested).toBe(300);
    expect(g.btc).toBeCloseTo(100 / 100 + 100 / 131 + 100 / 160, 12);
    expect(g.price).toBe(r.purchases[2].price);
    expect(g.value).toBeCloseTo(g.btc * r.purchases[2].price, 9);
    expect(g.change).toBeCloseTo(g.value / 300 - 1, 12);
    expect(dcaProgress(r, cum, 99).done).toBe(true);
    expect(dcaProgress(r, cum, -5).k).toBe(0);
  });

  it("nextColEnd melompat ke akhir kolom berikutnya, lalu kembali ke kolom pertama", () => {
    const coins = [{ col: 0 }, { col: 0 }, { col: 1 }, { col: 3 }, { col: 3 }];
    expect(nextColEnd(coins, 0)).toBe(2);
    expect(nextColEnd(coins, 1)).toBe(2);
    expect(nextColEnd(coins, 2)).toBe(3);
    expect(nextColEnd(coins, 3)).toBe(5);
    expect(nextColEnd(coins, 5)).toBe(2);
    expect(nextColEnd([], 0)).toBe(0);
  });

  it("dcaView: shown dibatasi, maxColBtc = kolom terbesar", () => {
    const v = dcaView(r, inp.start, inp.end, 999, "k", false);
    expect(v.shown).toBe(12);
    expect(v.maxColBtc).toBeCloseTo(Math.max(...v.cols.map((c) => c.btc)), 15);
    expect(v.maxColBtc).toBeCloseTo(1, 12); // harga terendah (100) di Januari
    expect(dcaView(r, inp.start, inp.end, -3, "k", true)).toMatchObject({ shown: 0, illustration: true });
  });
});
