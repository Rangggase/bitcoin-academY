import { hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { pubKey } from "./bip32";
import { p2wpkh } from "./address";
import {
  type SelectionParams, type Utxo, branchAndBound, compareStrategies, costOfChange, effectiveValue, evaluate, largestFirst, oldestFirst, singleRandomDraw, smallestFirst,
} from "./coinselect";
import {
  INCREMENTAL_RELAY_NEW, INCREMENTAL_RELAY_OLD, type TxFacts, blocksToMinutes, checkReplacement, cpfpChildFee, minReplacementFee, packageRate, projectedBlock, signalsRbf,
} from "./rbfcpfp";
import { buildPayment } from "./txbuild";
import { estimateSize, feeFor } from "./txsize";

describe("ukuran transaksi (byte, weight, vbyte)", () => {
  it("1 input P2WPKH + 2 output P2WPKH = 562 WU = 141 vB (sama dengan transaksi buatan Menengah)", () => {
    const e = estimateSize({ p2wpkh: 1 }, { p2wpkh: 2 });
    expect(e.weight).toBe(562);
    expect(e.vsize).toBe(141);
    expect(e.vsizeExact).toBe(140.5);
    const priv = hexToBytes("00".repeat(31) + "2a");
    const me = p2wpkh(pubKey(priv), "tb").address;
    const real = buildPayment({ priv, coins: [{ txid: "ab".repeat(32), vout: 0, value: 100_000 }], outputs: [{ address: me, value: 30_000 }], changeAddress: me, feeRate: 2, hrp: "tb" });
    expect(Math.abs(real.weight - e.weight)).toBeLessThanOrEqual(2); // tanda tangan nyata 71–72 byte
    expect(real.weight).toBeLessThanOrEqual(e.weight);
  });
  it("angka dasar yang dikenal: P2PKH 1-in 1-out = 192 byte; P2TR 1-in 1-out = 111 vB", () => {
    const legacy = estimateSize({ p2pkh: 1 }, { p2pkh: 1 });
    expect(legacy.totalBytes).toBe(10 + 148 + 34);
    expect(legacy.vsize).toBe(192);
    expect(legacy.segwit).toBe(false);
    expect(estimateSize({ p2tr: 1 }, { p2tr: 1 }).vsize).toBe(111);
  });
  it("vbyte per input: 148 / 91 / 68 / 57,5", () => {
    const v = (t: "p2pkh" | "p2sh-p2wpkh" | "p2wpkh" | "p2tr") => estimateSize({ [t]: 1 }, { p2wpkh: 1 }).vsizeExact - estimateSize({ p2wpkh: 1 }, { p2wpkh: 1 }).vsizeExact + 68;
    expect(v("p2pkh")).toBeGreaterThan(147);
    const rel = (a: number, b: number) => Math.abs(a - b) < 1.6; // selisih kecil dari marker SegWit
    expect(rel(v("p2sh-p2wpkh"), 91)).toBe(true);
    expect(rel(v("p2wpkh"), 68)).toBe(true);
    expect(rel(v("p2tr"), 57.5)).toBe(true);
  });
  it("SegWit lebih murah daripada legacy untuk tarif sama", () => {
    const f = (t: "p2pkh" | "p2wpkh" | "p2tr") => feeFor(estimateSize({ [t]: 2 }, { p2wpkh: 2 }).vsize, 10);
    expect(f("p2wpkh")).toBeLessThan(f("p2pkh"));
    expect(f("p2tr")).toBeLessThan(f("p2wpkh"));
  });
  it("diskon witness: bobot < 4 × ukuran penuh, dan input legacy di tx SegWit membawa 1 byte witness kosong", () => {
    const e = estimateSize({ p2wpkh: 2 }, { p2wpkh: 2 });
    expect(e.weight).toBeLessThan(e.totalBytes * 4);
    const mixed = estimateSize({ p2pkh: 1, p2wpkh: 1 }, { p2wpkh: 1 });
    expect(mixed.rows.some((r) => r.part.includes("Witness kosong"))).toBe(true);
  });
  it("masukan tidak valid", () => {
    expect(() => estimateSize({}, { p2wpkh: 1 })).toThrow();
    expect(() => estimateSize({ p2wpkh: 1 }, {})).toThrow();
    expect(() => estimateSize({ p2wpkh: 300 }, { p2wpkh: 1 })).toThrow();
  });
});

// ---------- Coin selection ----------
const P = (o: Partial<SelectionParams> = {}): SelectionParams => ({ target: 50_000, feeRate: 10, longTermFeeRate: 5, outputsVsize: 31, ...o });
const mk = (vals: number[]): Utxo[] => vals.map((value, i) => ({ id: `c${i}`, value, age: vals.length - i }));

describe("coin selection", () => {
  it("nilai efektif = nilai − fee untuk membelanjakannya", () => {
    expect(effectiveValue({ id: "a", value: 1000 }, 10)).toBe(1000 - 680);
    expect(effectiveValue({ id: "a", value: 1000, vsize: 148 }, 10)).toBe(1000 - 1480);
  });
  it("BnB menemukan kombinasi PAS tanpa kembalian bila ada", () => {
    // feeRate 0 -> nilai efektif = nilai; 6.000 + 4.000 + 3.000 = 13.000
    const p = P({ feeRate: 0, longTermFeeRate: 0, target: 13_000, outputsVsize: 0, overheadVsize: 0 });
    const r = branchAndBound(mk([10_000, 6_000, 4_000, 3_000, 2_000]), p)!;
    expect(r).not.toBeNull();
    expect(r.inputTotal).toBe(13_000);
    expect(r.hasChange).toBe(false);
    expect(r.fee).toBe(0);
  });
  it("BnB dengan fee: hasil tidak punya kembalian dan fee mencakup selisih kecil", () => {
    const utxos = mk([60_000, 30_000, 20_000, 15_000, 12_000]);
    const p = P({ target: 45_000 });
    const r = branchAndBound(utxos, p);
    if (r) {
      expect(r.hasChange).toBe(false);
      expect(r.inputTotal - p.target).toBe(r.fee);
      expect(r.fee).toBeGreaterThanOrEqual(Math.ceil(p.feeRate * r.vsize) - 1);
    }
  });
  it("BnB mengembalikan null bila tidak ada kombinasi pas; strategi lain tetap menghasilkan kembalian", () => {
    const utxos = mk([100_000, 60_000]);
    const p = P({ target: 70_000 });
    expect(branchAndBound(utxos, p)).toBeNull();
    const l = largestFirst(utxos, p);
    expect(l.ok && l.hasChange).toBe(true);
  });
  it("semua strategi menghasilkan solusi valid: input ≥ target + fee, dan fee ≥ tarif × vsize", () => {
    const utxos = mk([5_000, 12_000, 33_000, 8_000, 60_000, 2_500, 21_000]);
    const p = P({ target: 40_000, feeRate: 12 });
    for (const r of compareStrategies(utxos, p, 7).results) {
      if (!r.ok) continue;
      expect(r.inputTotal).toBe(p.target + r.fee + r.change);
      expect(r.fee).toBeGreaterThanOrEqual(Math.ceil(p.feeRate * r.vsize)); // fee ≥ tarif × vsize bulat, seperti node
    }
  });
  it("urutan strategi: terbesar dulu memakai sedikit koin; terkecil dulu memakai banyak koin", () => {
    const utxos = mk([1_000, 2_000, 3_000, 4_000, 5_000, 80_000]);
    const p = P({ target: 30_000, feeRate: 2, longTermFeeRate: 2 });
    const l = largestFirst(utxos, p);
    const s = smallestFirst(utxos, p);
    expect(l.nInputs).toBeLessThanOrEqual(s.nInputs);
    expect(l.selected[0].value).toBe(80_000);
    expect(s.selected[0].value).toBe(1_000);
  });
  it("tertua dulu mengikuti umur", () => {
    const utxos: Utxo[] = [{ id: "baru", value: 100_000, age: 1 }, { id: "tua", value: 100_000, age: 500 }];
    expect(oldestFirst(utxos, P({ target: 30_000 })).selected[0].id).toBe("tua");
  });
  it("SRD deterministik untuk seed yang sama", () => {
    const utxos = mk([5_000, 12_000, 33_000, 8_000, 60_000, 2_500, 21_000]);
    const a = singleRandomDraw(utxos, P({ target: 20_000 }), 3);
    const b = singleRandomDraw(utxos, P({ target: 20_000 }), 3);
    expect(a.selected.map((u) => u.id)).toEqual(b.selected.map((u) => u.id));
  });
  it("dana tidak cukup dijelaskan; koin yang biayanya melebihi nilainya dilewati", () => {
    const r = largestFirst(mk([100, 200]), P({ target: 50_000 }));
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/tidak cukup/);
    expect(effectiveValue({ id: "debu", value: 500 }, 10)).toBeLessThan(0);
    expect(largestFirst([{ id: "debu", value: 500 }, { id: "ok", value: 100_000 }], P({ target: 10_000 })).selected.map((u) => u.id)).toEqual(["ok"]);
  });
  it("waste: fee sekarang lebih tinggi dari jangka panjang menghukum banyak input; kembalian menambah biaya kembalian", () => {
    const utxos = mk([20_000, 20_000, 20_000]);
    const hi = evaluate("x", utxos, P({ target: 50_000, feeRate: 30, longTermFeeRate: 5 }));
    const lo = evaluate("x", utxos, P({ target: 50_000, feeRate: 5, longTermFeeRate: 5 }));
    expect(hi.ok && lo.ok).toBe(true);
    expect(hi.waste).toBeGreaterThan(lo.waste);
    expect(costOfChange(P())).toBe(Math.ceil(10 * 31) + Math.ceil(5 * 68));
  });
  it("BnB umumnya tidak lebih boros daripada terbesar-dulu bila ia menemukan solusi", () => {
    const utxos = mk([10_000, 7_000, 5_000, 3_000, 2_000, 1_500]);
    const p = P({ feeRate: 2, longTermFeeRate: 2, target: 14_000 });
    const b = branchAndBound(utxos, p);
    const l = largestFirst(utxos, p);
    if (b && l.ok) expect(b.waste).toBeLessThanOrEqual(l.waste + 1);
  });
});

