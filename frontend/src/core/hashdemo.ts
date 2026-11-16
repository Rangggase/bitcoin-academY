// Fungsi inti untuk demo hash. Murni dan bisa dites. Memakai @noble/hashes (pustaka teraudit).
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

export interface HashTrace {
  input: string;
  inputBytesHex: string; // byte UTF-8 yang benar-benar di-hash
  byteLength: number;
  hashHex: string; // 64 karakter hex = 256 bit
}

export function hashText(input: string): HashTrace {
  const bytes = utf8ToBytes(input);
  return { input, inputBytesHex: bytesToHex(bytes), byteLength: bytes.length, hashHex: bytesToHex(sha256(bytes)) };
}

/** Jumlah bit yang berbeda antara dua hash hex dengan panjang sama (jarak Hamming). */
export function bitDifference(aHex: string, bHex: string): number {
  if (aHex.length !== bHex.length) throw new Error("panjang hash harus sama");
  let diff = 0;
  for (let i = 0; i < aHex.length; i++) {
    let x = parseInt(aHex[i], 16) ^ parseInt(bHex[i], 16);
    while (x) {
      diff += x & 1;
      x >>= 1;
    }
  }
  return diff;
}

export interface SimpleBlock {
  index: number;
  data: string;
  prevHash: string;
}

/**
 * Blok SEDERHANA untuk belajar: hash dari teks "index|data|prevHash".
 * BUKAN format header Bitcoin asli (80 byte, SHA-256 dua kali); itu dibahas di level Menengah dan Modul 3.
 */
export function simpleBlockHash(b: SimpleBlock): HashTrace {
  return hashText(`${b.index}|${b.data}|${b.prevHash}`);
}

export const GENESIS_PREV = "0".repeat(64);
