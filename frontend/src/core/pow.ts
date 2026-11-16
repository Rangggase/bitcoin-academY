// Header blok 80 byte, target (format "bits" compact), dan proof of work. Format sama dengan Bitcoin.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

export const dsha256 = (b: Uint8Array): Uint8Array => sha256(sha256(b));
const reverse = (b: Uint8Array) => Uint8Array.from(b).reverse();

export interface Header {
  version: number;
  prevHash: string; // heksadesimal tampilan (64 karakter), urutan seperti di explorer
  merkleRoot: string; // idem
  time: number; // detik unix
  bits: number; // target format compact (uint32)
  nonce: number; // uint32
}

const le32 = (n: number) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);

/** 80 byte: version(4) | prev(32) | merkle(32) | time(4) | bits(4) | nonce(4). Hash dan merkle disimpan terbalik (little-endian). */
export function serializeHeader(h: Header): Uint8Array {
  const out = new Uint8Array(80);
  out.set(le32(h.version >>> 0), 0);
  out.set(reverse(hexToBytes(h.prevHash)), 4);
  out.set(reverse(hexToBytes(h.merkleRoot)), 36);
  out.set(le32(h.time >>> 0), 68);
  out.set(le32(h.bits >>> 0), 72);
  out.set(le32(h.nonce >>> 0), 76);
  return out;
}

/** Hash blok = SHA-256(SHA-256(header)), ditampilkan dengan byte terbalik. */
export function blockHash(h: Header): string {
  return bytesToHex(reverse(dsha256(serializeHeader(h))));
}

// ---------- target ----------
/** Dekode "bits" compact: eksponen (1 byte) + mantisa (3 byte). target = mantisa × 256^(eksponen−3). */
export function bitsToTarget(bits: number): bigint {
  const exp = bits >>> 24;
  const mant = bits & 0x007fffff;
  if (bits & 0x00800000) throw new Error("bits tidak valid: bit tanda pada mantisa aktif (target negatif)");
  const t = exp <= 3 ? BigInt(mant) >> BigInt(8 * (3 - exp)) : BigInt(mant) << BigInt(8 * (exp - 3));
  if (t >= 1n << 256n) throw new Error("bits tidak valid: target melebihi 256 bit");
  return t;
}

/** Kebalikannya (algoritma yang sama dengan Bitcoin Core: SetCompact/GetCompact). */
export function targetToBits(target: bigint): number {
  if (target <= 0n) return 0;
  let size = Math.ceil(target.toString(16).length / 2);
  let compact = size <= 3 ? Number(target << BigInt(8 * (3 - size))) : Number(target >> BigInt(8 * (size - 3)));
  if (compact & 0x00800000) {
    compact >>>= 8;
    size++;
  }
  return ((size << 24) | compact) >>> 0;
}

export const targetHex = (t: bigint) => t.toString(16).padStart(64, "0");

/** Target yang menuntut `n` bit nol di depan hash: 2^(256−n) − 1. */
export const targetForZeroBits = (n: number): bigint => (1n << BigInt(256 - n)) - 1n;

/** bits compact yang mewakili (hampir tepat) target n bit nol. */
export const zeroBitsToCompact = (n: number): number => targetToBits(targetForZeroBits(n));

/** Target maksimum (kesulitan 1) di mainnet: bits 0x1d00ffff. Dipakai hanya sebagai pembanding hitungan. */
export const DIFFICULTY_1_TARGET = bitsToTarget(0x1d00ffff);

/** Kesulitan relatif terhadap target kesulitan-1, tiga desimal. */
export function difficultyOf(target: bigint): number {
  return Number((DIFFICULTY_1_TARGET * 1_000_000n) / target) / 1_000_000;
}

export const hashValue = (hashHex: string): bigint => BigInt("0x" + hashHex);
export const meetsTarget = (hashHex: string, target: bigint): boolean => hashValue(hashHex) <= target;

export function leadingZeroBits(hashHex: string): number {
  let n = 0;
  for (const c of hashHex) {
    const v = parseInt(c, 16);
    if (v === 0) n += 4;
    else return n + Math.clz32(v) - 28;
  }
  return n;
}

/** Perkiraan percobaan rata-rata untuk target tertentu: 2^256 / (target+1). */
export const expectedAttempts = (target: bigint): number => Number((1n << 256n) / (target + 1n));

// ---------- mining ----------
export interface MineResult {
  nonce: number | null;
  attempts: number;
  hash: string | null;
}

/**
 * Coba `count` nonce mulai dari `from`. Header diserialisasi sekali; hanya 4 byte nonce yang diganti.
 * Perbandingan dilakukan byte-demi-byte terhadap target agar cepat.
 */
export function mineRange(h: Header, target: bigint, from: number, count: number): MineResult {
  const buf = serializeHeader(h);
  const tb = hexToBytes(targetHex(target));
  const end = Math.min(from + count, 0x1_0000_0000);
  for (let n = from; n < end; n++) {
    buf[76] = n & 255;
    buf[77] = (n >>> 8) & 255;
    buf[78] = (n >>> 16) & 255;
    buf[79] = (n >>> 24) & 255;
    const d = dsha256(buf);
    let ok = true;
    for (let i = 0; i < 32; i++) {
      const hb = d[31 - i];
      if (hb < tb[i]) break;
      if (hb > tb[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return { nonce: n, attempts: n - from + 1, hash: bytesToHex(reverse(d)) };
  }
  return { nonce: null, attempts: end - from, hash: null };
}
