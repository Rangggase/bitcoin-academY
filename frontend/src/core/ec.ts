// Kurva eliptik dan ECDSA dengan BigInt, ditulis UNTUK BELAJAR (menyimpan jejak tiap langkah).
// BUKAN konstan-waktu dan tidak untuk dana nyata. Dibandingkan dengan @noble/curves di tes.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { dsha256 } from "./pow";

export interface Curve {
  name: string;
  p: bigint; // modulus bidang
  b: bigint; // y² = x³ + b
  g: Pt;
  n?: bigint; // orde generator (bila diketahui)
}
export type Pt = { x: bigint; y: bigint } | null; // null = titik di tak hingga (elemen identitas)

export const SECP256K1: Curve = {
  name: "secp256k1",
  p: 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn,
  b: 7n,
  g: { x: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, y: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n },
  n: 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n,
};

export const mod = (a: bigint, m: bigint): bigint => ((a % m) + m) % m;

/** Invers modular lewat algoritma Euclid yang diperluas. */
export function modInv(a: bigint, m: bigint): bigint {
  let [r0, r1] = [mod(a, m), m];
  let [s0, s1] = [1n, 0n];
  if (r0 === 0n) throw new Error("tidak ada invers untuk 0");
  while (r1 !== 0n) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  if (r0 !== 1n) throw new Error("tidak ada invers (bukan koprima)");
  return mod(s0, m);
}

export const onCurve = (c: Curve, pt: Pt): boolean => pt === null || mod(pt.y * pt.y - pt.x * pt.x * pt.x - c.b, c.p) === 0n;

export interface AddStep {
  kind: "add" | "double" | "identitas" | "invers";
  lambda?: bigint;
  result: Pt;
  note: string;
}

/** Penjumlahan titik dengan catatan langkah (kemiringan λ, dst.). */
export function addPoints(c: Curve, a: Pt, b: Pt): AddStep {
  if (a === null) return { kind: "identitas", result: b, note: "O + Q = Q (titik tak hingga adalah elemen identitas)" };
  if (b === null) return { kind: "identitas", result: a, note: "P + O = P" };
  if (a.x === b.x && mod(a.y + b.y, c.p) === 0n) return { kind: "invers", result: null, note: "P + (−P) = O: garis tegak lurus, hasilnya titik di tak hingga" };
  let lambda: bigint;
  let kind: AddStep["kind"];
  if (a.x === b.x && a.y === b.y) {
    kind = "double";
    lambda = mod(3n * a.x * a.x * modInv(2n * a.y, c.p), c.p); // garis singgung: λ = 3x² / 2y (a = 0)
  } else {
    kind = "add";
    lambda = mod((b.y - a.y) * modInv(b.x - a.x, c.p), c.p); // garis lewat dua titik: λ = Δy / Δx
  }
  const x3 = mod(lambda * lambda - a.x - b.x, c.p);
  const y3 = mod(lambda * (a.x - x3) - a.y, c.p);
  return { kind, lambda, result: { x: x3, y: y3 }, note: kind === "double" ? "P + P (garis singgung)" : "P + Q (garis lewat dua titik)" };
}

export const negate = (c: Curve, p: Pt): Pt => (p === null ? null : { x: p.x, y: mod(-p.y, c.p) });

export interface MulStep {
  bit: number; // bit skalar yang sedang diproses
  op: string; // "gandakan" atau "gandakan + tambah"
  acc: Pt;
}

/** Perkalian skalar double-and-add dari bit paling signifikan, dengan jejak langkah. */
export function scalarMul(c: Curve, k: bigint, pt: Pt): { point: Pt; steps: MulStep[] } {
  if (k < 0n) throw new Error("skalar negatif tidak didukung");
  const steps: MulStep[] = [];
  let acc: Pt = null;
  const bits = k.toString(2);
  for (const ch of bits) {
    acc = addPoints(c, acc, acc).result;
    let op = "gandakan";
    if (ch === "1") {
      acc = addPoints(c, acc, pt).result;
      op = "gandakan + tambah P";
    }
    steps.push({ bit: Number(ch), op, acc });
  }
  return { point: acc, steps };
}

/**
 * k·P TANPA jejak langkah, untuk perhitungan yang hanya butuh hasilnya (kunci publik, tanda tangan, verifikasi, tweak
 * Taproot). Untuk secp256k1 aritmetikanya didelegasikan ke @noble/curves (koordinat projektif + tabel prakomputasi G),
 * ±50–100× lebih cepat daripada double-and-add afin di atas yang menghitung invers modular di setiap langkah. Di ponsel
 * selisihnya ratusan milidetik thread utama per widget (bagian 16 tahap 5). Jejak langkah untuk visual tetap memakai
 * scalarMul; tes ec memastikan keduanya memberi titik yang sama.
 */
