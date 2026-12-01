import { describe, expect, it } from "vitest";
import { MAX_COINS, coinBounds, coinLayout, coinThickness, stackStep } from "./coins";
import type { CoinView } from "./levelViews";

const txid = (n: number) => n.toString(16).padStart(2, "0").repeat(32);
const coin = (n: number, value: number, confirmations = 6) => ({ id: `${txid(n)}:0`, value, confirmations, txid: txid(n) });
const base: CoinView = { kind: "coins", mode: "pisah", coins: [coin(1, 50_000), coin(2, 12_000), coin(3, 8_000, 0)], focus: null, picked: [], plan: null };
const overlap = (a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 1e-9;

describe("tata letak koin UTXO", () => {
  it("setiap UTXO menjadi tepat satu koin; koin bernilai lebih besar lebih lebar", () => {
    for (const mode of ["pisah", "tumpuk", "bayar"] as const) {
      expect(coinLayout({ ...base, mode }).filter((p) => p.role === "coin").map((p) => p.key).sort()).toEqual(base.coins.map((c) => `coin:${c.id}`).sort());
    }
    const r = coinLayout(base).map((p) => p.r);
    expect(r[0]).toBeGreaterThan(r[1]);
    expect(r[1]).toBeGreaterThan(r[2]);
  });

  it("koin tidak saling menimpa di mode pisah dan bayar, untuk 1 sampai 24 koin", () => {
    for (let n = 1; n <= MAX_COINS; n++) {
      const coins = Array.from({ length: n }, (_, i) => coin(i + 1, 1000 * (i + 1)));
      const bayar: CoinView = { ...base, coins, mode: "bayar", picked: coins.slice(0, Math.ceil(n / 2)).map((c) => c.id), plan: { payment: 900_000, change: 900_000, fee: 500 } };
      for (const v of [{ ...base, coins }, bayar]) {
        const p = coinLayout(v);
        for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) expect(overlap(p[i], p[j]), `${n} koin, ${v.mode}: ${p[i].key} vs ${p[j].key}`).toBe(false);
      }
    }
  });

  it("tumpukan: terbesar di dasar, semua rebah, jarak sama (tinggi = jumlah koin), tidak saling tembus", () => {
    const p = coinLayout({ ...base, mode: "tumpuk" });
    expect(p.map((x) => x.value)).toEqual([50_000, 12_000, 8_000]);
    expect(p.every((x) => x.flat)).toBe(true);
    expect(p[1].y - p[0].y).toBeCloseTo(p[2].y - p[1].y, 9);
    for (let n = 1; n <= MAX_COINS; n++) expect(coinThickness(n)).toBeLessThan(stackStep(n));
    const b = coinBounds(coinLayout({ ...base, mode: "tumpuk", coins: Array.from({ length: 24 }, (_, i) => coin(i + 1, 1000)) }));
    expect(b.maxY - b.minY).toBeLessThan(5.2);
  });

  it("bayar: koin terpilih pindah ke input UTUH; jumlah input = penerima + kembalian + fee", () => {
    const p = coinLayout({ ...base, mode: "bayar", picked: [base.coins[0].id], plan: { payment: 30_000, change: 19_500, fee: 500 } });
    const inp = p.filter((x) => x.group === "input");
    const outs = p.filter((x) => x.group === "output" || x.group === "penambang");
    expect(inp.map((x) => x.value)).toEqual([50_000]);
    expect(outs.map((x) => [x.role, x.value])).toEqual([["pay", 30_000], ["change", 19_500], ["fee", 500]]);
    expect(inp.reduce((a, x) => a + x.value, 0)).toBe(outs.reduce((a, x) => a + x.value, 0));
    expect(p.filter((x) => x.group === "dompet").length).toBe(2);
  });

  it("tanpa rencana sah tidak ada output; kembalian 0 dan fee 0 tidak digambar", () => {
    expect(coinLayout({ ...base, mode: "bayar", picked: [base.coins[2].id] }).some((x) => x.role !== "coin")).toBe(false);
    expect(coinLayout({ ...base, mode: "bayar", picked: [base.coins[0].id], plan: { payment: 50_000, change: 0, fee: 0 } }).filter((x) => x.role !== "coin").map((x) => x.role)).toEqual(["pay"]);
  });

  it("fokus: koin terpilih maju, yang lain diredupkan; alamat kosong dan lebih dari 24 koin aman", () => {
    const p = coinLayout({ ...base, focus: base.coins[1].id });
    expect(p.map((x) => x.muted)).toEqual([true, false, true]);
    expect(p[1].z).toBeGreaterThan(p[0].z);
    expect(coinLayout({ ...base, coins: [] })).toEqual([]);
    expect(coinLayout({ ...base, coins: Array.from({ length: 40 }, (_, i) => coin(i + 1, 1000 + i)) }).length).toBe(MAX_COINS);
  });
});
