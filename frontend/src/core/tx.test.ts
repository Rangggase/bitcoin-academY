import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { SIGHASH_ALL, SIGHASH_SINGLE, parseTx, serializeTx, sighashSegwitV0, sizes, txid, wtxid } from "./tx";

// Vektor resmi BIP143
const P2WPKH_UNSIGNED =
  "0100000002fff7f7881a8099afa6940d42d1e7f6362bec38171ea3edf433541db4e4ad969f0000000000eeffffffef51e1b804cc89d182d279655c3aa89e815b1b309fe287d9b2b55d57b90ec68a0100000000ffffffff02202cb206000000001976a9148280b37df378db99f66f85c95a783a76ac7a6d5988ac9093510d000000001976a9143bde42dbee7e4dbe6a21b2d50ce2f0167faa815988ac11000000";
const P2WSH_UNSIGNED =
  "0100000002fe3dc9208094f3ffd12645477b3dc56f60ec4fa8e6f5d67c565d1c6b9216b36e0000000000ffffffff0815cf020f013ed6cf91d29f4202e8a58726b1ac6c79da47c23d1bee0a6925f80000000000ffffffff0100f2052a010000001976a914a30741f8145e5acadf23f751864167f32e0963f788ac00000000";

describe("serialisasi transaksi", () => {
  it("round trip transaksi tanpa witness", () => {
    const { tx, end } = parseTx(hexToBytes(P2WPKH_UNSIGNED));
    expect(end).toBe(P2WPKH_UNSIGNED.length / 2);
    expect(bytesToHex(serializeTx(tx))).toBe(P2WPKH_UNSIGNED);
    expect(tx.inputs.length).toBe(2);
    expect(tx.outputs[0].value).toBe(112340000n);
  });
  it("transaksi bertanda tangan (BIP143 P2WSH) tersambung penuh dan txid/wtxid berbeda", () => {
    const signed =
      "01000000000102fe3dc9208094f3ffd12645477b3dc56f60ec4fa8e6f5d67c565d1c6b9216b36e000000004847304402200af4e47c9b9629dbecc21f73af989bdaa911f7e6f6c2e9394588a3aa68f81e9902204f3fcf6ade7e5abb1295b6774c8e0abd94ae62217367096bc02ee5e435b67da201ffffffff0815cf020f013ed6cf91d29f4202e8a58726b1ac6c79da47c23d1bee0a6925f80000000000ffffffff0100f2052a010000001976a914a30741f8145e5acadf23f751864167f32e0963f788ac000347304402200de66acf4527789bfda55fc5459e214fa6083f936b430a762c629656216805ac0220396f550692cd347171cbc1ef1f51e15282e837bb2b30860dc77c8f78bc8501e503473044022027dc95ad6b740fe5129e7e62a75dd00f291a2aeb1200b84b09d9e3789406b6c002201a9ecd315dd6a0e632ab20bbb98948bc0c6fb204f2c286963bb48517a7058e27034721026dccc749adc2a9d0d89497ac511f760f45c47dc5ed9cf352a58ac706453880aeadab210255a9626aebf5e29c0e6538428ba0d1dcf6ca98ffdf086aa8ced5e0d0215ea465ac00000000";
    const { tx } = parseTx(hexToBytes(signed));
    expect(bytesToHex(serializeTx(tx))).toBe(signed);
    expect(tx.inputs[1].witness.length).toBe(3);
    expect(txid(tx)).not.toBe(wtxid(tx));
    expect(sizes(tx).vsize).toBeLessThan(sizes(tx).total);
  });
  it("format witness ditolak bila tidak diizinkan; transaksi 0 input dan 0 output diterima", () => {
    const withWit = "0100000000010100000000000000000000000000000000000000000000000000000000000000000000000000ffffffff0100000000000000000000000000";
    expect(() => parseTx(hexToBytes(withWit), false)).toThrow();
    expect(parseTx(hexToBytes("0200000000000000000000"), false).tx.inputs.length).toBe(0);
  });
  it("data terpotong ditolak", () => {
    expect(() => parseTx(hexToBytes(P2WPKH_UNSIGNED.slice(0, 100)))).toThrow();
  });
});

describe("sighash BIP143 (vektor resmi)", () => {
  it("P2WPKH native: input ke-2", () => {
    const { tx } = parseTx(hexToBytes(P2WPKH_UNSIGNED));
    const scriptCode = hexToBytes("76a9141d0f172a0ecb48aee1be1f2687d2963ae33f71a188ac");
    expect(bytesToHex(sighashSegwitV0(tx, 1, scriptCode, 600000000n, SIGHASH_ALL))).toBe("c37af31116d1b27caf68aae9e3ac82f1477929014d5b917657d0eb49478cb670");
  });
  it("P2WSH native dengan SIGHASH_SINGLE di luar rentang (hashOutputs = nol) dan OP_CODESEPARATOR", () => {
    const { tx } = parseTx(hexToBytes(P2WSH_UNSIGNED));
    const sc1 = hexToBytes("21026dccc749adc2a9d0d89497ac511f760f45c47dc5ed9cf352a58ac706453880aeadab210255a9626aebf5e29c0e6538428ba0d1dcf6ca98ffdf086aa8ced5e0d0215ea465ac");
    const sc2 = hexToBytes("210255a9626aebf5e29c0e6538428ba0d1dcf6ca98ffdf086aa8ced5e0d0215ea465ac");
    expect(bytesToHex(sighashSegwitV0(tx, 1, sc1, 4900000000n, SIGHASH_SINGLE))).toBe("82dde6e4f1e94d02c2b7ad03d2115d691f48d064e9d52f58194a6637e4194391");
    expect(bytesToHex(sighashSegwitV0(tx, 1, sc2, 4900000000n, SIGHASH_SINGLE))).toBe("fef7bd749cce710c5c052bd796df1af0d935e59cea63736268bcbe2d2134fc47");
  });
  it("mengubah satu output mengubah sighash SIGHASH_ALL", () => {
    const { tx } = parseTx(hexToBytes(P2WPKH_UNSIGNED));
    const sc = hexToBytes("76a9141d0f172a0ecb48aee1be1f2687d2963ae33f71a188ac");
    const a = sighashSegwitV0(tx, 1, sc, 600000000n, SIGHASH_ALL);
    tx.outputs[0].value += 1n;
    expect(bytesToHex(sighashSegwitV0(tx, 1, sc, 600000000n, SIGHASH_ALL))).not.toBe(bytesToHex(a));
  });
});
