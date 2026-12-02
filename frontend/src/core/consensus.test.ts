import { describe, expect, it } from "vitest";
import {
  attackerSuccess, blockSubsidy, confirmationsFor, eras, formatBtc, issuedThrough, MAX_SUPPLY_SAT, nextRetargetHeight, retarget,
  simulateAttack, simulateStale, TARGET_TIMESPAN,
} from "./consensus";
import {
  broadcastPayment, chainTo, confirmations, converged, mempoolOf, mine, newForkSim, relayAll, relayNext, reorgScenario, staleBlocks,
} from "./forksim";

describe("penyesuaian kesulitan (vektor resmi Bitcoin Core pow_tests.cpp)", () => {
  it("get_next_work: blok #32255, tanpa batas → 0x1d00d86a", () => {
    const r = retarget({ oldBits: 0x1d00ffff, firstTime: 1261130161, lastTime: 1262152739 });
    expect(r.newBits).toBe(0x1d00d86a);
    expect(r.clamped).toBeNull();
    expect(r.difficultyRatio).toBeGreaterThan(1.18);
    expect(r.difficultyRatio).toBeLessThan(1.19);
  });
  it("get_next_work_pow_limit: periode pertama terlalu lambat, dibatasi powLimit → 0x1d00ffff", () => {
    const r = retarget({ oldBits: 0x1d00ffff, firstTime: 1231006505, lastTime: 1233061996 });
    expect(r.newBits).toBe(0x1d00ffff);
    expect(r.hitPowLimit).toBe(true);
  });
  it("get_next_work_lower_limit_actual: terlalu cepat, dibatasi T/4 → 0x1c0168fd", () => {
    const r = retarget({ oldBits: 0x1c05a3f4, firstTime: 1279008237, lastTime: 1279297671 });
    expect(r.newBits).toBe(0x1c0168fd);
    expect(r.clamped).toBe("bawah");
    expect(r.usedTimespan).toBe(TARGET_TIMESPAN / 4);
  });
  it("get_next_work_lower_limit_rounding: mantisa bukan kelipatan empat → 0x1c0168fd", () => {
    const r = retarget({ oldBits: 0x1c05a3f5, firstTime: 1279297671 - TARGET_TIMESPAN / 4, lastTime: 1279297671 });
    expect(r.newBits).toBe(0x1c0168fd);
  });
  it("get_next_work_negative_actual: rentang negatif dibatasi T/4 → 0x1c0168fd", () => {
    const r = retarget({ oldBits: 0x1c05a3f4, firstTime: 1279297671, lastTime: 1279008237 });
    expect(r.actualTimespan).toBeLessThan(0);
    expect(r.newBits).toBe(0x1c0168fd);
  });
  it("get_next_work_upper_limit_actual: terlalu lambat, dibatasi 4T → 0x1d00e1fd", () => {
    const r = retarget({ oldBits: 0x1c387f6f, firstTime: 1263163443, lastTime: 1269211443 });
    expect(r.newBits).toBe(0x1d00e1fd);
    expect(r.clamped).toBe("atas");
  });
  it("tepat 14 hari tidak mengubah target", () => {
    const r = retarget({ oldBits: 0x1c05a3f4, firstTime: 0, lastTime: TARGET_TIMESPAN });
    expect(r.newBits).toBe(0x1c05a3f4);
    expect(r.difficultyRatio).toBeCloseTo(1, 9);
  });
  it("tinggi retarget berikutnya", () => {
    expect(nextRetargetHeight(0)).toBe(2016);
    expect(nextRetargetHeight(2015)).toBe(2016);
    expect(nextRetargetHeight(2016)).toBe(4032);
  });
});

