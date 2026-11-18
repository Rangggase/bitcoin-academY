import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { hash160, p2wpkh } from "./address";
import { pubKey } from "./bip32";
import { decompress, pubFromPriv } from "./ec";
import { annotateTx } from "./txannotate";
import {
  BuildError, LEGACY_MIN_RELAY_FEE_RATE, MIN_RELAY_FEE_RATE, addressToScript, buildPayment, dustLimit, estimateVsize, p2wpkhSignature, selectCoins, tamperSignature, verifyInputs,
} from "./txbuild";
import { parseTx, serializeTx, sighashSegwitV0, p2pkhScript, sizes } from "./tx";

const PRIV = hexToBytes("00".repeat(31) + "2a"); // kunci uji tetap (jaringan uji)
const PUB = pubKey(PRIV);
const MINE = p2wpkh(PUB, "tb").address;
const CHANGE = p2wpkh(pubKey(hexToBytes("00".repeat(31) + "2b")), "tb").address;
const DEST = p2wpkh(pubKey(hexToBytes("00".repeat(31) + "07")), "tb").address;
const COIN = { txid: "ab".repeat(32), vout: 1, value: 100_000 };

const base = { priv: PRIV, changeAddress: CHANGE, hrp: "tb" };
const build = (o: Partial<Parameters<typeof buildPayment>[0]> = {}) => buildPayment({ ...base, coins: [COIN], outputs: [{ address: DEST, value: 30_000 }], feeRate: 2, ...o });
const err = (f: () => unknown): string => {
  try { f(); } catch (e) { return e instanceof BuildError ? e.reason : `lain:${(e as Error).message}`; }
  return "tidak-error";
};

describe("tanda tangan: vektor resmi BIP143 (P2WPKH, input ke-2)", () => {
  it("nonce RFC 6979 menghasilkan tanda tangan yang sama persis dengan dokumen BIP", () => {
    const sighash = hexToBytes("c37af31116d1b27caf68aae9e3ac82f1477929014d5b917657d0eb49478cb670");
    const priv = hexToBytes("619c335025c7f4012e556c2a58b2506e30b8511b53ade95ea316fd8c3286feb9");
    expect(bytesToHex(pubKey(priv))).toBe("025476c2e83188368da1ff3e292e7acafcdb3566bb0ad253f62fc70f07aeee6357");
    expect(bytesToHex(p2wpkhSignature(sighash, priv))).toBe("304402203609e17b84f6a7d30c80bfa610b5b4542f32a8a0d5447a12fb1366d7f01cc44a0220573a954c4518331561406f90300e8f3358f51928d43c212a8caed02de67eebee01");
    expect(bytesToHex(hash160(pubKey(priv)))).toBe("1d0f172a0ecb48aee1be1f2687d2963ae33f71a1");
  });
});

describe("addressToScript", () => {
  it("vektor BIP173/350 dan legacy", () => {
    expect(bytesToHex(addressToScript("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", "tb").script)).toBe("0014751e76e8199196d454941c45d1b3a323f1433bd6");
    expect(addressToScript("tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7", "tb").kind).toBe("p2wsh");
    expect(bytesToHex(addressToScript("tb1pqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesf3hn0c", "tb").script)).toBe("5120000000c4a5cad46221b2a187905e5266362b99d5e91c6ce24d165dab93e86433");
    expect(addressToScript("mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r", "tb")).toMatchObject({ kind: "p2pkh" });
    expect(bytesToHex(addressToScript("2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2", "tb").script)).toBe("a914336caa13e08b96080a32b5d818d59b4ab3b3674287");
  });
  it("mainnet, jaringan salah, dan checksum salah ditolak", () => {
    expect(err(() => addressToScript("bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4", "tb"))).toBe("mainnet");
    expect(err(() => addressToScript("1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", "tb"))).toBe("mainnet");
    expect(err(() => addressToScript("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", "bcrt"))).toBe("jaringan");
    expect(err(() => addressToScript("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsy", "tb"))).toBe("alamat");
  });
});

describe("batas debu", () => {
  it("nilai standar", () => {
    expect(dustLimit("p2wpkh")).toBe(294);
    expect(dustLimit("p2pkh")).toBe(546);
    expect(dustLimit("p2sh")).toBe(540);
    expect(dustLimit("p2wsh")).toBe(330);
    expect(dustLimit("p2tr")).toBe(330);
  });
});

