import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import {
  type Curve, SECP256K1, addPoints, curvePoints, derDecode, derEncode, fromBytes, messageHash, modInv, mulAddPublic, mulG, mulPoint, negate, onCurve, pointOrder,
  pointToCompressed, pubFromPriv, recoverKeyFromNonceReuse, rfc6979, scalarMul, signWithNonce, toBytes32, verifySignature,
} from "./ec";

const N = SECP256K1.n!;
const TOY: Curve = { name: "toy", p: 17n, b: 7n, g: { x: 1n, y: 5n } };

describe("aritmetika modular", () => {
  it("invers modular", () => {
    expect((3n * modInv(3n, 17n)) % 17n).toBe(1n);
    expect((12345n * modInv(12345n, N)) % N).toBe(1n);
    expect(() => modInv(0n, 17n)).toThrow();
  });
});

describe("kurva mainan y² = x³ + 7 (mod 17)", () => {
  const pts = curvePoints(TOY);
  it("titik ada di kurva, G valid, dan jumlahnya 17 (+O = 18)", () => {
    expect(pts.length).toBe(17);
    expect(onCurve(TOY, TOY.g)).toBe(true);
    expect(onCurve(TOY, { x: 1n, y: 6n })).toBe(false);
  });
  it("penjumlahan menutup (hasil tetap di kurva) untuk semua pasangan titik", () => {
    for (const a of pts) for (const b of pts) expect(onCurve(TOY, addPoints(TOY, a, b).result)).toBe(true);
  });
  it("sifat grup: identitas, invers, komutatif, asosiatif (sampel)", () => {
    const [p, q, r] = [pts[0], pts[3], pts[7]];
    expect(addPoints(TOY, p, null).result).toEqual(p);
    expect(addPoints(TOY, p, negate(TOY, p)).result).toBeNull();
    expect(addPoints(TOY, p, q).result).toEqual(addPoints(TOY, q, p).result);
    const l = addPoints(TOY, addPoints(TOY, p, q).result, r).result;
    const rr = addPoints(TOY, p, addPoints(TOY, q, r).result).result;
    expect(l).toEqual(rr);
  });
  it("orde G: m·G = O dan m membagi 18", () => {
    const m = pointOrder(TOY, TOY.g);
    expect(18 % m).toBe(0);
    expect(scalarMul(TOY, BigInt(m), TOY.g).point).toBeNull();
  });
  it("double-and-add sama dengan penjumlahan berulang", () => {
    let acc = null as ReturnType<typeof addPoints>["result"];
    for (let k = 1; k <= 20; k++) {
      acc = addPoints(TOY, acc, TOY.g).result;
      expect(scalarMul(TOY, BigInt(k), TOY.g).point).toEqual(acc);
    }
  });
});

