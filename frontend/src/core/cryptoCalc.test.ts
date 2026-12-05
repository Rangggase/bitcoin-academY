import { describe, expect, it } from "vitest";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { pubKey } from "./bip32";
import { calc, latest } from "./cryptoAsync";
import {
  cpfpRun, curveRun, descriptorRun, descriptorSamples, ecdsaRun, labWallet, multisigKeys, nonceRun, passphraseRow, rbfRun, schnorrRun, taprootRun,
} from "./cryptoCalc";
import { SECP256K1, pointToCompressed, toBytes32 } from "./ec";
import { schnorrPubkey } from "./schnorr";
import { HASH_TYPES, runSighashLab } from "./sighashlab";
import { addressToScript } from "./txbuild";

// Fungsi Worker kriptografi bersama (bagian 20 tahap 5). Di vitest (lingkungan node) tidak ada Worker, jadi `calc` memakai
// cadangan di thread yang sama: fungsi yang persis sama, hasil setara.
const sk = (b: number) => { const k = new Uint8Array(32); k[31] = b; return k; };

describe("cryptoCalc: M2 Mahir", () => {
  it("curveRun: double-and-add sama dengan pustaka noble, jejak langkah berisi bit dan x akumulator", () => {
    for (const k of [1n, 2n, 0xdeadbeefn, SECP256K1.n! - 1n]) {
      const r = curveRun(k);
      expect(r.mine).toBe(r.ref);
      expect(r.steps.length).toBe(k.toString(2).length);
      expect(r.steps[0].bit).toBe(1);
    }
    expect(curveRun(1n).mine).toBe(bytesToHex(pubKey(sk(1))));
  });

  it("ecdsaRun: valid apa adanya (dan diterima noble); setiap skenario ubah-ubah ditolak", () => {
    const d = 0x1234567890abcdefn;
    const ok = ecdsaRun({ d, msg: "halo", mode: "rfc", tamper: "none" });
    expect(ok.v.ok).toBe(true);
    expect(ok.noble).toBe(true);
    expect(BigInt(ok.s) <= SECP256K1.n! / 2n).toBe(true); // low-S
    for (const tamper of ["msg", "s", "key"] as const) expect(ecdsaRun({ d, msg: "halo", mode: "rfc", tamper }).v.ok).toBe(false);
    // RFC 6979 deterministik; k manual dipakai apa adanya
    expect(ecdsaRun({ d, msg: "halo", mode: "rfc", tamper: "none" }).der).toBe(ok.der);
    expect(ecdsaRun({ d, msg: "halo", mode: "manual", k: 12345n, tamper: "none" }).k).toBe(12345n);
    expect(() => ecdsaRun({ d, msg: "halo", mode: "manual", k: 0n, tamper: "none" })).toThrow();
  });

  it("nonceRun: nonce sama → r sama dan kunci pulih (tanpa mengembalikan d); RFC 6979 → r berbeda", () => {
    const d = 0xabcdef0123456789n;
    const reuse = nonceRun(d, "kirim 1", "kirim 2", "reuse");
    expect(reuse.a.r).toBe(reuse.b.r);
    expect(reuse.rec?.same).toBe(true);
    expect(JSON.stringify(reuse, (_k, v) => (typeof v === "bigint" ? v.toString(16) : v))).not.toContain(d.toString(16));
    const rfc = nonceRun(d, "kirim 1", "kirim 2", "rfc");
    expect(rfc.a.r).not.toBe(rfc.b.r);
    expect(rfc.rec?.same ?? false).toBe(false);
  });

  it("passphraseRow: mnemonic uji publik tanpa passphrase = vektor BIP84 testnet; huruf besar-kecil mengubah dompet", () => {
    expect(passphraseRow("").addr).toBe("tb1q6rz28mcfaxtmd6v789l9rrlrusdprr9pqcpvkl");
    const a = passphraseRow("rahasia");
    const b = passphraseRow("Rahasia");
    expect(a.addr).not.toBe(b.addr);
    expect(a.seedHex).toHaveLength(128);
  });

  it("contoh widget encoding: G terkompresi sama dengan kunci publik dari kunci privat 1", () => {
    expect(bytesToHex(pointToCompressed(SECP256K1.g!))).toBe(bytesToHex(pubKey(sk(1))));
  });
});

