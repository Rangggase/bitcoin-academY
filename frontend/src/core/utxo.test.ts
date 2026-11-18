import { describe, expect, it } from "vitest";
import { ApiError, fetchAddress, fetchConfig } from "../net/api";
import { SAMPLE_ADDRESS, sampleAddressData } from "./sample";
import { DUST_LIMIT, autoSelect, coinScale, confirmationLabel, confirmations, fmtSat, planPayment, satToBtc, sumCoins, validateTestAddress } from "./utxo";

describe("satToBtc (tanpa float)", () => {
  it("contoh umum", () => {
    expect(satToBtc(0)).toBe("0.00000000");
    expect(satToBtc(1)).toBe("0.00000001");
    expect(satToBtc(100_000_000)).toBe("1.00000000");
    expect(satToBtc(123_456_789)).toBe("1.23456789");
    expect(satToBtc(2_100_000_000_000_000)).toBe("21000000.00000000");
    expect(satToBtc(-400)).toBe("-0.00000400");
  });
});

describe("konfirmasi", () => {
  it("rumus tinggi ujung − tinggi blok + 1", () => {
    expect(confirmations(1000, 1000)).toBe(1);
    expect(confirmations(1000, 995)).toBe(6);
    expect(confirmations(1000, null)).toBe(0);
    expect(confirmations(1000, 1005)).toBe(0); // blok “di masa depan” (reorg) tidak jadi negatif
  });
  it("label", () => {
    expect(confirmationLabel(0)).toMatch(/mempool/);
    expect(confirmationLabel(1)).toBe("1 konfirmasi");
    expect(confirmationLabel(7)).toBe("7 konfirmasi");
  });
});

describe("koin", () => {
  it("skala logaritmik di rentang 0.3 … 1", () => {
    expect(coinScale(1, 1000)).toBe(0.3);
    expect(coinScale(1000, 1000)).toBe(1);
    const mid = coinScale(31, 1000);
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(1);
    expect(coinScale(5, 1)).toBe(0.3);
  });
  it("sumCoins dan data contoh konsisten", () => {
    const d = sampleAddressData();
    expect(sumCoins(d.utxos)).toBe(d.balance.confirmed + d.balance.unconfirmed);
    expect(d.simulated).toBe(true);
    expect(d.utxos.map((c) => c.value)).toEqual([50_000, 12_000, 8_000]);
    expect(d.history.reduce((a, t) => a + t.net, 0)).toBe(70_000); // 100.000 − 50.000 + 12.000 + 8.000
    expect(SAMPLE_ADDRESS.startsWith("tb1")).toBe(true);
  });
  it("fmtSat memakai pemisah ribuan", () => expect(fmtSat(1234567)).toMatch(/1.234.567|1,234,567/));
});

describe("validateTestAddress", () => {
  const ok = (a: string, hrp = "tb") => validateTestAddress(a, hrp);
  it("alamat valid dan jenisnya", () => {
    expect(ok("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx")).toMatchObject({ ok: true, kind: "P2WPKH" });
    expect(ok("tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7")).toMatchObject({ ok: true, kind: "P2WSH" });
    expect(ok("tb1pqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesf3hn0c")).toMatchObject({ ok: true, kind: "P2TR" });
    expect(ok("mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r")).toMatchObject({ ok: true, kind: "P2PKH" });
    expect(ok("2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2")).toMatchObject({ ok: true, kind: "P2SH" });
  });
  it("normalisasi huruf besar Bech32", () => {
    const r = ok("TB1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KXPJZSX");
    expect(r.ok && r.normalized).toBe("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx");
  });
  it("mainnet ditolak (Bech32 dan Base58)", () => {
    for (const a of ["bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", "3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy"]) {
      expect(ok(a)).toMatchObject({ ok: false, reason: "mainnet" });
    }
  });
  it("salah ketik, huruf campur, kosong, dan karakter aneh", () => {
    expect(ok("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsy")).toMatchObject({ ok: false, reason: "checksum" });
    expect(ok("mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8s")).toMatchObject({ ok: false, reason: "checksum" });
    expect(ok("tb1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq47Zagq")).toMatchObject({ ok: false });
    expect(ok("")).toMatchObject({ ok: false, reason: "kosong" });
    expect(ok("../etc/passwd")).toMatchObject({ ok: false, reason: "format" });
  });
  it("awalan harus cocok dengan jaringan", () => {
    expect(ok("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", "bcrt")).toMatchObject({ ok: false, reason: "hrp" });
  });
});

