import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import bip174 from "./fixtures/bip174.json";
import bip67 from "./fixtures/bip67.json";
import { TESTNET, deriveFromMaster } from "./addresses";
import { masterFromSeed, derivePath } from "./bip32";
import { mnemonicToSeed } from "./bip39";
import { addChecksum, checkChecksum, deriveOutput, descriptorChecksum, parseDescriptor } from "./descriptor";
import { pubFromPriv, pointToCompressed } from "./ec";
import { neuter, serializePublic } from "./extkeys";
import { disasm, multisigScript, p2wshAddress, p2wshProgram, parseMultisig, sortPubkeys } from "./multisig";
import {
  IN, PsbtError, combinePsbts, createPsbt, extractTx, finalizeInput, fromBase64, parsePsbt, partialSigs, serializePsbt, sighashFor, signInput,
  toBase64, updateInput, verifyPartialSig,
} from "./psbt";
import { type Tx, p2wpkhScript, parseTx, sizes } from "./tx";
import { hash160 } from "./address";

const pubOf = (d: bigint) => pointToCompressed(pubFromPriv(d)!);

describe("multisig: vektor BIP67 dan BIP173", () => {
  bip67.forEach((v, i) => {
    it(`BIP67 vektor ${i + 1}: urutan dan skrip 2-of-n`, () => {
      const keys = v.list!.map((h) => hexToBytes(h));
      expect(sortPubkeys(keys).map(bytesToHex)).toEqual(v.sorted);
      expect(bytesToHex(multisigScript(2, keys))).toBe(v.script);
      expect(bytesToHex(multisigScript(2, [...keys].reverse()))).toBe(v.script); // urutan masukan tak berpengaruh
    });
  });
  it("alamat P2WSH testnet dari BIP173 (skrip P2PK untuk kunci G)", () => {
    const ws = hexToBytes("210279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798ac");
    expect(bytesToHex(p2wshProgram(ws))).toBe("1863143c14c5166804bd19203356da136c985678cd4d27a1b8c6329604903262");
    expect(p2wshAddress(ws, "tb")).toBe("tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7");
  });
  it("parseMultisig dan disasm", () => {
    const keys = [11n, 22n, 33n].map(pubOf);
    const ws = multisigScript(2, keys);
    const p = parseMultisig(ws)!;
    expect(p.m).toBe(2);
    expect(p.keys.length).toBe(3);
    expect(disasm(ws).startsWith("OP_2 <")).toBe(true);
    expect(disasm(ws).endsWith("OP_3 OP_CHECKMULTISIG")).toBe(true);
    expect(parseMultisig(hexToBytes("51"))).toBeNull();
  });
  it("parameter tidak valid ditolak", () => {
    const keys = [1n, 2n].map(pubOf);
    expect(() => multisigScript(3, keys)).toThrow();
    expect(() => multisigScript(0, keys)).toThrow();
    expect(() => multisigScript(1, [new Uint8Array(65)])).toThrow();
  });
});

describe("deskriptor: checksum BIP380", () => {
  it("vektor resmi", () => {
    expect(descriptorChecksum("raw(deadbeef)")).toBe("89f8spxm");
    expect(checkChecksum("raw(deadbeef)#89f8spxm").status).toBe("valid");
    expect(checkChecksum("raw(deadbeef)").status).toBe("tidak-ada");
    expect(checkChecksum("raw(deadbeef)#").status).toBe("format-salah");
    expect(checkChecksum("raw(deadbeef)#89f8spxmx").status).toBe("format-salah");
    expect(checkChecksum("raw(deadbeef)#89f8spx").status).toBe("format-salah");
    expect(checkChecksum("raw(deedbeef)#89f8spxm").status).toBe("salah");
    expect(checkChecksum("raw(deedbeef)##9f8spxm").status).toBe("format-salah");
    expect(checkChecksum("raw(Ü)#00000000").status).toBe("karakter-tidak-valid");
  });
  it("addChecksum round trip", () => {
    expect(addChecksum("raw(deadbeef)")).toBe("raw(deadbeef)#89f8spxm");
  });
});