export function mulPoint(c: Curve, k: bigint, pt: Pt): Pt {
  if (c !== SECP256K1 || pt === null) return scalarMul(c, k, pt).point;
  if (k < 0n) throw new Error("skalar negatif tidak didukung");
  if (!onCurve(c, pt)) return scalarMul(c, k, pt).point; // titik di luar kurva: perilaku lama apa adanya
  const kk = k % N; // setiap titik secp256k1 selain O berorde n (kofaktor 1)
  if (kk === 0n) return null;
  const base = pt === c.g || (pt.x === c.g?.x && pt.y === c.g.y) ? secp256k1.Point.BASE : secp256k1.Point.fromAffine(pt);
  const r = base.multiply(kk);
  if (r.is0()) return null;
  const { x, y } = r.toAffine();
  return { x, y };
}

export const mulG = (c: Curve, k: bigint): Pt => mulPoint(c, k, c.g);

let baseWarm = false;
/**
 * Bangun tabel prakomputasi G milik `@noble/curves` di thread ini (31–80 ms di CPU 4×, sekali per thread). Mengembalikan
 * true bila tabel baru saja dibangun. Lihat bagian 19–20 tahap 5.
 */
export function warmBase(): boolean {
  if (baseWarm) return false;
  baseWarm = true;
  secp256k1.Point.BASE.multiply(1n); // jalur yang sama dengan getPublicKey: perkalian waktu-konstan bertopeng
  return true;
}
/** `warmBase()` saat halaman menganggur, untuk widget yang menandatangani di thread utama tetapi tidak saat dibuat. */
export function warmBaseWhenIdle(): void {
  if (baseWarm) return;
  if (typeof requestIdleCallback === "function") requestIdleCallback(() => warmBase());
  else setTimeout(() => warmBase(), 0);
}

/**
 * a·G + b·Q secp256k1 KHUSUS VERIFIKASI (a, b, dan Q semuanya publik): Strauss–Shamir `mulAddUnsafe` noble, jalur yang
 * sama dengan verifikasi ECDSA noble sendiri. Tanpa tabel prakomputasi dan tanpa perlindungan waktu-konstan, yang memang
 * tidak dibutuhkan untuk nilai publik; terukur ±4× lebih cepat daripada dua mulPoint (bagian 19 tahap 5). Jangan dipakai
 * untuk skalar rahasia. Q harus titik di kurva (pemanggil memeriksanya).
 */
export function mulAddPublic(a: bigint, b: bigint, Q: { x: bigint; y: bigint }): Pt {
  const r = secp256k1.Point.BASE.mulAddUnsafe(mod(a, N), secp256k1.Point.fromAffine(Q), mod(b, N));
  if (r.is0()) return null;
  const { x, y } = r.toAffine();
  return { x, y };
}

// ---------- Kurva mainan (visualisasi) ----------
export function curvePoints(c: Curve): { x: bigint; y: bigint }[] {
  const out: { x: bigint; y: bigint }[] = [];
  for (let x = 0n; x < c.p; x++) for (let y = 0n; y < c.p; y++) if (onCurve(c, { x, y })) out.push({ x, y });
  return out;
}

/** Orde elemen: kelipatan terkecil m sehingga m·P = O. Hanya untuk kurva kecil. */
export function pointOrder(c: Curve, pt: Pt): number {
  let acc: Pt = pt;
  let m = 1;
  while (acc !== null) {
    acc = addPoints(c, acc, pt).result;
    m++;
    if (m > 100000) throw new Error("orde terlalu besar untuk dihitung");
  }
  return m;
}

// ---------- ECDSA ----------
const N = SECP256K1.n!;
const bi = (b: Uint8Array) => BigInt("0x" + (bytesToHex(b) || "0"));
const be32 = (n: bigint) => hexToBytes(n.toString(16).padStart(64, "0"));

/** z = SHA-256 ganda atas pesan (seperti hash yang ditandatangani pada transaksi). Disederhanakan: bukan sighash transaksi. */
export const messageHash = (text: string): Uint8Array => dsha256(utf8ToBytes(text));

/** Nonce deterministik RFC 6979 (HMAC-SHA256), seperti yang dipakai dompet yang benar. */
export function rfc6979(d: bigint, h: Uint8Array): bigint {
  const x = be32(d);
  const h1 = be32(bi(h) % N);
  let v: Uint8Array = new Uint8Array(32).fill(1);
  let k: Uint8Array = new Uint8Array(32);
  k = hmac(sha256, k, concatBytes(v, Uint8Array.of(0), x, h1));
  v = hmac(sha256, k, v);
  k = hmac(sha256, k, concatBytes(v, Uint8Array.of(1), x, h1));
  v = hmac(sha256, k, v);
  for (;;) {
    v = hmac(sha256, k, v);
    const cand = bi(v);
    if (cand >= 1n && cand < N) return cand;
    k = hmac(sha256, k, concatBytes(v, Uint8Array.of(0)));
    v = hmac(sha256, k, v);
  }
}

export interface SignTrace {
  z: bigint;
  k: bigint;
  R: Pt;
  r: bigint;
  sRaw: bigint; // s sebelum normalisasi
  s: bigint; // s setelah normalisasi low-S
  lowSApplied: boolean;
}