describe("simulasi UTXO (konsep)", () => {
  const coins = [50_000, 12_000, 8_000];
  it("koin dihabiskan utuh, kembalian = input − bayar − fee", () => {
    const p = planPayment(coins, [0], 30_000, 500);
    expect(p).toMatchObject({ ok: true, inputTotal: 50_000, change: 19_500, fee: 500 });
    expect(p.inputTotal).toBe(p.payment + p.change + p.fee);
  });
  it("dana tidak cukup dijelaskan, dengan angka kekurangan", () => {
    const p = planPayment(coins, [2], 30_000, 500);
    expect(p.ok).toBe(false);
    expect(p.error).toContain("Kurang");
    expect(planPayment(coins, [1, 2], 20_000, 0).ok).toBe(true); // 12.000 + 8.000 = 20.000 pas
    expect(planPayment(coins, [1, 2], 20_000, 1).ok).toBe(false);
  });
  it("kembalian debu dimasukkan ke fee", () => {
    const p = planPayment(coins, [0], 49_800, 100);
    expect(p.ok).toBe(true);
    expect(p.change).toBe(0);
    expect(p.fee).toBe(200);
    expect(100 < DUST_LIMIT).toBe(true);
  });
  it("masukan tidak valid", () => {
    expect(planPayment(coins, [], 1000, 0).ok).toBe(false);
    expect(planPayment(coins, [0], 0, 0).ok).toBe(false);
    expect(planPayment(coins, [0], 1.5, 0).ok).toBe(false);
    expect(planPayment(coins, [0], 1000, -1).ok).toBe(false);
    expect(planPayment(coins, [0, 0, 9], 1000, 0).selected).toEqual([0]); // duplikat dan indeks liar dibuang
  });
  it("pilih otomatis: terbesar dulu sampai cukup", () => {
    expect(autoSelect(coins, 30_000, 500)).toEqual([0]);
    expect(autoSelect(coins, 55_000, 500)).toEqual([0, 1]);
    expect(autoSelect(coins, 1_000_000, 0)).toEqual([0, 1, 2]); // tidak cukup: semua dipilih, perencanaan lalu menolak
  });
});

describe("klien API (fetch palsu)", () => {
  const json = (status: number, body: unknown): typeof fetch => (async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
  it("config dan address memakai URL yang benar dan meng-encode parameter", async () => {
    const seen: string[] = [];
    const f = (async (u: string) => { seen.push(u); return new Response("{}", { status: 200 }); }) as unknown as typeof fetch;
    await fetchConfig(f);
    await fetchAddress("tb1qabc", "signet", f);
    expect(seen).toEqual(["/api/config", "/api/address/tb1qabc?network=signet"]);
  });
  it("pesan detail dari backend diteruskan", async () => {
    await expect(fetchAddress("x", "signet", json(400, { detail: "Alamat mainnet ditolak" }))).rejects.toMatchObject({ status: 400, message: "Alamat mainnet ditolak" });
  });
  it("429/502/504 tanpa detail memakai pesan yang jelas", async () => {
    await expect(fetchAddress("x", "signet", json(429, {}))).rejects.toThrow(/membatasi/);
    await expect(fetchAddress("x", "signet", json(502, {}))).rejects.toThrow(/bermasalah/);
    await expect(fetchAddress("x", "signet", json(504, {}))).rejects.toThrow(/tepat waktu/);
  });
  it("backend mati (fetch melempar) menjadi pesan petunjuk", async () => {
    const dead = (async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch;
    await expect(fetchConfig(dead)).rejects.toMatchObject({ status: 0 });
    await expect(fetchConfig(dead)).rejects.toThrow(/Backend tidak terjangkau/);
  });
  it("respons bukan JSON ditolak", async () => {
    const html = (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
    await expect(fetchConfig(html)).rejects.toBeInstanceOf(ApiError);
  });
});
