import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, hexToBytes, randomBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { p2wpkh } from "./address";
import { pubKey } from "./bip32";
import { fromBytes, pointToCompressed, pubFromPriv } from "./ec";
import { buildMultisigPsbt, multisigInputWeight, p2wshScriptOf } from "./msbuild";
import { multisigScript, p2wshAddress } from "./multisig";
import { HASH_TYPES, MUTATIONS, runSighashLab } from "./sighashlab";
import { addressToScript } from "./txbuild";
import { parseTx, serializeTx, sizes } from "./tx";
import { combinePsbts, extractTx, finalizeInput, parsePsbt, partialSigs, serializePsbt, signInput, verifyPartialSig, sighashFor } from "./psbt";

const privs = [0xa11cen, 0xb0bn, 0xca401n];
const pubs = privs.map((d) => pointToCompressed(pubFromPriv(d)!));
const ws = multisigScript(2, pubs);
const COIN = { txid: "ab".repeat(32), vout: 0, value: 200_000 };
const DEST = p2wpkh(pubKey(hexToBytes("00".repeat(31) + "07")), "tb").address;
const DEST_REG = p2wpkh(pubKey(hexToBytes("00".repeat(31) + "07")), "bcrt").address;

describe("bobot input multisig", () => {
  it("2-dari-3: witness 256 byte (batas atas), bobot 420 = 105 vB", () => {
    const w = multisigInputWeight(2, 3);
    expect(w.nonWitness).toBe(41);
    expect(w.witness).toBe(1 + 1 + 2 * 74 + 1 + 105); // 256: memakai batas atas tanda tangan 73 byte
    expect(w.vsize).toBeLessThanOrEqual(105);
    expect(w.vsize).toBeGreaterThan(100);
  });
  it("makin besar m dan n, makin besar input", () => {
    expect(multisigInputWeight(2, 3).weight).toBeLessThan(multisigInputWeight(3, 5).weight);
    expect(multisigInputWeight(1, 3).weight).toBeLessThan(multisigInputWeight(2, 3).weight);
  });
});

