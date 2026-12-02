import { describe, expect, it } from "vitest";
import { closeCooperative, current, deltaVsLatest, forceClose, openChannel, pay } from "./channel";
import {
  dustThreshold, MAX_BLOCK_WEIGHT, netValue, outputSize, selfishRevenue, selfishThreshold, simulateSelfish, spendSize, throughput,
} from "./security";

describe("selfish mining (Eyal & Sirer 2013)", () => {
  it("ambang: γ = 0 → 1/3, γ = 0,5 → 1/4, γ = 1 → 0", () => {
    expect(selfishThreshold(0)).toBeCloseTo(1 / 3, 12);
    expect(selfishThreshold(0.5)).toBeCloseTo(1 / 4, 12);
    expect(selfishThreshold(1)).toBe(0);
  });
  it("tepat di ambang, pendapatan = α (tidak untung, tidak rugi)", () => {
    for (const g of [0, 0.25, 0.5, 0.75]) {
      const a = selfishThreshold(g);
      expect(selfishRevenue(a, g)).toBeCloseTo(a, 9);
    }
  });
  it("di bawah ambang rugi, di atas ambang untung", () => {
    expect(selfishRevenue(0.25, 0)).toBeLessThan(0.25);
    expect(selfishRevenue(0.4, 0)).toBeGreaterThan(0.4);
    expect(selfishRevenue(0.3, 0.5)).toBeGreaterThan(0.3);
  });
  it("simulasi mesin keadaan cocok dengan rumus tertutup (2 juta blok, ±0,004)", () => {
    for (const [a, g] of [[0.2, 0], [0.3, 0.5], [0.35, 0], [0.4, 1], [0.45, 0.25]] as const) {
      const s = simulateSelfish(a, g, 2_000_000, 42);
      expect(Math.abs(s.share - selfishRevenue(a, g)), `α=${a} γ=${g}`).toBeLessThan(0.004);
    }
  });
  it("simulasi deterministik dan mencatat blok jujur yang terbuang", () => {
    const a = simulateSelfish(0.35, 0.5, 100_000, 3);
    expect(simulateSelfish(0.35, 0.5, 100_000, 3)).toEqual(a);
    expect(a.orphanedHonest).toBeGreaterThan(a.orphanedPool);
  });
  it("menolak α ≥ 0,5", () => expect(() => selfishRevenue(0.5, 0)).toThrow());
});

describe("batas debu (GetDustThreshold Bitcoin Core, 3000 sat/kvB)", () => {
  it("cocok dengan komentar kode Core: P2PKH 546, P2WPKH 294", () => {
    expect(dustThreshold("p2pkh").threshold).toBe(546);
    expect(dustThreshold("p2wpkh").threshold).toBe(294);
  });
  it("ukuran yang dipakai: 34+148 dan 31+67 byte", () => {
    expect(outputSize("p2pkh") + spendSize("p2pkh")).toBe(182);
    expect(outputSize("p2wpkh") + spendSize("p2wpkh")).toBe(98);
  });
  it("tipe lain: P2SH 540, P2WSH 330, P2TR 330, OP_RETURN 0", () => {
    expect(dustThreshold("p2sh").threshold).toBe(540);
    expect(dustThreshold("p2wsh").threshold).toBe(330);
    expect(dustThreshold("p2tr").threshold).toBe(330);
    expect(dustThreshold("op_return").threshold).toBe(0);
  });
  it("fee rate lain dibulatkan ke atas (EvaluateFeeUp)", () => {
    expect(dustThreshold("p2wpkh", 1000).threshold).toBe(98);
    expect(dustThreshold("p2wpkh", 1001).threshold).toBe(99); // 98,098 → 99
  });
  it("nilai bersih koin debu bisa negatif pada fee tinggi", () => {
    expect(netValue(294, 5, 68)).toBe(-46);
    expect(netValue(10_000, 5, 68)).toBe(9660);
  });
});

describe("kapasitas on-chain", () => {
  it("4 juta WU, transaksi 140 vB → 7.142 tx/blok, ±11,9 tx/dtk", () => {
    const t = throughput(MAX_BLOCK_WEIGHT, 140, 1.6, 2);
    expect(t.txPerBlock).toBe(7142);
    expect(t.tps).toBeCloseTo(11.903, 3);
    expect(t.txPerDay).toBe(7142 * 144);
    expect(t.storagePerYearGB).toBeCloseTo(1.6 * 144 * 365.25 / 1000, 6);
    expect(Math.round(t.peoplePerMonth)).toBe(Math.round((7142 * 144 * 30) / 2));
  });
  it("parameter tidak valid ditolak", () => expect(() => throughput(0, 140, 1, 1)).toThrow());
});

describe("SIMULASI kanal pembayaran", () => {
  it("pembayaran off-chain membuat commitment baru tanpa transaksi on-chain", () => {
    const c = openChannel("alice", 100_000);
    pay(c, "alice", 30_000);
    pay(c, "bob", 5_000);
    expect(current(c)).toEqual({ n: 2, alice: 75_000, bob: 25_000 });
    expect(c.payments).toBe(2);
    expect(() => pay(c, "bob", 25_001)).toThrow(/tidak cukup/);
  });
  it("tutup kooperatif: satu transaksi, tanpa masa tunggu", () => {
    const c = openChannel("alice", 100_000);
    pay(c, "alice", 40_000);
    const r = closeCooperative(c, "bob");
    expect(r.payout).toEqual({ alice: 60_000, bob: 40_000 });
    expect(r.onchainTx).toBe(1);
    expect(r.delayBlocks).toBe(0);
    expect(() => pay(c, "alice", 1)).toThrow(/ditutup/);
  });
  it("tutup paksa dengan keadaan terakhir: dana penutup tertahan to_self_delay", () => {
    const c = openChannel("alice", 100_000, 144);
    pay(c, "alice", 40_000);
    const r = forceClose(c, "alice", 1, true);
    expect(r.kind).toBe("paksa");
    expect(r.delayFor).toBe("alice");
    expect(r.delayBlocks).toBe(144);
    expect(deltaVsLatest(c)).toEqual({ alice: 0, bob: 0 });
  });
  it("menyiarkan keadaan lama saat lawan memantau → dihukum, lawan mengambil semua", () => {
    const c = openChannel("alice", 100_000);
    pay(c, "alice", 40_000); // keadaan 1: alice 60k, bob 40k
    const r = forceClose(c, "alice", 0, true); // alice mencoba keadaan 0 (alice 100k)
    expect(r.kind).toBe("curang-dihukum");
    expect(r.payout).toEqual({ alice: 0, bob: 100_000 });
    expect(deltaVsLatest(c)).toEqual({ alice: -60_000, bob: 60_000 });
  });
  it("menyiarkan keadaan lama saat tidak ada yang memantau → kecurangan lolos", () => {
    const c = openChannel("alice", 100_000);
    pay(c, "alice", 40_000);
    const r = forceClose(c, "alice", 0, false);
    expect(r.kind).toBe("curang-lolos");
    expect(deltaVsLatest(c)).toEqual({ alice: 40_000, bob: -40_000 });
  });
});