describe("cryptoCalc: M2 Expert", () => {
  it("schnorrRun: valid dan diterima noble; ubah pesan/tanda tangan/kunci ditolak; ukuran DER pembanding wajar", () => {
    const k = sk(7);
    const r = schnorrRun(k, "pesan", "none");
    expect(r.v.ok).toBe(true);
    expect(r.nb).toBe(true);
    expect(r.signature).toHaveLength(128);
    expect(r.pk).toBe(bytesToHex(schnorrPubkey(k)));
    expect(r.derLen).toBeGreaterThanOrEqual(68);
    expect(r.derLen).toBeLessThanOrEqual(72);
    for (const t of ["msg", "sig", "key"] as const) expect(schnorrRun(k, "pesan", t).v.ok).toBe(false);
  });

  it("taprootRun: jalur kunci dan jalur skrip valid; tanpa pohon akar kosong; rahasia terkoreksi cocok dengan Q", () => {
    const r = taprootRun(sk(1), sk(2), sk(3), true);
    expect(r.keyOk).toBe(true);
    expect(r.scriptOk).toBe(true);
    expect(r.root).toBe(r.treeRoot);
    expect(r.addr.startsWith("tb1p")).toBe(true);
    expect(r.cbA.length / 2).toBe(33 + 32); // satu saudara
    expect(bytesToHex(schnorrPubkey(hexToBytes(r.tweakedSecret)))).toBe(r.outputKey);
    const n = taprootRun(sk(1), sk(2), sk(3), false);
    expect(n.root).toBeNull();
    expect(n.scriptOk).toBe(false);
    expect(n.keyOk).toBe(true);
    expect(n.addr).toBe(r.noTree);
  });

  it("descriptorSamples + descriptorRun: contoh valid diturunkan, checksum rusak terdeteksi, kunci privat ditolak", () => {
    const samples = descriptorSamples();
    expect(samples.length).toBe(8);
    const wpkh = descriptorRun(samples[0][1]);
    expect(wpkh.cs.status).toBe("valid");
    expect(wpkh.ok?.rows.map((x) => x.address)[0]).toBe("tb1q6rz28mcfaxtmd6v789l9rrlrusdprr9pqcpvkl");
    expect(wpkh.ok?.rows).toHaveLength(3);
    expect(wpkh.ok?.origins).toHaveLength(1);
    const multi = descriptorRun(samples[4][1]);
    expect(multi.ok?.kind).toBeTruthy();
    expect(multi.ok?.rows[0].witnessScript).toBeTruthy();
    expect(descriptorRun(samples[5][1]).cs.status).not.toBe("valid");
    const priv = descriptorRun(samples[6][1]);
    expect(priv.ok).toBeNull();
    expect(priv.error).toBeTruthy();
  });

  it("multisigKeys: kunci publik sama dengan pubKey, tujuan tiruan P2WPKH acak", () => {
    const privs = [11n, 22n, 33n];
    const r = multisigKeys(privs);
    expect(r.pubs.map(bytesToHex)).toEqual(privs.map((d) => bytesToHex(pubKey(toBytes32(d)))));
    expect(r.dest).toHaveLength(22);
    expect(bytesToHex(r.dest).startsWith("0014")).toBe(true);
    expect(bytesToHex(multisigKeys(privs).dest)).not.toBe(bytesToHex(r.dest));
  });
});

describe("cryptoCalc: M3 Mahir (RBF/CPFP)", () => {
  const w = labWallet();
  const base = { amount: 30_000, origRate: 1, newRate: 5, signal: true, fullRbf: false, incr: 0.1, newInput: false };

  it("rbfRun: pengganti dengan fee lebih tinggi diterima; tanpa sinyal dan tanpa full-RBF ditolak; tanda tangan valid", () => {
    const ok = rbfRun(w, base);
    if ("error" in ok) throw new Error(ok.error);
    expect(ok.res.ok).toBe(true);
    expect(ok.okSigs).toBe(true);
    expect(ok.r.fee).toBeGreaterThan(ok.o.fee);
    expect(ok.o.signals).toBe(true);
    const bad = rbfRun(w, { ...base, signal: false });
    if ("error" in bad) throw new Error(bad.error);
    expect(bad.res.ok).toBe(false);
    const full = rbfRun(w, { ...base, signal: false, fullRbf: true });
    if ("error" in full) throw new Error(full.error);
    expect(full.res.ok).toBe(true);
  });

  it("rbfRun: jumlah melebihi koin → pesan galat, bukan lemparan", () => {
    const r = rbfRun(w, { ...base, amount: 1_000_000 });
    expect("error" in r && r.error.length > 0).toBe(true);
  });

  it("cpfpRun: paket mencapai target; anak membelanjakan kembalian induk", () => {
    const r = cpfpRun(w, { parentRate: 1, target: 10, childAmount: 20_000 });
    if ("error" in r) throw new Error(r.error);
    expect(r.pk).toBeGreaterThanOrEqual(9.99);
    expect(r.ok).toBe(true);
    expect(r.parent.feeRate).toBeLessThan(2);
  });
});

describe("cryptoAsync: calc dan latest", { timeout: 60_000 }, () => {
  // Skrip P2WPKH tiruan; lab sighash (48 verifikasi ECDSA) juga dipakai widget M3 Expert.
  const SCRIPT = addressToScript("tb1q6rz28mcfaxtmd6v789l9rrlrusdprr9pqcpvkl", "tb").script;

  it("lab sighash lewat calc: pola valid/batal sama dengan versi sinkron, tanda tangan dasar valid, kunci acak tiap panggilan", async () => {
    const [a, b] = await Promise.all([calc("sighashLab"), calc("sighashLab")]);
    const s = runSighashLab(hexToBytes("11".repeat(32)), SCRIPT, SCRIPT);
    expect(a.matrix).toEqual(s.matrix);
    for (const t of HASH_TYPES) {
      expect(a.baseValid[t.id]).toBe(true);
      expect(a.sigs[t.id].at(-1)).toBe(t.code);
    }
    expect(a.sigs.ALL).not.toEqual(b.sigs.ALL);
  });

  it("calc meneruskan galat sebagai Promise yang ditolak", async () => {
    await expect(calc("ecdsaRun", { d: 5n, msg: "x", mode: "manual", k: 0n, tamper: "none" })).rejects.toThrow();
  });

  it("latest: hanya hasil permintaan terbaru yang diteruskan; cancel membuang yang sedang berjalan", async () => {
    const guard = latest();
    const seen: string[] = [];
    const slow = new Promise<string>((r) => setTimeout(() => r("lama"), 20));
    void guard(slow).then((v) => seen.push(v));
    await guard(Promise.resolve("baru")).then((v) => seen.push(v));
    await slow;
    await new Promise((r) => setTimeout(r, 5));
    expect(seen).toEqual(["baru"]);
    const p = new Promise<string>((r) => setTimeout(() => r("batal"), 5));
    void guard(p).then((v) => seen.push(v));
    guard.cancel();
    await p;
    await new Promise((r) => setTimeout(r, 5));
    expect(seen).toEqual(["baru"]);
  });
});