describe("PSBT multisig dari koin: susun → tanda tangan terpisah → gabung → finalisasi → ekstrak", () => {
  const b = buildMultisigPsbt({ ws, coins: [COIN], outputs: [{ address: DEST, value: 50_000 }], feeRate: 5, hrp: "tb" });
  it("angka konsisten dan kembalian kembali ke skrip multisig yang sama", () => {
    expect(b.inputTotal).toBe(200_000);
    expect(b.fee + b.change + b.outputTotal).toBe(b.inputTotal);
    expect(b.tx.outputs.length).toBe(2);
    expect(bytesToHex(b.tx.outputs[1].script)).toBe(bytesToHex(p2wshScriptOf(ws)));
    expect(b.fee).toBeGreaterThanOrEqual(Math.ceil(5 * b.estimatedVsize) - 5);
  });
  it("alur lengkap menghasilkan transaksi valid, ukuran nyata ≤ perkiraan, fee rate efektif ≥ yang diminta", () => {
    const a = parsePsbt(serializePsbt(b.psbt));
    const c = parsePsbt(serializePsbt(b.psbt));
    signInput(a, 0, privs[0]);
    signInput(c, 0, privs[2]);
    const combined = combinePsbts([parsePsbt(serializePsbt(a)), parsePsbt(serializePsbt(c))]);
    const sigs = partialSigs(combined.inputs[0]);
    expect(sigs.length).toBe(2);
    for (const s of sigs) expect(verifyPartialSig(combined, 0, s)).toBe(true);
    const h = sighashFor(combined, 0);
    const before = sigs.map((s) => ({ pub: s.pubkey, sig: s.sig }));
    finalizeInput(combined, 0);
    const x = extractTx(combined);
    const real = sizes(x.tx);
    expect(real.weight).toBeLessThanOrEqual(b.estimatedWeight);
    expect(b.estimatedWeight - real.weight).toBeLessThanOrEqual(8); // selisih hanya dari panjang DER sebenarnya
    expect(b.fee / real.vsize).toBeGreaterThanOrEqual(5 - 1e-9);
    for (const s of before) expect(secp256k1.verify(s.sig.slice(0, -1), h, s.pub, { prehash: false, format: "der" })).toBe(true);
    expect(parseTx(hexToBytes(x.hex)).tx.inputs[0].witness.length).toBe(4);
    expect(x.hex).toBe(bytesToHex(serializeTx(x.tx)));
  });
  it("fee rate 0: tetap tersusun (node akan menolak, ditandai di UI); fee tinggi menghabiskan kembalian menjadi debu", () => {
    expect(buildMultisigPsbt({ ws, coins: [COIN], outputs: [{ address: DEST, value: 50_000 }], feeRate: 0, hrp: "tb" }).fee).toBe(0);
    const x = buildMultisigPsbt({ ws, coins: [COIN], outputs: [{ address: DEST, value: 199_700 }], feeRate: 1, hrp: "tb" });
    expect(x.change).toBe(0);
    expect(x.fee).toBe(300);
    expect(x.changeAbsorbed).toBeGreaterThan(0);
  });
  it("dukung beberapa koin dan regtest (bcrt)", () => {
    const x = buildMultisigPsbt({ ws, coins: [COIN, { txid: "cd".repeat(32), vout: 2, value: 50_000 }], outputs: [{ address: DEST_REG, value: 220_000 }], feeRate: 2, hrp: "bcrt" });
    expect(x.tx.inputs.length).toBe(2);
    expect(x.psbt.inputs.length).toBe(2);
    expect(p2wshAddress(ws, "bcrt").startsWith("bcrt1q")).toBe(true);
  });
  it("galat dijelaskan: dana kurang, debu, mainnet, ws bukan multisig", () => {
    const e = (f: () => unknown) => { try { f(); } catch (x) { return (x as Error).message; } return ""; };
    expect(e(() => buildMultisigPsbt({ ws, coins: [COIN], outputs: [{ address: DEST, value: 300_000 }], feeRate: 1, hrp: "tb" }))).toMatch(/Dana tidak cukup/);
    expect(e(() => buildMultisigPsbt({ ws, coins: [COIN], outputs: [{ address: DEST, value: 100 }], feeRate: 1, hrp: "tb" }))).toMatch(/debu/);
    expect(e(() => buildMultisigPsbt({ ws, coins: [COIN], outputs: [{ address: "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4", value: 5000 }], feeRate: 1, hrp: "tb" }))).toMatch(/mainnet/);
    expect(e(() => buildMultisigPsbt({ ws: new Uint8Array([0x51]), coins: [COIN], outputs: [{ address: DEST, value: 5000 }], feeRate: 1, hrp: "tb" }))).toMatch(/bukan multisig/);
    expect(e(() => buildMultisigPsbt({ ws, coins: [COIN], outputs: [{ address: DEST, value: 199_990 }], feeRate: 50, hrp: "tb" }))).toMatch(/fee/);
  });
  it("tanda tangan tidak valid bila output PSBT diubah setelah ditandatangani", () => {
    const a = parsePsbt(serializePsbt(b.psbt));
    const ps = signInput(a, 0, privs[0]);
    a.tx.outputs[0].value += 1n;
    expect(verifyPartialSig(a, 0, ps)).toBe(false);
  });
  it("hubungan alamat: skrip tujuan P2WSH sama dengan alamat multisig", () => {
    const addr = p2wshAddress(ws, "tb");
    expect(bytesToHex(addressToScript(addr, "tb").script)).toBe(bytesToHex(p2wshScriptOf(ws)));
  });
});