// ---------- RBF / CPFP ----------
const orig: TxFacts = { fee: 1_000, vsize: 200, signals: true, inputs: ["a:0", "b:1"] };

describe("RBF (BIP125)", () => {
  const opts = { incrementalRate: INCREMENTAL_RELAY_OLD, newUnconfirmedInputs: false, evictions: 1, fullRbf: false };
  it("sinyal dari sequence", () => {
    expect(signalsRbf([0xfffffffd])).toBe(true);
    expect(signalsRbf([0xffffffff, 0xfffffffe])).toBe(false);
    expect(signalsRbf([0xffffffff, 0xfffffffd])).toBe(true);
  });
  it("penggantian valid: fee lebih tinggi dan membayar bandwidth", () => {
    const repl: TxFacts = { fee: 1_000 + 205, vsize: 205, signals: true, inputs: ["a:0", "b:1"] };
    expect(minReplacementFee(orig, 205, 1)).toBe(1_205);
    const r = checkReplacement(orig, repl, opts);
    expect(r.ok).toBe(true);
    expect(r.rules.every((x) => x.ok)).toBe(true);
  });
  it("fee naik terlalu sedikit: gagal aturan bandwidth (aturan 4) walau fee lebih tinggi", () => {
    const repl: TxFacts = { fee: 1_050, vsize: 205, signals: true, inputs: ["a:0"] };
    const r = checkReplacement(orig, repl, opts);
    expect(r.ok).toBe(false);
    expect(r.rules.find((x) => x.id === "bandwidth")!.ok).toBe(false);
    expect(r.rules.find((x) => x.id === "fee-absolut")!.ok).toBe(true);
  });
  it("incremental relay 0,1 (Core 30) lebih longgar daripada 1", () => {
    const repl: TxFacts = { fee: 1_030, vsize: 205, signals: true, inputs: ["a:0"] };
    expect(checkReplacement(orig, repl, { ...opts, incrementalRate: INCREMENTAL_RELAY_NEW }).ok).toBe(true);
    expect(checkReplacement(orig, repl, opts).ok).toBe(false);
  });
  it("fee sama atau lebih rendah, tidak bentrok, input baru belum terkonfirmasi, dan terlalu banyak eviksi", () => {
    const same: TxFacts = { fee: 1_000, vsize: 200, signals: true, inputs: ["a:0"] };
    expect(checkReplacement(orig, same, opts).rules.find((x) => x.id === "fee-absolut")!.ok).toBe(false);
    expect(checkReplacement(orig, { ...same, fee: 5_000, inputs: ["z:9"] }, opts).rules.find((x) => x.id === "bentrok")!.ok).toBe(false);
    expect(checkReplacement(orig, { ...same, fee: 5_000 }, { ...opts, newUnconfirmedInputs: true }).ok).toBe(false);
    expect(checkReplacement(orig, { ...same, fee: 5_000 }, { ...opts, evictions: 101 }).ok).toBe(false);
  });
  it("sinyal: wajib di opt-in RBF, tidak wajib di full-RBF (Bitcoin Core 28+)", () => {
    const noSignal = { ...orig, signals: false };
    const repl: TxFacts = { fee: 2_000, vsize: 205, signals: true, inputs: ["a:0"] };
    expect(checkReplacement(noSignal, repl, opts).ok).toBe(false);
    expect(checkReplacement(noSignal, repl, { ...opts, fullRbf: true }).ok).toBe(true);
  });
});

