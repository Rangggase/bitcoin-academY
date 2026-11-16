// Alamat dan WIF. Jaringan ditetapkan lewat parameter; UI hanya memakai jaringan uji.
import { ripemd160 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes } from "@noble/hashes/utils.js";
import { base58check, bech32 } from "@scure/base";

/** Awalan Bech32 yang diizinkan UI: testnet/signet "tb" dan regtest "bcrt". */
export const TEST_HRPS = ["tb", "bcrt"] as const;
export const WIF_TESTNET = 0xef;

export const hash160 = (b: Uint8Array): Uint8Array => ripemd160(sha256(b));

export interface AddressTrace {
  pubkeyHex: string;
  sha256Hex: string;
  hash160Hex: string;
  address: string;
}

/** P2WPKH (SegWit v0, BIP173). hrp "bc" HANYA dipakai di tes vektor resmi; UI memakai TEST_HRPS. */
export function p2wpkh(pubkey: Uint8Array, hrp: string): AddressTrace {
  if (pubkey.length !== 33) throw new Error("P2WPKH butuh kunci publik terkompresi (33 byte)");
  const h = hash160(pubkey);
  const address = bech32.encode(hrp, [0, ...bech32.toWords(h)]);
  return { pubkeyHex: bytesToHex(pubkey), sha256Hex: bytesToHex(sha256(pubkey)), hash160Hex: bytesToHex(h), address };
}

/** WIF testnet untuk kunci privat terkompresi: Base58Check(0xEF || key || 0x01). */
export function toWifTestnet(priv: Uint8Array): string {
  return base58check(sha256).encode(concatBytes(Uint8Array.of(WIF_TESTNET), priv, Uint8Array.of(1)));
}
