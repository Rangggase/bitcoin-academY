// Base58Check, WIF, Bech32/Bech32m (BIP173/BIP350) ditulis sendiri agar tiap langkah terlihat.
// Dibandingkan dengan @scure/base dan vektor resmi di tes.
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { dsha256 } from "./pow";

// ---------- Base58Check ----------
export const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"; // tanpa 0 O I l (mudah tertukar)

export interface B58Trace {
  payloadHex: string;
  checksumHex: string; // 4 byte pertama SHA-256d(payload)
  numberDec: string; // seluruh data sebagai satu bilangan besar
  leadingZeroBytes: number; // tiap byte 0x00 di depan menjadi karakter "1"
  encoded: string;
}

export function base58Encode(data: Uint8Array): string {
  let n = BigInt("0x" + (bytesToHex(data) || "0"));
  let out = "";
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  let zeros = 0;
  while (zeros < data.length && data[zeros] === 0) zeros++;
  return "1".repeat(zeros) + out;
}

export function base58CheckEncode(payload: Uint8Array): B58Trace {
  const checksum = dsha256(payload).slice(0, 4);
  const data = concatBytes(payload, checksum);
  let zeros = 0;
  while (zeros < data.length && data[zeros] === 0) zeros++;
  return {
    payloadHex: bytesToHex(payload),
    checksumHex: bytesToHex(checksum),
    numberDec: BigInt("0x" + bytesToHex(data)).toString(),
    leadingZeroBytes: zeros,
    encoded: base58Encode(data),
  };
}

export class EncodingError extends Error {
  constructor(public reason: string, message: string) {
    super(message);
  }
}

export function base58Decode(s: string): Uint8Array {
  let n = 0n;
  for (const ch of s) {
    const i = B58.indexOf(ch);
    if (i < 0) throw new EncodingError("karakter", `Karakter “${ch}” tidak ada di alfabet Base58 (0, O, I, l tidak dipakai).`);
    n = n * 58n + BigInt(i);
  }
  let hex = n.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  const body = n === 0n ? new Uint8Array(0) : hexToBytes(hex);
  let zeros = 0;
  while (zeros < s.length && s[zeros] === "1") zeros++;
  return concatBytes(new Uint8Array(zeros), body);
}

export function base58CheckDecode(s: string): { payload: Uint8Array; checksumHex: string } {
  const raw = base58Decode(s);
  if (raw.length < 5) throw new EncodingError("panjang", "Terlalu pendek untuk Base58Check (minimal 5 byte: data + 4 byte checksum).");
  const payload = raw.slice(0, -4);
  const got = raw.slice(-4);
  const want = dsha256(payload).slice(0, 4);
  if (bytesToHex(got) !== bytesToHex(want)) {
    throw new EncodingError("checksum", `Checksum salah: tertulis ${bytesToHex(got)}, seharusnya ${bytesToHex(want)} (4 byte pertama SHA-256d dari data). Biasanya salah ketik.`);
  }
  return { payload, checksumHex: bytesToHex(got) };
}

// ---------- WIF ----------
export interface WifInfo {
  version: number;
  keyHex: string;
  compressed: boolean;
  network: "jaringan uji" | "mainnet" | "tidak dikenal";
}
export function wifEncode(priv: Uint8Array, opts: { compressed: boolean; version: number }): B58Trace {
  if (priv.length !== 32) throw new Error("kunci privat harus 32 byte");
  return base58CheckEncode(concatBytes(Uint8Array.of(opts.version), priv, opts.compressed ? Uint8Array.of(1) : new Uint8Array(0)));
}
export function wifDecode(s: string): WifInfo {
  const { payload } = base58CheckDecode(s);
  if (payload.length !== 33 && payload.length !== 34) throw new EncodingError("panjang", `Panjang data ${payload.length} byte tidak sesuai WIF (33 atau 34).`);
  const compressed = payload.length === 34;
  if (compressed && payload[33] !== 1) throw new EncodingError("flag", "Byte penanda terkompresi harus 0x01.");
  const version = payload[0];
  return { version, keyHex: bytesToHex(payload.slice(1, 33)), compressed, network: version === 0xef ? "jaringan uji" : version === 0x80 ? "mainnet" : "tidak dikenal" };
}

// ---------- Bech32 / Bech32m ----------
export const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
export const BECH32_CONST = 1;
export const BECH32M_CONST = 0x2bc830a3;
export type Variant = "bech32" | "bech32m";

const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
export function polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i];
  }
  return chk >>> 0;
}
export const hrpExpand = (hrp: string): number[] => [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];