describe("buildPayment (satu koin, dua output + kembalian)", () => {
  const r = build();
  it("angka konsisten: input − output − fee = kembalian, dan input = pembayaran + kembalian + fee", () => {
    expect(r.inputTotal).toBe(100_000);
    expect(r.fee + r.change + r.outputTotal).toBe(r.inputTotal);
    expect(r.change).toBeGreaterThan(0);
    expect(r.tx.outputs.length).toBe(2);
    expect(Number(r.tx.outputs[1].value)).toBe(r.change);
    expect(bytesToHex(r.tx.outputs[1].script)).toBe(bytesToHex(addressToScript(CHANGE, "tb").script));
  });
  it("fee memenuhi tarif minimal berdasarkan vsize SEBENARNYA dan tidak boros", () => {
    expect(r.fee).toBeGreaterThanOrEqual(Math.ceil(2 * r.vsize));
    expect(r.fee).toBeLessThanOrEqual(Math.ceil(2 * r.vsize) + 2);
    expect(r.vsize).toBeGreaterThanOrEqual(139);
    expect(r.vsize).toBeLessThanOrEqual(142); // 1 input P2WPKH + 2 output P2WPKH ≈ 141 vB
    expect(r.feeRate).toBeGreaterThanOrEqual(2);
    expect(r.belowMinRelay).toBe(false);
  });
  it("hex dapat diurai kembali dan txid sama; SegWit dengan 2 item witness per input", () => {
    const re = parseTx(hexToBytes(r.hex)).tx;
    expect(bytesToHex(serializeTx(re))).toBe(r.hex);
    expect(re.inputs[0].scriptSig.length).toBe(0);
    expect(re.inputs[0].witness.length).toBe(2);
    expect(bytesToHex(re.inputs[0].witness[1])).toBe(bytesToHex(PUB));
    expect(re.inputs[0].sequence).toBe(0xfffffffd);
    expect(r.txid).not.toBe(r.wtxid);
    expect(sizes(re).vsize).toBe(r.vsize);
  });
  it("tanda tangan valid (verifikasi sendiri dan oleh noble) dan sighash sesuai", () => {
    expect(verifyInputs(r.tx, [COIN], PUB)).toEqual([true]);
    const sig = r.tx.inputs[0].witness[0];
    const h = sighashSegwitV0(r.tx, 0, p2pkhScript(hash160(PUB)), 100_000n, 1);
    expect(bytesToHex(h)).toBe(r.sighashes[0]);
    expect(secp256k1.verify(sig.slice(0, -1), h, PUB, { prehash: false, format: "der" })).toBe(true);
    expect(decompress(PUB).x).toBe(pubFromPriv(BigInt("0x2a"))!.x);
  });
  it("deterministik: tanda tangan dan txid sama untuk masukan yang sama", () => {
    expect(build().txid).toBe(r.txid);
  });
  it("tanda tangan yang diubah 1 byte tidak lolos verifikasi lokal", () => {
    expect(verifyInputs(tamperSignature(r.tx, 0), [COIN], PUB)).toEqual([false]);
  });
  it("mengubah nilai output setelah ditandatangani membatalkan tanda tangan", () => {
    const t = parseTx(hexToBytes(r.hex)).tx;
    t.outputs[0].value += 1n;
    expect(verifyInputs(t, [COIN], PUB)).toEqual([false]);
  });
});

describe("buildPayment: kembalian, debu, dan error yang dijelaskan", () => {
  it("kembalian debu dijadikan fee (tanpa output kembalian)", () => {
    const r = build({ outputs: [{ address: DEST, value: 99_700 }], feeRate: 1 });
    expect(r.change).toBe(0);
    expect(r.tx.outputs.length).toBe(1);
    expect(r.fee).toBe(300);
    expect(r.changeAbsorbed).toBeGreaterThan(0);
    expect(r.fee).toBeGreaterThanOrEqual(Math.ceil(r.vsize));
  });
  it("dana tidak cukup: output melebihi input, dan input tidak menutup fee", () => {
    expect(err(() => build({ outputs: [{ address: DEST, value: 100_001 }] }))).toBe("dana-kurang");
    expect(err(() => build({ outputs: [{ address: DEST, value: 99_950 }], feeRate: 2 }))).toBe("dana-kurang");
    expect(() => build({ outputs: [{ address: DEST, value: 100_001 }] })).toThrow(/Dana tidak cukup/);
  });
  it("output debu ditolak sesuai jenis alamat", () => {
    expect(err(() => build({ outputs: [{ address: DEST, value: 293 }] }))).toBe("debu");
    expect(err(() => build({ outputs: [{ address: "mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r", value: 545 }] }))).toBe("debu");
    expect(() => build({ outputs: [{ address: DEST, value: 294 }] })).not.toThrow();
  });
  it("masukan tidak valid", () => {
    expect(err(() => build({ outputs: [] }))).toBe("tanpa-output");
    expect(err(() => build({ coins: [] }))).toBe("tanpa-koin");
    expect(err(() => build({ feeRate: -1 }))).toBe("fee-rate");
    expect(err(() => build({ outputs: [{ address: DEST, value: 1.5 }] }))).toBe("jumlah");
    expect(err(() => build({ outputs: [{ address: "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4", value: 1000 }] }))).toBe("mainnet");
    expect(err(() => build({ changeAddress: "mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r" }))).toBe("kembalian");
  });
  it("fee rate di bawah minimum relay ditandai (eksperimen: node akan menolak)", () => {
    const r = build({ feeRate: 0 });
    expect(r.belowMinRelay).toBe(true);
    expect(r.feeRate).toBeLessThan(MIN_RELAY_FEE_RATE);
    expect(r.fee).toBe(0);
  });
  it("0,5 sat/vB: lolos batas baru (Core 30, 0,1) tetapi ditandai ditolak node lama (1)", () => {
    const r = build({ feeRate: 0.5 });
    expect(r.belowMinRelay).toBe(false);
    expect(r.belowLegacyMinRelay).toBe(true);
    expect(r.fee).toBeGreaterThanOrEqual(Math.ceil(0.5 * r.vsize));
    expect(build({ feeRate: 2 }).belowLegacyMinRelay).toBe(false);
    expect(LEGACY_MIN_RELAY_FEE_RATE).toBe(1);
  });
  it("beberapa output (dua penerima) dan beberapa input", () => {
    const coins = [{ ...COIN, value: 40_000 }, { txid: "cd".repeat(32), vout: 0, value: 40_000 }, { txid: "ef".repeat(32), vout: 2, value: 40_000 }];
    const outs = [{ address: DEST, value: 50_000 }, { address: "mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r", value: 20_000 }];
    const chosen = selectCoins(coins, outs.map((o) => addressToScript(o.address, "tb").script), 70_000, 2);
    expect(chosen.length).toBe(2); // 80.000 belum cukup untuk 70.000 + fee? cukup: butuh ±70.500
    const r = buildPayment({ ...base, coins: chosen, outputs: outs, feeRate: 2 });
    expect(r.tx.inputs.length).toBe(2);
    expect(r.tx.outputs.length).toBe(3);
    expect(verifyInputs(r.tx, chosen, PUB)).toEqual([true, true]);
    expect(r.fee + r.change + r.outputTotal).toBe(r.inputTotal);
  });
});