describe("deskriptor: derivasi sama dengan jalur BIP (jaringan uji)", () => {
  const seed = mnemonicToSeed("abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about").seed;
  const master = masterFromSeed(seed);
  const acct = (purpose: number) => serializePublic(neuter(derivePath(master, `m/${purpose}'/1'/0'`)), "tpub");
  it("wpkh(tpub/0/*) = BIP84 (silang Python: tb1q6rz28…)", () => {
    const d = parseDescriptor(addChecksum(`wpkh(${acct(84)}/0/*)`));
    expect(d.ranged).toBe(true);
    expect(d.checksum.status).toBe("valid");
    expect(deriveOutput(d, 0).address).toBe("tb1q6rz28mcfaxtmd6v789l9rrlrusdprr9pqcpvkl");
    for (const [purpose, text] of [[44, "pkh"], [49, "sh(wpkh"], [84, "wpkh"], [86, "tr"]] as const) {
      const open = text === "sh(wpkh" ? "sh(wpkh(" : `${text}(`;
      const close = text === "sh(wpkh" ? "))" : ")";
      const desc = parseDescriptor(`${open}${acct(purpose)}/0/*${close}`);
      const ref = deriveFromMaster(master, purpose, 0, 0, 0, 3, TESTNET).list.map((x) => x.addr.address);
      expect([0, 1, 2].map((i) => deriveOutput(desc, i).address)).toEqual(ref);
    }
  });
  it("sh(wpkh) resmi BIP49: 2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2", () => {
    const d = parseDescriptor(`sh(wpkh(${acct(49)}/0/*))`);
    expect(deriveOutput(d, 0).address).toBe("2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2");
  });
  it("wsh(sortedmulti) sama dengan P2WSH dari skrip yang sama, dan tak bergantung urutan kunci", () => {
    const keys = [11n, 22n, 33n].map((d) => bytesToHex(pubOf(d)));
    const a = deriveOutput(parseDescriptor(`wsh(sortedmulti(2,${keys.join(",")}))`), 0);
    const b = deriveOutput(parseDescriptor(`wsh(sortedmulti(2,${[...keys].reverse().join(",")}))`), 0);
    expect(a.address).toBe(b.address);
    expect(a.address).toBe(p2wshAddress(multisigScript(2, keys.map((h) => hexToBytes(h))), "tb"));
    // multi (tanpa pengurutan) bergantung urutan: dua urutan berbeda -> dua alamat berbeda
    const m1 = deriveOutput(parseDescriptor(`wsh(multi(2,${keys.join(",")}))`), 0).address;
    const m2 = deriveOutput(parseDescriptor(`wsh(multi(2,${[...keys].reverse().join(",")}))`), 0).address;
    expect(m1).not.toBe(m2);
  });
  it("tr(KEY) hanya jalur kunci = alamat BIP86 (tb1p)", () => {
    const d = parseDescriptor(`tr(${acct(86)}/0/*)`);
    expect(deriveOutput(d, 0).address.startsWith("tb1p")).toBe(true);
    expect(deriveOutput(d, 0).address).toBe(deriveFromMaster(master, 86, 0, 0, 0, 1, TESTNET).list[0].addr.address);
  });
  it("origin kunci dan jalur tetap dikenali", () => {
    const d = parseDescriptor(`wpkh([d34db33f/84h/1h/0h]${acct(84)}/0/*)`);
    expect(d.keys[0].origin).toEqual({ fingerprint: "d34db33f", path: "/84h/1h/0h" });
  });
  it("ditolak: kunci privat, mainnet, hardened dari xpub, checksum salah, bentuk tak didukung", () => {
    const tprv = "tprv8fSjiqEQ8YG7Ro7gw2ScwcvweYuuWi1ZzGUtrPz918HvDtBzL5s2voFTrN4y3yUwj5cYD54pLhxk6NKCzHUjcka3zbKjbTEcsuAnkzbjhkL";
    expect(() => parseDescriptor(`wpkh(${tprv}/0/*)`)).toThrow(/PRIVAT/);
    expect(() => parseDescriptor("wpkh(xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8/0/*)")).toThrow(/jaringan utama/);
    expect(() => parseDescriptor(`wpkh(${acct(84)}/0'/*)`)).toThrow(/hardened/i);
    expect(() => parseDescriptor(`wpkh(${acct(84)}/0/*)#qqqqqqqq`)).toThrow(/checksum/i);
    expect(() => parseDescriptor("wsh(wpkh(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd))")).toThrow();
    expect(() => parseDescriptor("sh(sh(wpkh(03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)))")).toThrow();
  });
});

