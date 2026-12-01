import { describe, expect, it } from "vitest";
import { sampleAddressData } from "../core/sample";
import { autoPick, coinId, coinView, currentPlan, resetToSample, setAddressData, setPayment, shownCoins, subscribeUtxo, togglePicked, utxoState } from "./utxoSession";

describe("sesi UTXO bersama", () => {
  it("awal: tiga koin contoh, koin #1 dipilih, 30.000 + fee 500 → kembalian 19.500", () => {
    resetToSample("tes");
    expect(shownCoins().map((c) => c.value)).toEqual([50_000, 12_000, 8_000]);
    expect(utxoState().data.simulated).toBe(true);
    expect(currentPlan()).toMatchObject({ ok: true, inputTotal: 50_000, change: 19_500, fee: 500 });
    expect(coinView("bayar").plan).toEqual({ payment: 30_000, change: 19_500, fee: 500 });
  });

  it("koin #3 saja tidak cukup → tanpa output di canvas; pilih otomatis memperbaiki; pelanggan diberi tahu", () => {
    resetToSample("tes");
    const seen: string[] = [];
    const off = subscribeUtxo((o) => { seen.push(o); });
    const [a, , c] = shownCoins().map(coinId);
    togglePicked(a, "x");
    togglePicked(c, "x");
    expect(currentPlan().ok).toBe(false);
    expect(coinView("bayar").plan).toBeNull();
    autoPick("y");
    expect([...utxoState().picked]).toEqual([a]);
    setPayment(60_000, 500, "z");
    autoPick("y");
    expect(currentPlan()).toMatchObject({ ok: true, inputTotal: 62_000, change: 1_500 });
    off();
    togglePicked(a, "sesudah");
    expect(seen).toEqual(["x", "x", "y", "z", "y"]);
  });

  it("data alamat baru mengganti koin dan pilihan; alamat kosong aman; saldo tidak dibatasi 24 koin", () => {
    const d = sampleAddressData();
    setAddressData({ ...d, simulated: undefined, utxos: [] }, "tes");
    expect(shownCoins()).toEqual([]);
    expect(currentPlan().ok).toBe(false);
    const many = Array.from({ length: 40 }, (_, i) => ({ txid: i.toString(16).padStart(64, "0"), vout: 0, value: 1000 + i, confirmed: true, block_height: 1, confirmations: 5 }));
    setAddressData({ ...d, utxos: many }, "tes");
    expect(shownCoins().length).toBe(24);
    expect(shownCoins()[0].value).toBe(1039);
    expect(utxoState().data.utxos.length).toBe(40);
    resetToSample("tes");
  });
});