describe("secp256k1 (dibandingkan dengan @noble/curves)", () => {
  it("G ada di kurva dan n·G = O", () => {
    expect(onCurve(SECP256K1, SECP256K1.g)).toBe(true);
    expect(mulG(SECP256K1, N)).toBeNull();
  });
  it("2G (titik gandakan) diketahui: x = c6047f94…", () => {
    expect(mulG(SECP256K1, 2n)!.x.toString(16)).toBe("c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5");
  });
  it("kunci publik cocok dengan noble untuk 6 kunci acak", () => {
    for (let i = 0; i < 6; i++) {
      const d = fromBytes(secp256k1.utils.randomSecretKey()) % N || 1n;
      expect(bytesToHex(pointToCompressed(pubFromPriv(d)!))).toBe(bytesToHex(secp256k1.getPublicKey(toBytes32(d), true)));
    }
  });
  it("double-and-add afin kita (scalarMul) cocok dengan noble untuk 6 kunci acak", () => {
    for (let i = 0; i < 6; i++) {
      const d = fromBytes(secp256k1.utils.randomSecretKey()) % N || 1n;
      expect(bytesToHex(pointToCompressed(scalarMul(SECP256K1, d, SECP256K1.g).point!))).toBe(bytesToHex(secp256k1.getPublicKey(toBytes32(d), true)));
    }
  });
  it("mulAddPublic (jalur verifikasi) = mulG(a) + mulPoint(b, Q), termasuk skalar 0, n−1, ≥ n, dan hasil tak hingga", () => {
    const n = SECP256K1.n!;
    const Q = mulG(SECP256K1, 0xc0ffeen)!;
    const old = (a: bigint, b: bigint, q: { x: bigint; y: bigint }) => addPoints(SECP256K1, mulG(SECP256K1, a), mulPoint(SECP256K1, b, q)).result;
    const rnd = () => fromBytes(secp256k1.utils.randomSecretKey());
    const pairs: [bigint, bigint][] = [[0n, 0n], [0n, 7n], [7n, 0n], [1n, 1n], [n - 1n, 2n], [n, 3n], [n + 5n, n - 1n], [rnd(), rnd()], [rnd(), rnd()], [rnd(), rnd()]];
    for (const [a, b] of pairs) for (const q of [Q, SECP256K1.g!]) expect(mulAddPublic(a, b, q)).toEqual(old(a, b, q));
    expect(mulAddPublic(1n, n - 1n, SECP256K1.g!)).toBeNull(); // G − G = O
  });

  it("mulPoint (jalur cepat) = scalarMul untuk G, titik lain, dan skalar tepi (0, 1, n−1, n, n+1, > n)", () => {
    const P = scalarMul(SECP256K1, 0xabcdef0123456789n, SECP256K1.g).point;
    const ks = [0n, 1n, 2n, N - 1n, N, N + 1n, N + 12345n, 0xdeadbeefcafebabe1234n, fromBytes(secp256k1.utils.randomSecretKey())];
    for (const base of [SECP256K1.g, P]) for (const k of ks) expect(mulPoint(SECP256K1, k, base)).toEqual(scalarMul(SECP256K1, k, base).point);
    expect(mulPoint(SECP256K1, 5n, null)).toBeNull();
    expect(() => mulPoint(SECP256K1, -1n, SECP256K1.g)).toThrow();
  });
  it("jejak double-and-add punya satu langkah per bit", () => {
    const k = 0xdeadbeefn;
    const t = scalarMul(SECP256K1, k, SECP256K1.g);
    expect(t.steps.length).toBe(k.toString(2).length);
    expect(t.steps.at(-1)!.acc).toEqual(t.point);
  });
});