describe("CPFP", () => {
  it("fee anak agar paket mencapai target", () => {
    // induk 200 vB fee 200 (1 sat/vB); anak 150 vB; target paket 10 sat/vB -> total 3.500 sat -> anak 3.300
    const need = cpfpChildFee({ parentFee: 200, parentVsize: 200, childVsize: 150, targetRate: 10 });
    expect(need).toBe(3_300);
    expect(packageRate(200, 200, need, 150)).toBeCloseTo(10, 6);
  });
  it("induk sudah cukup: fee anak 0", () => {
    expect(cpfpChildFee({ parentFee: 5_000, parentVsize: 200, childVsize: 100, targetRate: 5 })).toBe(0);
  });
});

describe("proyeksi mempool", () => {
  const blocks = [{ n_tx: 10, vsize: 1e6, fee_min: 8, fee_max: 80 }, { n_tx: 10, vsize: 1e6, fee_min: 3, fee_max: 8 }, { n_tx: 10, vsize: 1e5, fee_min: 1, fee_max: 3 }];
  it("blok pertama yang batas bawahnya ≤ fee rate", () => {
    expect(projectedBlock(20, blocks)).toBe(0);
    expect(projectedBlock(8, blocks)).toBe(0);
    expect(projectedBlock(5, blocks)).toBe(1);
    expect(projectedBlock(1, blocks)).toBe(2);
    expect(projectedBlock(0.5, blocks)).toBeNull();
    expect(projectedBlock(5, [])).toBeNull();
  });
  it("menit", () => {
    expect(blocksToMinutes(0)).toBe(10);
    expect(blocksToMinutes(2)).toBe(30);
  });
});
