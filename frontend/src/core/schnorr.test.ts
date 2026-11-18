import { secp256k1, schnorr } from "@noble/curves/secp256k1.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import bip340 from "./fixtures/bip340.json";
import bip341 from "./fixtures/bip341-scriptpubkey.json";
import { encodeSegwitAddress } from "./encoding";
import {
  type TapTree, controlBlock, schnorrPubkey, schnorrSign, schnorrVerify, tapLeafHash, tapTreeInfo, tapTweakPubkey, tapTweakSecret, verifyControlBlock,
} from "./schnorr";

describe("BIP340: vektor resmi (CSV resmi)", () => {
  for (const v of bip340) {
    it(`#${v.index} ${v.comment || (v.valid ? "valid" : "tidak valid")}`, () => {
      if (v.secretKey) {
        expect(bytesToHex(schnorrPubkey(hexToBytes(v.secretKey)))).toBe(v.publicKey);
        expect(bytesToHex(schnorrSign(hexToBytes(v.message), hexToBytes(v.secretKey), hexToBytes(v.auxRand)))).toBe(v.signature);
      }
      expect(schnorrVerify(hexToBytes(v.signature), hexToBytes(v.message), hexToBytes(v.publicKey))).toBe(v.valid);
    });
  }
});

describe("BIP340: silang dengan noble dan sifat dasar", () => {
  it("tanda tangan kita diverifikasi noble dan sebaliknya", () => {
    const sk = secp256k1.utils.randomSecretKey();
    const msg = new Uint8Array(32).fill(7);
    const sig = schnorrSign(msg, sk, new Uint8Array(32));
    expect(schnorr.verify(sig, msg, schnorrPubkey(sk))).toBe(true);
    expect(schnorrVerify(schnorr.sign(msg, sk), msg, schnorrPubkey(sk))).toBe(true);
  });
  it("tanda tangan 64 byte; satu bit diubah gagal", () => {
    const sk = secp256k1.utils.randomSecretKey();
    const msg = new Uint8Array(32).fill(1);
    const sig = schnorrSign(msg, sk, new Uint8Array(32));
    expect(sig.length).toBe(64);
    const bad = Uint8Array.from(sig);
    bad[40] ^= 1;
    expect(schnorrVerify(bad, msg, schnorrPubkey(sk))).toBe(false);
    expect(schnorrVerify(sig, new Uint8Array(32).fill(2), schnorrPubkey(sk))).toBe(false);
  });
  it("kunci privat di luar rentang ditolak", () => {
    expect(() => schnorrPubkey(new Uint8Array(32))).toThrow();
  });
});

describe("BIP341: vektor resmi scriptPubKey (kunci internal, pohon skrip, tweak, alamat, control block)", () => {
  type Raw = { id?: number; script?: string; leafVersion?: number };
  const conv = (n: unknown): TapTree => (Array.isArray(n) ? [conv(n[0]), conv(n[1])] : { script: hexToBytes((n as Raw).script!), leafVersion: (n as Raw).leafVersion! });
  const idsInOrder = (n: unknown): number[] => (Array.isArray(n) ? [...idsInOrder(n[0]), ...idsInOrder(n[1])] : [(n as Raw).id!]);
  bip341.scriptPubKey.forEach((v, i) => {
    it(`kasus ${i}${v.given.scriptTree ? " (dengan pohon skrip)" : " (hanya kunci)"}`, () => {
      const internal = hexToBytes(v.given.internalPubkey);
      let root: Uint8Array | undefined;
      let info: ReturnType<typeof tapTreeInfo> | undefined;
      if (v.given.scriptTree) {
        info = tapTreeInfo(conv(v.given.scriptTree));
        root = info.root;
        expect(bytesToHex(root)).toBe(v.intermediary.merkleRoot);
        expect(info.leaves.map((l) => bytesToHex(l.hash))).toEqual(v.intermediary.leafHashes);
      } else {
        expect(v.intermediary.merkleRoot).toBeNull();
      }
      const t = tapTweakPubkey(internal, root);
      expect(bytesToHex(t.tweak)).toBe(v.intermediary.tweak);
      expect(bytesToHex(t.outputKey)).toBe(v.intermediary.tweakedPubkey);
      expect("5120" + bytesToHex(t.outputKey)).toBe(v.expected.scriptPubKey);
      expect(encodeSegwitAddress("bc", 1, t.outputKey)).toBe(v.expected.bip350Address); // hrp mainnet hanya untuk membandingkan vektor resmi
      if (info && v.given.scriptTree) {
        const order = idsInOrder(v.given.scriptTree);
        const blocks = info.leaves.map((l) => bytesToHex(controlBlock(l.leaf, internal, t.parity, l.path)));
        const expected = (v.expected as { scriptPathControlBlocks: string[] }).scriptPathControlBlocks;
        expect(order).toEqual([...order].sort((a, b) => a - b));
        expect(blocks).toEqual(expected);
        for (const l of info.leaves) expect(verifyControlBlock(l.leaf.script, controlBlock(l.leaf, internal, t.parity, l.path), t.outputKey)).toBe(true);
      }
    });
  });
});

describe("Taproot: pembelanjaan dan control block", () => {
  const sk = secp256k1.utils.randomSecretKey();
  const internal = schnorrPubkey(sk);
  const leafA = { script: hexToBytes("20" + "aa".repeat(32) + "ac"), leafVersion: 0xc0 };
  const leafB = { script: hexToBytes("20" + "bb".repeat(32) + "ac"), leafVersion: 0xc0 };
  const tree: TapTree = [leafA, leafB];
  const info = tapTreeInfo(tree);

  it("urutan daun tidak memengaruhi akar (cabang diurutkan)", () => {
    expect(bytesToHex(tapTreeInfo([leafB, leafA]).root)).toBe(bytesToHex(info.root));
    expect(bytesToHex(info.root)).toBe(bytesToHex(tapTreeInfo(tree).root));
  });
  it("jalur kunci: tanda tangan dengan kunci privat terkoreksi valid terhadap kunci output (dengan dan tanpa pohon)", () => {
    for (const root of [undefined, info.root]) {
      const t = tapTweakPubkey(internal, root);
      const msg = new Uint8Array(32).fill(9);
      const sig = schnorrSign(msg, tapTweakSecret(sk, root), new Uint8Array(32));
      expect(schnorrVerify(sig, msg, t.outputKey)).toBe(true);
      expect(schnorrVerify(sig, msg, internal)).toBe(false); // kunci internal polos tidak cocok
    }
  });
  it("control block valid untuk daunnya dan GAGAL untuk skrip lain atau kunci output lain", () => {
    const t = tapTweakPubkey(internal, info.root);
    const cb = controlBlock(info.leaves[0].leaf, internal, t.parity, info.leaves[0].path);
    expect(verifyControlBlock(leafA.script, cb, t.outputKey)).toBe(true);
    expect(verifyControlBlock(leafB.script, cb, t.outputKey)).toBe(false);
    expect(verifyControlBlock(leafA.script, cb, tapTweakPubkey(internal).outputKey)).toBe(false);
    expect(verifyControlBlock(leafA.script, cb.slice(0, 40), t.outputKey)).toBe(false);
  });
  it("hash daun berbeda untuk skrip berbeda", () => {
    expect(bytesToHex(tapLeafHash(leafA))).not.toBe(bytesToHex(tapLeafHash(leafB)));
  });
});