describe("lab sighash BIP143: apa yang dikunci tiap jenis", () => {
  const priv = randomBytes(32);
  const lab = runSighashLab(priv, addressToScript(DEST, "tb").script, addressToScript(DEST, "tb").script);
  const ids = MUTATIONS.map((m) => m.id);
  // true = tanda tangan MASIH valid setelah mutasi (mutasi tidak terkunci oleh jenis itu). Turunan dari definisi BIP143.
  const expected: Record<string, Record<string, boolean>> = {
    ALL:          { out0: false, out1: false, rmOut1: false, addIn: false, in1Out: false, in1Seq: false, locktime: false },
    NONE:         { out0: true,  out1: true,  rmOut1: true,  addIn: false, in1Out: false, in1Seq: true,  locktime: false },
    SINGLE:       { out0: false, out1: true,  rmOut1: true,  addIn: false, in1Out: false, in1Seq: true,  locktime: false },
    "ALL|ACP":    { out0: false, out1: false, rmOut1: false, addIn: true,  in1Out: true,  in1Seq: true,  locktime: false },
    "NONE|ACP":   { out0: true,  out1: true,  rmOut1: true,  addIn: true,  in1Out: true,  in1Seq: true,  locktime: false },
    "SINGLE|ACP": { out0: false, out1: true,  rmOut1: true,  addIn: true,  in1Out: true,  in1Seq: true,  locktime: false },
  };
  it("semua tanda tangan valid pada transaksi asli", () => {
    for (const h of HASH_TYPES) expect(lab.baseValid[h.id], h.id).toBe(true);
  });
  it("matriks mutasi sama dengan definisi BIP143", () => {
    for (const h of HASH_TYPES) for (const id of ids) expect(lab.matrix[h.id][id], `${h.id} × ${id}`).toBe(expected[h.id][id]);
  });
  it("tanda tangan membawa byte jenis sighash di akhir", () => {
    for (const h of HASH_TYPES) expect(lab.sigs[h.id].at(-1)).toBe(h.code);
  });
  it("semua jenis tetap mengunci locktime, dan hanya ALL mengunci segalanya", () => {
    for (const h of HASH_TYPES) expect(lab.matrix[h.id].locktime).toBe(false);
    const locked = (id: string) => ids.filter((m) => !lab.matrix[id][m]).length;
    expect(locked("ALL")).toBe(ids.length);
    expect(Math.max(...HASH_TYPES.filter((h) => h.id !== "ALL").map((h) => locked(h.id)))).toBeLessThan(ids.length);
  });
  it("kunci publik cocok dengan noble", () => {
    expect(fromBytes(priv) > 0n).toBe(true);
    expect(bytesToHex(pubKey(priv))).toBe(bytesToHex(secp256k1.getPublicKey(priv, true)));
  });
});

import { verifyBlock } from "../ui/nodeWidgets";
import { serializeHeader } from "./pow";

describe("verifikasi blok dari node (genesis regtest)", () => {
  const header = { version: 1, prevHash: "00".repeat(32), merkleRoot: "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b", time: 1296688602, bits: 0x207fffff, nonce: 2 };
  const b = { hash: "0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206", header_hex: bytesToHex(serializeHeader(header)), txids: [header.merkleRoot], merkleroot: header.merkleRoot };
  it("hash, PoW, dan akar Merkle cocok", () => {
    const v = verifyBlock(b);
    expect(v.hashOk && v.powOk && v.merkleOk && v.merkleHeaderOk).toBe(true);
  });
  it("deteksi kecurangan: hash palsu, txid diganti, nonce diubah", () => {
    expect(verifyBlock({ ...b, hash: "00".repeat(32) }).hashOk).toBe(false);
    expect(verifyBlock({ ...b, txids: ["11".repeat(32)] }).merkleOk).toBe(false);
    const bad = { ...b, header_hex: bytesToHex(serializeHeader({ ...header, nonce: 3 })) };
    expect(verifyBlock(bad).hashOk).toBe(false);
  });
});
