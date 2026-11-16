// Empat jenis alamat dan skema derivasinya (BIP44/49/84/86). Coin type 1 = semua jaringan uji (SLIP-44).
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { base58check, bech32m } from "@scure/base";
import { hash160, p2wpkh } from "./address";
import { type ExtPrivKey, derivePath } from "./bip32";
import { type ExtPubKey, deriveChildPub, neuter, serializePublic } from "./extkeys";

export type AddressType = "p2pkh" | "p2sh-p2wpkh" | "p2wpkh" | "p2tr";

export interface PurposeInfo {
  purpose: 44 | 49 | 84 | 86;
  type: AddressType;
  label: string;
  bip: string;
  prefix: string; // awalan alamat di jaringan uji
  slip132Pub: string; // versi xpub SLIP-132 (opsional) di jaringan uji
}

export const PURPOSES: PurposeInfo[] = [
  { purpose: 44, type: "p2pkh", label: "P2PKH (legacy)", bip: "BIP44", prefix: "m / n", slip132Pub: "tpub" },
  { purpose: 49, type: "p2sh-p2wpkh", label: "P2SH-P2WPKH (SegWit terbungkus)", bip: "BIP49", prefix: "2…", slip132Pub: "upub" },
  { purpose: 84, type: "p2wpkh", label: "P2WPKH (SegWit native)", bip: "BIP84", prefix: "tb1q…", slip132Pub: "vpub" },
  { purpose: 86, type: "p2tr", label: "P2TR (Taproot)", bip: "BIP86", prefix: "tb1p…", slip132Pub: "tpub" },
];
export const purposeInfo = (p: number): PurposeInfo => {
  const i = PURPOSES.find((x) => x.purpose === p);
  if (!i) throw new Error(`purpose ${p} tidak didukung`);
  return i;
};

/** Parameter jaringan. UI hanya memakai TESTNET; MAINNET ada khusus untuk tes vektor resmi BIP. */
export interface NetParams {
  p2pkh: number;
  p2sh: number;
  hrp: string;
  coinType: number;
}
export const TESTNET: NetParams = { p2pkh: 0x6f, p2sh: 0xc4, hrp: "tb", coinType: 1 };
export const MAINNET_FOR_TEST_VECTORS_ONLY: NetParams = { p2pkh: 0x00, p2sh: 0x05, hrp: "bc", coinType: 0 };

const b58 = base58check(sha256);

export function taggedHash(tag: string, msg: Uint8Array): Uint8Array {
  const t = sha256(utf8ToBytes(tag));
  return sha256(concatBytes(t, t, msg));
}

export interface AddressTrace {
  type: AddressType;
  address: string;
  scriptPubKey: string;
  steps: { label: string; hex: string }[]; // nilai antara untuk panel balik layar
}

export function p2pkhAddress(pub: Uint8Array, net: NetParams): AddressTrace {
  const h = hash160(pub);
  return {
    type: "p2pkh",
    address: b58.encode(concatBytes(Uint8Array.of(net.p2pkh), h)),
    scriptPubKey: "76a914" + bytesToHex(h) + "88ac",
    steps: [{ label: "hash160(kunci publik)", hex: bytesToHex(h) }],
  };
}

export function p2shP2wpkhAddress(pub: Uint8Array, net: NetParams): AddressTrace {
  const keyhash = hash160(pub);
  const redeem = concatBytes(Uint8Array.of(0x00, 0x14), keyhash); // skrip witness: 0 <keyhash>
  const sh = hash160(redeem);
  return {
    type: "p2sh-p2wpkh",
    address: b58.encode(concatBytes(Uint8Array.of(net.p2sh), sh)),
    scriptPubKey: "a914" + bytesToHex(sh) + "87",
    steps: [
      { label: "keyhash = hash160(kunci publik)", hex: bytesToHex(keyhash) },
      { label: "redeemScript = 0014‖keyhash", hex: bytesToHex(redeem) },
      { label: "hash160(redeemScript)", hex: bytesToHex(sh) },
    ],
  };
}

