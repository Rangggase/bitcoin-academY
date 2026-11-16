// BIP32: kunci master dan derivasi anak (privat). Dipakai Modul 2 Pemula untuk jalur BIP84 testnet.
import { hmac } from "@noble/hashes/hmac.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { hash160 } from "./address";

export const HARDENED = 0x80000000;
export const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

export interface ExtPrivKey {
  key: Uint8Array; // 32 byte
  chain: Uint8Array; // 32 byte
  depth: number;
  parentFingerprint: Uint8Array;
  index: number;
}

const bi = (b: Uint8Array) => BigInt("0x" + (bytesToHex(b) || "0"));
const be32 = (n: bigint) => Uint8Array.from(n.toString(16).padStart(64, "0").match(/../g)!, (h) => parseInt(h, 16));
const idx4 = (i: number) => Uint8Array.of((i >>> 24) & 255, (i >>> 16) & 255, (i >>> 8) & 255, i & 255);

export function pubKey(priv: Uint8Array): Uint8Array {
  return secp256k1.getPublicKey(priv, true); // terkompresi 33 byte
}

export interface MasterTrace extends ExtPrivKey {
  iHex: string; // keluaran HMAC-SHA512 penuh (64 byte)
}

export function masterFromSeed(seed: Uint8Array): MasterTrace {
  const I = hmac(sha512, utf8ToBytes("Bitcoin seed"), seed);
  const key = I.slice(0, 32);
  if (bi(key) === 0n || bi(key) >= SECP256K1_N) throw new Error("kunci master tidak valid; gunakan seed lain");
  return { key, chain: I.slice(32), depth: 0, parentFingerprint: new Uint8Array(4), index: 0, iHex: bytesToHex(I) };
}

export function deriveChild(p: ExtPrivKey, index: number): ExtPrivKey {
  const data =
    index >= HARDENED
      ? concatBytes(Uint8Array.of(0), p.key, idx4(index))
      : concatBytes(pubKey(p.key), idx4(index));
  const I = hmac(sha512, p.chain, data);
  const il = bi(I.slice(0, 32));
  const child = (il + bi(p.key)) % SECP256K1_N;
  if (il >= SECP256K1_N || child === 0n) throw new Error("indeks tidak valid, coba indeks berikutnya");
  return { key: be32(child), chain: I.slice(32), depth: p.depth + 1, parentFingerprint: hash160(pubKey(p.key)).slice(0, 4), index };
}

export function parsePath(path: string): number[] {
  const parts = path.trim().split("/");
  if (parts[0] !== "m") throw new Error("Jalur harus diawali 'm'");
  return parts.slice(1).map((p) => {
    const hard = /['hH]$/.test(p);
    const n = Number(p.replace(/['hH]$/, ""));
    if (!Number.isInteger(n) || n < 0 || n >= HARDENED) throw new Error(`Segmen jalur tidak valid: ${p}`);
    return hard ? n + HARDENED : n;
  });
}

export function derivePath(master: ExtPrivKey, path: string): ExtPrivKey {
  return parsePath(path).reduce(deriveChild, master);
}