export function convertBits(data: number[], from: number, to: number, pad: boolean): number[] {
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  const maxv = (1 << to) - 1;
  for (const v of data) {
    if (v < 0 || v >> from) throw new EncodingError("data", "nilai di luar rentang bit");
    acc = (acc << from) | v;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((acc >> bits) & maxv);
    }
    acc &= (1 << bits) - 1; // buang bit yang sudah dipakai agar tidak meluap
  }
  if (pad) {
    if (bits) out.push((acc << (to - bits)) & maxv);
  } else if (bits >= from) {
    throw new EncodingError("padding", "Padding lebih dari 4 bit pada konversi 5→8 bit.");
  } else if ((acc << (to - bits)) & maxv) {
    throw new EncodingError("padding", "Padding bukan nol pada konversi 5→8 bit.");
  }
  return out;
}

export function bech32Encode(hrp: string, data5: number[], variant: Variant): string {
  const k = variant === "bech32" ? BECH32_CONST : BECH32M_CONST;
  const pm = polymod([...hrpExpand(hrp), ...data5, 0, 0, 0, 0, 0, 0]) ^ k;
  const checksum = Array.from({ length: 6 }, (_, i) => (pm >>> (5 * (5 - i))) & 31);
  return hrp + "1" + [...data5, ...checksum].map((d) => BECH32_CHARSET[d]).join("");
}

export interface Bech32Decoded {
  hrp: string;
  data: number[]; // tanpa checksum
  variant: Variant;
}

export function bech32Decode(str: string): Bech32Decoded {
  if (str.length > 90) throw new EncodingError("panjang", "Panjang melebihi 90 karakter.");
  if (str !== str.toLowerCase() && str !== str.toUpperCase()) throw new EncodingError("huruf-campuran", "Huruf besar dan kecil bercampur; Bech32 harus seragam.");
  const s = str.toLowerCase();
  const pos = s.lastIndexOf("1");
  if (pos < 0) throw new EncodingError("pemisah", "Tidak ada karakter pemisah “1”.");
  if (pos === 0) throw new EncodingError("hrp-kosong", "Bagian HRP (awalan) kosong.");
  if (s.length - pos - 1 < 6) throw new EncodingError("checksum-pendek", "Bagian setelah “1” terlalu pendek untuk memuat checksum 6 karakter.");
  const hrp = s.slice(0, pos);
  for (const c of hrp) if (c.charCodeAt(0) < 33 || c.charCodeAt(0) > 126) throw new EncodingError("hrp-karakter", "Karakter HRP di luar rentang ASCII 33–126.");
  const data: number[] = [];
  for (const c of s.slice(pos + 1)) {
    const i = BECH32_CHARSET.indexOf(c);
    if (i < 0) throw new EncodingError("karakter", `Karakter “${c}” tidak ada di alfabet Bech32 (b, i, o, 1 tidak dipakai).`);
    data.push(i);
  }
  const chk = polymod([...hrpExpand(hrp), ...data]);
  if (chk === BECH32_CONST) return { hrp, data: data.slice(0, -6), variant: "bech32" };
  if (chk === BECH32M_CONST) return { hrp, data: data.slice(0, -6), variant: "bech32m" };
  throw new EncodingError("checksum", "Checksum salah (bukan Bech32 maupun Bech32m). Kemungkinan salah ketik.");
}

export interface SegwitDecoded {
  hrp: string;
  version: number;
  programHex: string;
  variant: Variant;
  scriptPubKeyHex: string;
}

/** Validasi alamat SegWit sesuai BIP173/BIP350: versi, varian checksum yang benar, dan panjang program. */
export function decodeSegwitAddress(addr: string): SegwitDecoded {
  const d = bech32Decode(addr);
  if (d.data.length < 1) throw new EncodingError("data-kosong", "Bagian data kosong.");
  const version = d.data[0];
  if (version > 16) throw new EncodingError("versi", `Versi witness ${version} tidak valid (0–16).`);
  const program = convertBits(d.data.slice(1), 5, 8, false);
  if (program.length < 2 || program.length > 40) throw new EncodingError("panjang-program", `Panjang program ${program.length} byte tidak valid (2–40).`);
  if (version === 0 && program.length !== 20 && program.length !== 32) throw new EncodingError("panjang-v0", `Versi 0 hanya boleh 20 byte (P2WPKH) atau 32 byte (P2WSH); ini ${program.length}.`);
  const want: Variant = version === 0 ? "bech32" : "bech32m";
  if (d.variant !== want) {
    throw new EncodingError("varian", `Checksum memakai ${d.variant}, padahal witness versi ${version} wajib ${want} (BIP350). Versi 0 = Bech32, versi 1 ke atas = Bech32m.`);
  }
  const op = version === 0 ? 0 : 0x50 + version;
  const progBytes = Uint8Array.from(program);
  return { hrp: d.hrp, version, programHex: bytesToHex(progBytes), variant: d.variant, scriptPubKeyHex: bytesToHex(concatBytes(Uint8Array.of(op, progBytes.length), progBytes)) };
}

export function encodeSegwitAddress(hrp: string, version: number, program: Uint8Array): string {
  return bech32Encode(hrp, [version, ...convertBits([...program], 8, 5, true)], version === 0 ? "bech32" : "bech32m");
}