export function signWithNonce(d: bigint, z: bigint, k: bigint): SignTrace {
  if (d <= 0n || d >= N) throw new Error("kunci privat di luar rentang [1, n−1]");
  if (k <= 0n || k >= N) throw new Error("nonce k di luar rentang [1, n−1]");
  const R = mulG(SECP256K1, k);
  const r = mod(R!.x, N);
  if (r === 0n) throw new Error("r = 0, pilih k lain");
  const sRaw = mod(modInv(k, N) * (z + r * d), N);
  if (sRaw === 0n) throw new Error("s = 0, pilih k lain");
  const lowSApplied = sRaw > N / 2n;
  return { z, k, R, r, sRaw, s: lowSApplied ? N - sRaw : sRaw, lowSApplied };
}

export interface VerifyTrace {
  ok: boolean;
  reason?: string;
  w?: bigint;
  u1?: bigint;
  u2?: bigint;
  point?: Pt;
}

export function verifySignature(Q: Pt, z: bigint, r: bigint, s: bigint): VerifyTrace {
  if (Q === null || !onCurve(SECP256K1, Q)) return { ok: false, reason: "kunci publik bukan titik di kurva" };
  if (r <= 0n || r >= N || s <= 0n || s >= N) return { ok: false, reason: "r atau s di luar rentang [1, n−1]" };
  const w = modInv(s, N);
  const u1 = mod(z * w, N);
  const u2 = mod(r * w, N);
  const point = mulAddPublic(u1, u2, Q); // u1·G + u2·Q; semua nilai publik
  if (point === null) return { ok: false, reason: "hasil titik di tak hingga", w, u1, u2, point };
  const ok = mod(point.x, N) === r;
  return { ok, reason: ok ? undefined : "x titik hasil ≠ r: tanda tangan tidak cocok dengan pesan/kunci publik", w, u1, u2, point };
}

// ---------- DER ----------
const derInt = (v: bigint): Uint8Array => {
  let hex = v.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  let b = hexToBytes(hex);
  if (b[0] & 0x80) b = concatBytes(Uint8Array.of(0), b); // bilangan positif: tambah 0x00 bila bit tertinggi menyala
  return concatBytes(Uint8Array.of(0x02, b.length), b);
};
export function derEncode(r: bigint, s: bigint): Uint8Array {
  const body = concatBytes(derInt(r), derInt(s));
  return concatBytes(Uint8Array.of(0x30, body.length), body);
}
export function derDecode(der: Uint8Array): { r: bigint; s: bigint } {
  if (der[0] !== 0x30 || der[1] !== der.length - 2 || der[2] !== 0x02) throw new Error("DER tidak valid");
  const lr = der[3];
  const r = bi(der.slice(4, 4 + lr));
  if (der[4 + lr] !== 0x02) throw new Error("DER tidak valid");
  const ls = der[5 + lr];
  const s = bi(der.slice(6 + lr, 6 + lr + ls));
  if (6 + lr + ls !== der.length) throw new Error("DER tidak valid: sisa byte");
  return { r, s };
}

// ---------- Nonce dipakai ulang ----------
/**
 * Dua tanda tangan dengan nonce k yang SAMA (r sama) membocorkan kunci privat:
 * k = (z1 − z2)/(s1 − s2), d = (s1·k − z1)/r. Karena normalisasi low-S bisa membalik tanda s,
 * keempat kombinasi tanda dicoba dan dipilih yang cocok dengan kunci publik Q.
 */
export function recoverKeyFromNonceReuse(Q: Pt, r: bigint, z1: bigint, s1: bigint, z2: bigint, s2: bigint): { k: bigint; d: bigint } | null {
  for (const a of [s1, N - s1]) {
    for (const b of [s2, N - s2]) {
      const den = mod(a - b, N);
      if (den === 0n) continue;
      const k = mod((z1 - z2) * modInv(den, N), N);
      const d = mod((a * k - z1) * modInv(r, N), N);
      if (d > 0n && Q !== null) {
        const P = mulG(SECP256K1, d);
        if (P && P.x === Q.x && P.y === Q.y) return { k, d };
      }
    }
  }
  return null;
}

export const pubFromPriv = (d: bigint): Pt => mulG(SECP256K1, d);
export const pointToCompressed = (p: NonNullable<Pt>): Uint8Array => concatBytes(Uint8Array.of(p.y % 2n === 0n ? 2 : 3), be32(p.x));
export const toBytes32 = be32;
export const fromBytes = bi;

/** Pulihkan titik dari kunci publik terkompresi (33 byte): y dihitung dari persamaan kurva, paritas dari byte pertama. */
export function decompress(pub: Uint8Array): NonNullable<Pt> {
  if (pub.length !== 33 || (pub[0] !== 2 && pub[0] !== 3)) throw new Error("kunci publik terkompresi harus 33 byte berawalan 02/03");
  const { p } = SECP256K1;
  const x = bi(pub.slice(1));
  const c = mod(x ** 3n + 7n, p);
  let r = 1n;
  let b = c;
  let e = (p + 1n) / 4n;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % p;
    b = (b * b) % p;
    e >>= 1n;
  }
  if (mod(r * r, p) !== c) throw new Error("titik tidak ada di kurva");
  return { x, y: Number(r & 1n) === (pub[0] & 1) ? r : p - r };
}