describe("subsidi dan halving (GetBlockSubsidy)", () => {
  it("50 → 25 → 12,5 BTC tepat di batas halving", () => {
    expect(blockSubsidy(0)).toBe(5_000_000_000n);
    expect(blockSubsidy(209_999)).toBe(5_000_000_000n);
    expect(blockSubsidy(210_000)).toBe(2_500_000_000n);
    expect(blockSubsidy(420_000)).toBe(1_250_000_000n);
    expect(blockSubsidy(840_000)).toBe(312_500_000n);
    expect(blockSubsidy(1_050_000)).toBe(156_250_000n);
  });
  it("subsidi terakhir 1 sat di era 32, lalu nol; aman untuk halving ≥ 64", () => {
    expect(blockSubsidy(6_929_999)).toBe(1n);
    expect(blockSubsidy(6_930_000)).toBe(0n);
    expect(blockSubsidy(64 * 210_000)).toBe(0n);
    expect(eras().length).toBe(33);
  });
  it("total pasokan = 20.999.999,9769 BTC (bukan tepat 21 juta karena pembulatan ke bawah)", () => {
    expect(eras().at(-1)!.cumulative).toBe(MAX_SUPPLY_SAT);
    expect(issuedThrough(10_000_000)).toBe(MAX_SUPPLY_SAT);
    expect(formatBtc(MAX_SUPPLY_SAT)).toBe("20.999.999,9769 BTC");
  });
  it("cetakan kumulatif sampai blok tertentu", () => {
    expect(issuedThrough(0)).toBe(5_000_000_000n);
    expect(issuedThrough(209_999)).toBe(210_000n * 5_000_000_000n);
    expect(issuedThrough(210_000)).toBe(210_000n * 5_000_000_000n + 2_500_000_000n);
    expect(() => blockSubsidy(-1)).toThrow();
  });
});

describe("peluang penyerang (whitepaper bagian 11)", () => {
  it("cocok dengan tabel q = 0,1 dan q = 0,3 di whitepaper (7 desimal)", () => {
    const tbl: [number, number, number][] = [
      [0.1, 0, 1], [0.1, 1, 0.2045873], [0.1, 2, 0.0509779], [0.1, 3, 0.0131722], [0.1, 4, 0.0034552], [0.1, 5, 0.0009137],
      [0.1, 6, 0.0002428], [0.1, 7, 0.0000647], [0.1, 8, 0.0000173], [0.1, 9, 0.0000046], [0.1, 10, 0.0000012],
      [0.3, 0, 1], [0.3, 5, 0.1773523], [0.3, 10, 0.0416605], [0.3, 15, 0.0101008], [0.3, 20, 0.0024804], [0.3, 25, 0.0006132],
      [0.3, 30, 0.0001522], [0.3, 35, 0.0000379], [0.3, 40, 0.0000095], [0.3, 45, 0.0000024], [0.3, 50, 0.0000006],
    ];
    for (const [q, z, p] of tbl) expect(Math.abs(attackerSuccess(q, z) - p), `q=${q} z=${z}`).toBeLessThan(5e-8);
  });
  it("cocok dengan tabel konfirmasi minimum untuk P < 0,1%", () => {
    const tbl: [number, number][] = [[0.1, 5], [0.15, 8], [0.2, 11], [0.25, 15], [0.3, 24], [0.35, 41], [0.4, 89], [0.45, 340]];
    for (const [q, z] of tbl) expect(confirmationsFor(q), `q=${q}`).toBe(z);
  });
  it("q ≥ 50%: penyerang pasti menyusul", () => {
    expect(attackerSuccess(0.5, 100)).toBe(1);
    expect(attackerSuccess(0.6, 6)).toBe(1);
    expect(confirmationsFor(0.5)).toBeNull();
  });
  it("Monte Carlo deterministik dan mendekati rumus (beda model, toleransi longgar)", () => {
    const a = simulateAttack(0.3, 6, 20_000, 7);
    expect(simulateAttack(0.3, 6, 20_000, 7)).toEqual(a);
    expect(Math.abs(a.rate - attackerSuccess(0.3, 6))).toBeLessThan(0.05);
  });
});

describe("SIMULASI blok stale karena propagasi", () => {
  it("tanpa jeda tidak ada fork; jeda besar menambah fork; mendekati perkiraan", () => {
    expect(simulateStale(5000, 0, 0.5, 1).forks).toBe(0);
    const s = simulateStale(50_000, 30, 0.5, 1);
    expect(s.theory).toBeCloseTo(0.5 * (1 - Math.exp(-30 / 600)), 9);
    expect(Math.abs(s.staleRate - s.theory)).toBeLessThan(0.006);
    expect(simulateStale(50_000, 60, 0.5, 1).forks).toBeGreaterThan(s.forks);
  });
});

