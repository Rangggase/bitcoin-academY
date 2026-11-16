// Kunci extended (xpub/xprv): derivasi publik, serialisasi 78 byte, dan penguraian. Semua lokal di browser.
import { hmac } from "@noble/hashes/hmac.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { base58check } from "@scure/base";
import { hash160 } from "./address";
import { type ExtPrivKey, HARDENED, SECP256K1_N, pubKey } from "./bip32";

export interface ExtPubKey {
  pub: Uint8Array; // 33 byte terkompresi
  chain: Uint8Array;
  depth: number;
  parentFingerprint: Uint8Array;
  index: number;
}

export class HardenedFromPublicError extends Error {
  constructor() {
    super(
      "Tidak bisa menurunkan anak hardened dari kunci publik. Derivasi hardened memerlukan kunci PRIVAT induk; itulah yang membuat xpub aman dari kebocoran ke atas.",
    );
  }
}

const bi = (b: Uint8Array) => BigInt("0x" + (bytesToHex(b) || "0"));
const idx4 = (i: number) => Uint8Array.of((i >>> 24) & 255, (i >>> 16) & 255, (i >>> 8) & 255, i & 255);
const be32 = (n: bigint) => hexToBytes(n.toString(16).padStart(64, "0"));

export const fingerprintOf = (pub: Uint8Array) => hash160(pub).slice(0, 4);

export function neuter(p: ExtPrivKey): ExtPubKey {
  return { pub: pubKey(p.key), chain: p.chain, depth: p.depth, parentFingerprint: p.parentFingerprint, index: p.index };
}

/** CKDpub: anak normal dari kunci publik induk. Anak hardened ditolak. */
export function deriveChildPub(p: ExtPubKey, index: number): ExtPubKey {
  if (index >= HARDENED) throw new HardenedFromPublicError();
  const I = hmac(sha512, p.chain, concatBytes(p.pub, idx4(index)));
  const il = bi(I.slice(0, 32));
  if (il === 0n || il >= SECP256K1_N) throw new Error("indeks tidak valid, coba indeks berikutnya"); // peluang ~2^-128
  const child = secp256k1.Point.fromBytes(p.pub).add(secp256k1.Point.BASE.multiply(il));
  return { pub: child.toBytes(true), chain: I.slice(32), depth: p.depth + 1, parentFingerprint: fingerprintOf(p.pub), index };
}

/**
 * Kebocoran klasik: xpub induk + SATU kunci privat anak (normal) => kunci privat induk.
 * parent = child − IL (mod n). Dipakai untuk demonstrasi mengapa jalur akun memakai hardened.
 */
export function recoverParentPrivate(parentXpub: ExtPubKey, childPriv: Uint8Array, index: number): Uint8Array {
  if (index >= HARDENED) throw new HardenedFromPublicError();
  const I = hmac(sha512, parentXpub.chain, concatBytes(parentXpub.pub, idx4(index)));
  const il = bi(I.slice(0, 32));
  return be32((((bi(childPriv) - il) % SECP256K1_N) + SECP256K1_N) % SECP256K1_N);
}

// ---------- Serialisasi ----------
interface VersionInfo {
  name: string;
  kind: "private" | "public";
  testnet: boolean;
  note: string;
}
const V = (hex: string, name: string, kind: "private" | "public", testnet: boolean, note: string): [string, VersionInfo] => [hex, { name, kind, testnet, note }];
export const VERSIONS: Record<string, VersionInfo> = Object.fromEntries([
  V("04358394", "tprv", "private", true, "BIP32 standar, jaringan uji"),
  V("043587cf", "tpub", "public", true, "BIP32 standar, jaringan uji"),
  V("044a4e28", "uprv", "private", true, "SLIP-132: P2SH-P2WPKH (BIP49), jaringan uji"),
  V("044a5262", "upub", "public", true, "SLIP-132: P2SH-P2WPKH (BIP49), jaringan uji"),
  V("045f18bc", "vprv", "private", true, "SLIP-132: P2WPKH (BIP84), jaringan uji"),
  V("045f1cf6", "vpub", "public", true, "SLIP-132: P2WPKH (BIP84), jaringan uji"),
  // Versi mainnet dikenali HANYA untuk ditolak dengan pesan jelas dan untuk tes vektor resmi.
  V("0488ade4", "xprv", "private", false, "mainnet"),
  V("0488b21e", "xpub", "public", false, "mainnet"),
  V("049d7878", "yprv", "private", false, "mainnet (BIP49)"),
  V("049d7cb2", "ypub", "public", false, "mainnet (BIP49)"),
  V("04b2430c", "zprv", "private", false, "mainnet (BIP84)"),
  V("04b24746", "zpub", "public", false, "mainnet (BIP84)"),
]);
export const VERSION_BYTES = (name: string): Uint8Array => {
  const hex = Object.keys(VERSIONS).find((k) => VERSIONS[k].name === name);
  if (!hex) throw new Error(`versi tidak dikenal: ${name}`);
  return hexToBytes(hex);
};

const b58 = base58check(sha256);

export function serializePublic(p: ExtPubKey, version: string = "tpub"): string {
  const info = VERSIONS[bytesToHex(VERSION_BYTES(version))];
  if (info.kind !== "public") throw new Error("versi bukan untuk kunci publik");
  return b58.encode(concatBytes(VERSION_BYTES(version), Uint8Array.of(p.depth), p.parentFingerprint, idx4(p.index), p.chain, p.pub));
}

export function serializePrivate(p: ExtPrivKey, version: string = "tprv"): string {
  const info = VERSIONS[bytesToHex(VERSION_BYTES(version))];
  if (info.kind !== "private") throw new Error("versi bukan untuk kunci privat");
  return b58.encode(concatBytes(VERSION_BYTES(version), Uint8Array.of(p.depth), p.parentFingerprint, idx4(p.index), p.chain, Uint8Array.of(0), p.key));
}

export type ParsedExtended =
  | { kind: "public"; version: string; testnet: boolean; key: ExtPubKey }
  | { kind: "private"; version: string; testnet: boolean; key: ExtPrivKey };

export function parseExtended(text: string): ParsedExtended {
  let raw: Uint8Array;
  try {
    raw = b58.decode(text.trim());
  } catch {
    throw new Error("Bukan Base58Check yang valid (checksum salah atau ada karakter tak dikenal).");
  }
  if (raw.length !== 78) throw new Error(`Panjang data ${raw.length} byte; kunci extended harus 78 byte.`);
  const info = VERSIONS[bytesToHex(raw.slice(0, 4))];
  if (!info) throw new Error("Awalan versi tidak dikenal.");
  const depth = raw[4];
  const parentFingerprint = raw.slice(5, 9);
  const index = ((raw[9] << 24) | (raw[10] << 16) | (raw[11] << 8) | raw[12]) >>> 0;
  const chain = raw.slice(13, 45);
  const data = raw.slice(45);
  if (info.kind === "public") {
    if (data[0] !== 2 && data[0] !== 3) throw new Error("Awalan kunci publik tidak valid (harus 02 atau 03).");
    secp256k1.Point.fromBytes(data); // melempar bila bukan titik di kurva
    return { kind: "public", version: info.name, testnet: info.testnet, key: { pub: data, chain, depth, parentFingerprint, index } };
  }
  if (data[0] !== 0) throw new Error("Awalan kunci privat tidak valid (harus 00).");
  const key = data.slice(1);
  if (bi(key) === 0n || bi(key) >= SECP256K1_N) throw new Error("Kunci privat di luar rentang.");
  return { kind: "private", version: info.name, testnet: info.testnet, key: { key, chain, depth, parentFingerprint, index } };
}