describe("pilih koin dan perkiraan", () => {
  it("terbesar dulu sampai cukup", () => {
    const coins = [{ ...COIN, value: 5_000 }, { ...COIN, txid: "11".repeat(32), value: 60_000 }, { ...COIN, txid: "22".repeat(32), value: 30_000 }];
    const out = [addressToScript(DEST, "tb").script];
    expect(selectCoins(coins, out, 50_000, 2).map((c) => c.value)).toEqual([60_000]);
    expect(selectCoins(coins, out, 80_000, 2).map((c) => c.value)).toEqual([60_000, 30_000]);
  });
  it("estimateVsize konsisten dengan hasil nyata (batas atas dalam 3 vB)", () => {
    const r = build();
    const est = estimateVsize(1, [addressToScript(DEST, "tb").script, addressToScript(CHANGE, "tb").script]);
    expect(Math.abs(est - r.vsize)).toBeLessThanOrEqual(3);
    expect(MINE.startsWith("tb1q")).toBe(true);
  });
});

describe("anotasi hex", () => {
  it("segmen bila digabung sama dengan hex asli, untuk transaksi buatan sendiri", () => {
    const r = build();
    const segs = annotateTx(hexToBytes(r.hex));
    expect(segs.map((s) => s.hex).join("")).toBe(r.hex);
    const groups = new Set(segs.map((s) => s.group));
    expect(["version", "marker", "count", "input", "output", "witness", "locktime"].every((g) => groups.has(g as never))).toBe(true);
  });
  it("catatan menjelaskan nilai, tanda tangan, kunci publik, dan RBF", () => {
    const segs = annotateTx(hexToBytes(build().hex));
    const notes = segs.map((s) => s.note).join(" | ");
    expect(notes).toContain("30000 sat");
    expect(notes).toContain("tanda tangan ECDSA");
    expect(notes).toContain("kunci publik terkompresi");
    expect(notes).toContain("RBF");
    expect(notes).toContain("P2WPKH");
    expect(segs.find((s) => s.label === "Input 0: txid asal")!.note).toContain("ab".repeat(32));
  });
  it("transaksi legacy tanpa witness juga dapat dianotasi", () => {
    const hex = "0100000002fff7f7881a8099afa6940d42d1e7f6362bec38171ea3edf433541db4e4ad969f0000000000eeffffffef51e1b804cc89d182d279655c3aa89e815b1b309fe287d9b2b55d57b90ec68a0100000000ffffffff02202cb206000000001976a9148280b37df378db99f66f85c95a783a76ac7a6d5988ac9093510d000000001976a9143bde42dbee7e4dbe6a21b2d50ce2f0167faa815988ac11000000";
    const segs = annotateTx(hexToBytes(hex));
    expect(segs.map((s) => s.hex).join("")).toBe(hex);
    expect(segs.some((s) => s.group === "marker")).toBe(false);
    expect(segs.find((s) => s.label === "Output 0: scriptPubKey")!.note).toContain("P2PKH");
  });
  it("data terpotong atau berlebih ditolak", () => {
    const hex = build().hex;
    expect(() => annotateTx(hexToBytes(hex.slice(0, 80)))).toThrow();
    expect(() => annotateTx(hexToBytes(hex + "00"))).toThrow();
  });
});