export function p2wpkhAddress(pub: Uint8Array, net: NetParams): AddressTrace {
  const t = p2wpkh(pub, net.hrp);
  return {
    type: "p2wpkh",
    address: t.address,
    scriptPubKey: "0014" + t.hash160Hex,
    steps: [{ label: "hash160(kunci publik)", hex: t.hash160Hex }],
  };
}

/** P2TR kunci-tunggal (BIP86): Q = lift_x(x) + H_TapTweak(x)·G, tanpa jalur skrip. */
export function p2trAddress(pub: Uint8Array, net: NetParams): AddressTrace {
  const xOnly = pub.slice(1); // kunci internal = koordinat x
  const lifted = secp256k1.Point.fromBytes(concatBytes(Uint8Array.of(2), xOnly)); // lift_x: pilih y genap
  const tweak = taggedHash("TapTweak", xOnly);
  const tweakInt = BigInt("0x" + bytesToHex(tweak));
  const q = lifted.add(secp256k1.Point.BASE.multiply(tweakInt));
  const outKey = q.toBytes(true).slice(1);
  return {
    type: "p2tr",
    address: bech32m.encode(net.hrp, [1, ...bech32m.toWords(outKey)]),
    scriptPubKey: "5120" + bytesToHex(outKey),
    steps: [
      { label: "kunci internal (x-only)", hex: bytesToHex(xOnly) },
      { label: "tweak = TaggedHash(“TapTweak”, x)", hex: bytesToHex(tweak) },
      { label: "kunci output Q = P + tweak·G (x-only)", hex: bytesToHex(outKey) },
    ],
  };
}

export function addressFor(type: AddressType, pub: Uint8Array, net: NetParams): AddressTrace {
  switch (type) {
    case "p2pkh": return p2pkhAddress(pub, net);
    case "p2sh-p2wpkh": return p2shP2wpkhAddress(pub, net);
    case "p2wpkh": return p2wpkhAddress(pub, net);
    case "p2tr": return p2trAddress(pub, net);
  }
}

// ---------- jalur & derivasi ----------
/** m / purpose' / coin' / account' / change / index. */
export const pathOf = (purpose: number, coin: number, account: number, change: number, index: number) =>
  `m/${purpose}'/${coin}'/${account}'/${change}/${index}`;
export const accountPath = (purpose: number, coin: number, account: number) => `m/${purpose}'/${coin}'/${account}'`;

export interface DerivedAddress {
  path: string;
  index: number;
  pubHex: string;
  addr: AddressTrace;
  priv?: Uint8Array; // hanya ada bila diturunkan dari seed
}

/** Turunkan sederet alamat dari kunci master (butuh kunci privat). */
export function deriveFromMaster(master: ExtPrivKey, purpose: number, account: number, change: 0 | 1, start: number, count: number, net: NetParams): { account: ExtPrivKey; list: DerivedAddress[] } {
  const info = purposeInfo(purpose);
  const acct = derivePath(master, accountPath(purpose, net.coinType, account));
  const chainNode = derivePath(acct, `m/${change}`);
  const list: DerivedAddress[] = [];
  for (let i = start; i < start + count; i++) {
    const node = derivePath(chainNode, `m/${i}`);
    const pub = neuter(node).pub;
    list.push({ path: pathOf(purpose, net.coinType, account, change, i), index: i, pubHex: bytesToHex(pub), addr: addressFor(info.type, pub, net), priv: node.key });
  }
  return { account: acct, list };
}

/** Turunkan alamat dari xpub tingkat akun SAJA (tanpa kunci privat): mode watch-only. */
export function deriveFromXpub(acct: ExtPubKey, type: AddressType, change: 0 | 1, start: number, count: number, net: NetParams): DerivedAddress[] {
  const chainNode = deriveChildPub(acct, change);
  const out: DerivedAddress[] = [];
  for (let i = start; i < start + count; i++) {
    const pub = deriveChildPub(chainNode, i).pub;
    out.push({ path: `…/${change}/${i}`, index: i, pubHex: bytesToHex(pub), addr: addressFor(type, pub, net) });
  }
  return out;
}

export const accountXpubString = (acct: ExtPrivKey, purpose: number): string => serializePublic(neuter(acct), purposeInfo(purpose).slip132Pub);