describe("ECDSA", () => {
  const d = 0xc0ffee1234567890abcdefn;
  const Q = pubFromPriv(d);
  it("tanda tangan deterministik RFC6979 SAMA dengan noble (low-S, DER)", () => {
    for (const msg of ["halo", "Bitcoin Academy", ""]) {
      const h = messageHash(msg);
      const k = rfc6979(d, h);
      const t = signWithNonce(d, fromBytes(h), k);
      const der = bytesToHex(derEncode(t.r, t.s));
      const ref = secp256k1.sign(h, toBytes32(d), { prehash: false, lowS: true, format: "der" });
      expect(der).toBe(bytesToHex(ref));
    }
  });
  it("verifikasi: valid lolos; pesan, r, s, atau kunci diubah gagal", () => {
    const h = fromBytes(messageHash("kirim 1 tBTC"));
    const t = signWithNonce(d, h, rfc6979(d, messageHash("kirim 1 tBTC")));
    const v = verifySignature(Q, h, t.r, t.s);
    expect(v.ok).toBe(true);
    expect(v.point!.x % N).toBe(t.r);
    expect(verifySignature(Q, fromBytes(messageHash("kirim 2 tBTC")), t.r, t.s).ok).toBe(false);
    expect(verifySignature(Q, h, t.r, (t.s + 1n) % N).ok).toBe(false);
    expect(verifySignature(Q, h, (t.r + 1n) % N, t.s).ok).toBe(false);
    expect(verifySignature(pubFromPriv(d + 1n), h, t.r, t.s).ok).toBe(false);
    expect(verifySignature(Q, h, 0n, t.s).ok).toBe(false);
  });
  it("tanda tangan kita diverifikasi oleh noble, dan sebaliknya", () => {
    const h = messageHash("lintas implementasi");
    const t = signWithNonce(d, fromBytes(h), rfc6979(d, h));
    expect(secp256k1.verify(derEncode(t.r, t.s), h, secp256k1.getPublicKey(toBytes32(d), true), { prehash: false, format: "der" })).toBe(true);
    const ref = secp256k1.sign(h, toBytes32(d), { prehash: false, format: "compact" });
    const r = fromBytes(ref.slice(0, 32));
    const s = fromBytes(ref.slice(32));
    expect(verifySignature(Q, fromBytes(h), r, s).ok).toBe(true);
  });
  it("low-S: s tidak pernah di atas n/2", () => {
    for (let i = 1; i <= 12; i++) {
      const t = signWithNonce(d, BigInt(i) * 7919n, BigInt(i) + 1000n);
      expect(t.s <= N / 2n).toBe(true);
    }
  });
  it("s dan n−s sama-sama lolos verifikasi (itulah malleability yang ditutup oleh low-S)", () => {
    const h = fromBytes(messageHash("malleability"));
    const t = signWithNonce(d, h, 12345n);
    expect(verifySignature(Q, h, t.r, t.s).ok).toBe(true);
    expect(verifySignature(Q, h, t.r, N - t.s).ok).toBe(true);
  });
  it("parameter di luar rentang ditolak", () => {
    expect(() => signWithNonce(0n, 1n, 1n)).toThrow();
    expect(() => signWithNonce(d, 1n, 0n)).toThrow();
    expect(() => signWithNonce(d, 1n, N)).toThrow();
  });
  it("DER round trip dan penolakan data rusak", () => {
    const { r, s } = { r: 2n ** 255n + 5n, s: 77n }; // r tinggi bit -> perlu 0x00
    const der = derEncode(r, s);
    expect(derDecode(der)).toEqual({ r, s });
    expect(der[3]).toBe(33);
    expect(() => derDecode(hexToBytes("3000"))).toThrow();
  });
});

describe("nonce dipakai ulang membocorkan kunci privat", () => {
  const d = 0x1badc0ffee0ddf00dn;
  const Q = pubFromPriv(d);
  it("dua pesan dengan k yang sama -> kunci privat pulih", () => {
    const k = 0x123456789abcdef0123456789abcdefn;
    const z1 = fromBytes(messageHash("kirim ke Bob"));
    const z2 = fromBytes(messageHash("kirim ke Mallory"));
    const a = signWithNonce(d, z1, k);
    const b = signWithNonce(d, z2, k);
    expect(a.r).toBe(b.r); // tanda khas: r sama
    const rec = recoverKeyFromNonceReuse(Q, a.r, z1, a.s, z2, b.s);
    expect(rec).not.toBeNull();
    expect(rec!.d).toBe(d);
    expect(rec!.k).toBe(k);
  });
  it("berfungsi di banyak kasus (termasuk saat low-S membalik tanda)", () => {
    for (let i = 1n; i <= 8n; i++) {
      const k = 0xabcdef0123456789n * i + 99n;
      const z1 = fromBytes(messageHash(`a${i}`));
      const z2 = fromBytes(messageHash(`b${i}`));
      const rec = recoverKeyFromNonceReuse(Q, signWithNonce(d, z1, k).r, z1, signWithNonce(d, z1, k).s, z2, signWithNonce(d, z2, k).s);
      expect(rec?.d).toBe(d);
    }
  });
  it("RFC6979 aman: pesan berbeda -> nonce berbeda -> tidak bisa dipulihkan", () => {
    const h1 = messageHash("pesan 1");
    const h2 = messageHash("pesan 2");
    const a = signWithNonce(d, fromBytes(h1), rfc6979(d, h1));
    const b = signWithNonce(d, fromBytes(h2), rfc6979(d, h2));
    expect(a.r).not.toBe(b.r);
    expect(recoverKeyFromNonceReuse(Q, a.r, fromBytes(h1), a.s, fromBytes(h2), b.s)).toBeNull();
  });
});