// ---------- PSBT ----------
describe("PSBT BIP174: vektor resmi", () => {
  for (const v of bip174.valid) {
    it(`valid: ${v.case.slice(0, 70)}`, () => {
      const p = parsePsbt(hexToBytes(v.hex));
      expect(bytesToHex(serializePsbt(p))).toBe(v.hex); // round trip persis
      expect(fromBase64(toBase64(hexToBytes(v.hex)))).toEqual(hexToBytes(v.hex));
    });
  }
  for (const v of bip174.invalid) {
    it(`tidak valid: ${v.case.slice(0, 70)}`, () => {
      expect(() => parsePsbt(hexToBytes(v.hex))).toThrow(PsbtError);
    });
  }
});

describe("PSBT: alur multisig P2WSH 2-dari-3 (Creator → Updater → Signer → Combiner → Finalizer → Extractor)", () => {
  const privs = [0xa11cen, 0xb0bn, 0xca401n];
  const pubs = privs.map(pubOf);
  const ws = multisigScript(2, pubs);
  const fundingScript = hexToBytes("0020" + bytesToHex(sha256(ws)));
  const dest = p2wpkhScript(hash160(pubOf(77n)));
  const tx: Tx = {
    version: 2, locktime: 0,
    inputs: [{ txid: "22".repeat(32), vout: 0, scriptSig: new Uint8Array(0), sequence: 0xfffffffd, witness: [] }],
    outputs: [{ value: 90000n, script: dest }],
  };
  const make = () => {
    const p = createPsbt(tx);
    updateInput(p, 0, { witnessUtxo: { value: 100000n, script: fundingScript }, witnessScript: ws });
    return p;
  };

  it("Creator: PSBT tanpa tanda tangan dapat diserialisasi dan diurai ulang", () => {
    const p = make();
    const q = parsePsbt(serializePsbt(p));
    expect(bytesToHex(serializePsbt(q))).toBe(bytesToHex(serializePsbt(p)));
    expect(q.tx.inputs[0].scriptSig.length).toBe(0);
  });
  it("dua penanda tangan terpisah → Combiner → Finalizer → Extractor menghasilkan transaksi valid", () => {
    const a = make();
    const b = make();
    signInput(a, 0, privs[0]);
    signInput(b, 0, privs[2]);
    const combined = combinePsbts([parsePsbt(serializePsbt(a)), parsePsbt(serializePsbt(b))]);
    expect(partialSigs(combined.inputs[0]).length).toBe(2);
    for (const ps of partialSigs(combined.inputs[0])) expect(verifyPartialSig(combined, 0, ps)).toBe(true);
    const sigsBefore = partialSigs(combined.inputs[0]);
    const h = sighashFor(combined, 0); // sebelum finalisasi: setelah itu witnessScript dibuang dari peta
    finalizeInput(combined, 0);
    const { tx: signed, hex, txid } = extractTx(combined);
    expect(signed.inputs[0].witness.length).toBe(4); // kosong, sig, sig, witnessScript
    expect(signed.inputs[0].witness[0].length).toBe(0);
    expect(bytesToHex(signed.inputs[0].witness[3])).toBe(bytesToHex(ws));
    expect(txid.length).toBe(64);
    // transaksi hasil dapat diurai kembali dan ukuran vbyte lebih kecil dari ukuran penuh (diskon witness)
    const re = parseTx(hexToBytes(hex)).tx;
    expect(sizes(re).vsize).toBeLessThan(sizes(re).total);
    // verifikasi independen dengan noble atas sighash
    for (const k of [pubs[0], pubs[2]]) {
      const sig = sigsBefore.find((s) => bytesToHex(s.pubkey) === bytesToHex(k))!;
      expect(secp256k1.verify(sig.sig.slice(0, -1), h, k, { prehash: false, format: "der" })).toBe(true);
    }
  });
  it("urutan tanda tangan di witness mengikuti urutan kunci di skrip, apa pun urutan penandatanganan", () => {
    const p = make();
    signInput(p, 0, privs[2]);
    signInput(p, 0, privs[0]);
    const h = sighashFor(p, 0);
    finalizeInput(p, 0);
    const w = extractTx(p).tx.inputs[0].witness;
    const orderOfScript = parseMultisig(ws)!.keys.map(bytesToHex);
    const signerKeys = [pubs[0], pubs[2]].map(bytesToHex);
    const sigsInWitness = [w[1], w[2]];
    const matched = sigsInWitness.map((s) => signerKeys.find((k) => secp256k1.verify(s.slice(0, -1), h, hexToBytes(k), { prehash: false, format: "der" }))!);
    expect(matched).toEqual(orderOfScript.filter((k) => signerKeys.includes(k)));
  });
  it("Finalizer menolak bila tanda tangan kurang (1 dari 2)", () => {
    const p = make();
    signInput(p, 0, privs[1]);
    expect(() => finalizeInput(p, 0)).toThrow(/Belum cukup tanda tangan: ada 1, butuh 2 dari 3/);
  });
  it("Signer menolak kunci yang bukan bagian dari skrip", () => {
    expect(() => signInput(make(), 0, 999n)).toThrow(/tidak termasuk/);
  });
  it("Signer menolak bila UTXO belum diisi Updater", () => {
    expect(() => signInput(createPsbt(tx), 0, privs[0])).toThrow(/UTXO witness belum diisi/);
  });
  it("Combiner menolak PSBT untuk transaksi berbeda", () => {
    const other = createPsbt({ ...tx, outputs: [{ value: 89999n, script: dest }] });
    expect(() => combinePsbts([make(), other])).toThrow(/Transaksi dasar berbeda/);
  });
  it("Extractor menolak input yang belum difinalisasi", () => {
    expect(() => extractTx(make())).toThrow(/belum difinalisasi/);
  });
  it("mengubah output setelah menandatangani membuat tanda tangan lama tidak valid (sighash terikat isi)", () => {
    const p = make();
    const ps = signInput(p, 0, privs[0]);
    expect(verifyPartialSig(p, 0, ps)).toBe(true);
    p.tx.outputs[0].value = 89999n;
    expect(verifyPartialSig(p, 0, ps)).toBe(false);
  });
  it("tanda tangan sebagian memiliki byte sighash ALL", () => {
    const p = make();
    const ps = signInput(p, 0, privs[0]);
    expect(ps.sig[ps.sig.length - 1]).toBe(1);
    expect(p.inputs[0].some((e) => e.key[0] === IN.PARTIAL_SIG)).toBe(true);
  });
  it("alur P2WPKH satu penanda tangan juga berjalan", () => {
    const d = 0xfeedn;
    const script = p2wpkhScript(hash160(pubOf(d)));
    const p = createPsbt(tx);
    updateInput(p, 0, { witnessUtxo: { value: 100000n, script } });
    signInput(p, 0, d);
    finalizeInput(p, 0);
    const w = extractTx(p).tx.inputs[0].witness;
    expect(w.length).toBe(2);
    expect(bytesToHex(w[1])).toBe(bytesToHex(pubOf(d)));
  });
});

describe("kunci privat di PSBT tidak pernah diserialisasi", () => {
  it("PSBT hasil tanda tangan tidak memuat byte kunci privat", () => {
    const d = 0xabcdef0123456789n;
    const pub = pubOf(d);
    const script = p2wpkhScript(hash160(pub));
    const p = createPsbt({ version: 2, locktime: 0, inputs: [{ txid: "33".repeat(32), vout: 1, scriptSig: new Uint8Array(0), sequence: 1, witness: [] }], outputs: [{ value: 1000n, script }] });
    updateInput(p, 0, { witnessUtxo: { value: 5000n, script } });
    signInput(p, 0, d);
    const hex = bytesToHex(serializePsbt(p));
    expect(hex.includes(d.toString(16).padStart(64, "0"))).toBe(false);
  });
});