describe("SIMULASI fork dan reorganisasi", () => {
  it("dengan siaran otomatis semua node sepakat dan tidak ada fork", () => {
    const s = newForkSim(true);
    mine(s, "A"); mine(s, "B"); mine(s, "A");
    expect(converged(s)).toBe(true);
    expect(chainTo(s, s.views.anda.tip)).toEqual(["G", "A1", "B1", "A2"]);
    expect(staleBlocks(s, "anda")).toEqual([]);
  });

  it("fork dan seri: tiap node tetap pada blok yang lebih dulu diterima (first-seen)", () => {
    const s = newForkSim(false);
    mine(s, "A");
    mine(s, "B");
    relayAll(s);
    expect(s.views.anda.tip).toBe("A1"); // A1 diterima lebih dulu
    expect(s.views.A.tip).toBe("A1");
    expect(s.views.B.tip).toBe("B1"); // B tetap pada bloknya sendiri
    expect(converged(s)).toBe(false);
    mine(s, "B"); // B2 di atas B1 memutus seri
    relayAll(s);
    expect(converged(s)).toBe(true);
    expect(chainTo(s, s.views.anda.tip)).toEqual(["G", "B1", "B2"]);
    expect(staleBlocks(s, "anda")).toEqual(["A1"]);
  });

  it("reorg: pembayaran di blok stale kembali ke mempool, coinbase blok stale hilang", () => {
    const s = reorgScenario();
    expect(s.blocks.A1.txs).toContain("tx-bayar");
    expect(s.blocks.B1.txs).not.toContain("tx-bayar"); // B belum menerima transaksinya
    expect(confirmations(s, "anda")).toBe(0); // blok belum sampai ke Node Anda
    expect(mempoolOf(s, "anda")).toEqual(["tx-bayar"]);
    relayAll(s); // Anda menerima A1 (1 konfirmasi), B1 (seri), lalu B2 (lebih berat → reorg)
    const ev = s.log.find((e) => e.node === "anda")!;
    expect(ev.depth).toBe(1);
    expect(ev.disconnected).toEqual(["A1"]);
    expect(ev.connected).toEqual(["B1", "B2"]);
    expect(ev.lostCoinbase).toEqual(["coinbase-A1"]);
    expect(ev.returnedToMempool).toEqual(["tx-bayar"]);
    expect(confirmations(s, "anda")).toBe(0);
    expect(mempoolOf(s, "anda")).toEqual(["tx-bayar"]);
    expect(s.log.some((e) => e.node === "A" && e.depth === 1)).toBe(true); // A juga pindah rantai
    // Blok berikutnya memasukkan pembayaran lagi
    const b3 = mine(s, "B");
    expect(b3.txs).toContain("tx-bayar");
    relayAll(s);
    expect(confirmations(s, "anda")).toBe(1);
    expect(mempoolOf(s, "anda")).toEqual([]);
  });

  it("sebarkan satu per satu: konfirmasi naik ke 1 lalu turun ke 0 saat reorg", () => {
    const s = reorgScenario();
    expect(relayNext(s)).toBe("A1");
    expect(confirmations(s, "anda")).toBe(1);
    expect(relayNext(s)).toBe("B1");
    expect(s.views.anda.tip).toBe("A1"); // seri, first-seen
    expect(relayNext(s)).toBe("B2");
    expect(confirmations(s, "anda")).toBe(0);
    expect(s.log.filter((e) => e.node === "anda").length).toBe(1);
    expect(relayNext(s)).toBeNull();
  });

  it("dengan siaran otomatis, pembayaran langsung sampai ke semua node", () => {
    const s = newForkSim(true);
    broadcastPayment(s);
    expect(s.paymentAt.sort()).toEqual(["A", "B", "anda"]);
    mine(s, "B");
    expect(confirmations(s, "anda")).toBe(1);
    mine(s, "A");
    expect(confirmations(s, "anda")).toBe(2);
  });
});
