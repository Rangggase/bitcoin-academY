// Tanda tangan Schnorr BIP340 dan konstruksi output Taproot BIP341 (jalur kunci dan jalur skrip).
// Ditulis untuk BELAJAR dengan BigInt; diuji dengan seluruh vektor resmi BIP340 dan BIP341.
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { taggedHash } from "./addresses";
import { SECP256K1, type Pt, addPoints, mod, mulG, negate, scalarMul } from "./ec";
import { compactSize } from "./tx";

const P = SECP256K1.p;
const N = SECP256K1.n!;
const bi = (b: Uint8Array) => BigInt("0x" + (bytesToHex(b) || "0"));
const b32 = (n: bigint) => hexToBytes(n.toString(16).padStart(64, "0"));

function modPow(base: bigint, exp: bigint, m: bigint): bigint {
  let r = 1n;
  let b = mod(base, m);
  while (exp > 0n) {
    if (exp & 1n) r = (r * b) % m;
    b = (b * b) % m;
    exp >>= 1n;
  }
  return r;
}

/** lift_x: titik dengan koordinat x tertentu dan y GENAP; null bila x tidak ada di kurva. */
export function liftX(x: bigint): Pt {
  if (x >= P) return null;
  const c = mod(x ** 3n + 7n, P);
  const y = modPow(c, (P + 1n) / 4n, P);
  if (mod(y * y, P) !== c) return null;
  return { x, y: y % 2n === 0n ? y : P - y };
}

const xor32 = (a: Uint8Array, b: Uint8Array) => Uint8Array.from(a, (v, i) => v ^ b[i]);

export function schnorrPubkey(sk: Uint8Array): Uint8Array {
  const d0 = bi(sk);
  if (d0 < 1n || d0 >= N) throw new Error("kunci privat di luar rentang");
  return b32(mulG(SECP256K1, d0)!.x);
}

export interface SchnorrTrace {
  signature: Uint8Array;
  R: Uint8Array; // x-only
  e: bigint;
  s: bigint;
  k: bigint;
}

export function schnorrSignTrace(msg: Uint8Array, sk: Uint8Array, aux: Uint8Array): SchnorrTrace {
  if (aux.length !== 32) throw new Error("aux_rand harus 32 byte");
  const d0 = bi(sk);
  if (d0 < 1n || d0 >= N) throw new Error("kunci privat di luar rentang");
  const Pt0 = mulG(SECP256K1, d0)!;
  const d = Pt0.y % 2n === 0n ? d0 : N - d0; // pastikan kunci publik berkoordinat y genap
  const t = xor32(b32(d), taggedHash("BIP0340/aux", aux));
  const k0 = bi(taggedHash("BIP0340/nonce", concatBytes(t, b32(Pt0.x), msg))) % N;
  if (k0 === 0n) throw new Error("nonce nol (peluang ~2^-256)");
  const R = mulG(SECP256K1, k0)!;
  const k = R.y % 2n === 0n ? k0 : N - k0;
  const e = bi(taggedHash("BIP0340/challenge", concatBytes(b32(R.x), b32(Pt0.x), msg))) % N;
  const s = mod(k + e * d, N);
  const signature = concatBytes(b32(R.x), b32(s));
  if (!schnorrVerify(signature, msg, b32(Pt0.x))) throw new Error("verifikasi diri gagal");
  return { signature, R: b32(R.x), e, s, k };
}
export const schnorrSign = (msg: Uint8Array, sk: Uint8Array, aux: Uint8Array): Uint8Array => schnorrSignTrace(msg, sk, aux).signature;

export interface SchnorrVerifyTrace {
  ok: boolean;
  reason?: string;
  e?: bigint;
  R?: Pt;
}

export function schnorrVerifyTrace(sig: Uint8Array, msg: Uint8Array, pk: Uint8Array): SchnorrVerifyTrace {
  if (sig.length !== 64) return { ok: false, reason: "tanda tangan harus 64 byte" };
  if (pk.length !== 32) return { ok: false, reason: "kunci publik harus 32 byte (x-only)" };
  const Pp = liftX(bi(pk));
  if (Pp === null) return { ok: false, reason: "kunci publik bukan koordinat x yang valid di kurva" };
  const r = bi(sig.slice(0, 32));
  const s = bi(sig.slice(32));
  if (r >= P) return { ok: false, reason: "r ≥ p" };
  if (s >= N) return { ok: false, reason: "s ≥ n" };
  const e = bi(taggedHash("BIP0340/challenge", concatBytes(sig.slice(0, 32), pk, msg))) % N;
  const sG = mulG(SECP256K1, s);
  const eP = scalarMul(SECP256K1, e, Pp).point;
  const R = addPoints(SECP256K1, sG, negate(SECP256K1, eP)).result; // R = s·G − e·P
  if (R === null) return { ok: false, reason: "R di tak hingga", e, R };
  if (R.y % 2n !== 0n) return { ok: false, reason: "R berkoordinat y ganjil", e, R };
  if (R.x !== r) return { ok: false, reason: "x(R) ≠ r", e, R };
  return { ok: true, e, R };
}
export const schnorrVerify = (sig: Uint8Array, msg: Uint8Array, pk: Uint8Array): boolean => schnorrVerifyTrace(sig, msg, pk).ok;

// ---------- Taproot (BIP341) ----------
export interface TapLeaf {
  script: Uint8Array;
  leafVersion: number; // 0xc0 = Tapscript
}
export type TapTree = TapLeaf | [TapTree, TapTree];
export const isLeaf = (t: TapTree): t is TapLeaf => !Array.isArray(t);

export const tapLeafHash = (l: TapLeaf): Uint8Array => taggedHash("TapLeaf", concatBytes(Uint8Array.of(l.leafVersion), compactSize(l.script.length), l.script));

const lexLess = (a: Uint8Array, b: Uint8Array) => {
  for (let i = 0; i < 32; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};
export const tapBranchHash = (a: Uint8Array, b: Uint8Array): Uint8Array => taggedHash("TapBranch", lexLess(a, b) ? concatBytes(a, b) : concatBytes(b, a));

export interface TreeInfo {
  root: Uint8Array;
  leaves: { leaf: TapLeaf; hash: Uint8Array; path: Uint8Array[] }[]; // path: hash saudara dari daun ke akar
}

export function tapTreeInfo(tree: TapTree): TreeInfo {
  if (isLeaf(tree)) {
    const h = tapLeafHash(tree);
    return { root: h, leaves: [{ leaf: tree, hash: h, path: [] }] };
  }
  const l = tapTreeInfo(tree[0]);
  const r = tapTreeInfo(tree[1]);
  return {
    root: tapBranchHash(l.root, r.root),
    leaves: [...l.leaves.map((x) => ({ ...x, path: [...x.path, r.root] })), ...r.leaves.map((x) => ({ ...x, path: [...x.path, l.root] }))],
  };
}

export interface TweakResult {
  tweak: Uint8Array;
  outputKey: Uint8Array; // x-only
  parity: number; // 1 jika y titik hasil ganjil
}

/** Q = P + H_TapTweak(P ‖ merkleRoot)·G. Tanpa merkleRoot = output hanya-kunci (BIP86). */
export function tapTweakPubkey(internalX: Uint8Array, merkleRoot?: Uint8Array): TweakResult {
  const Pp = liftX(bi(internalX));
  if (Pp === null) throw new Error("kunci internal tidak valid");
  const tweak = taggedHash("TapTweak", merkleRoot ? concatBytes(internalX, merkleRoot) : internalX);
  const t = bi(tweak);
  if (t >= N) throw new Error("tweak ≥ n");
  const Q = addPoints(SECP256K1, Pp, mulG(SECP256K1, t)).result;
  if (Q === null) throw new Error("hasil di tak hingga");
  return { tweak, outputKey: b32(Q.x), parity: Number(Q.y % 2n) };
}

/** Kunci privat terkoreksi untuk membelanjakan lewat jalur kunci: d' = (d atau n−d) + tweak mod n. */
export function tapTweakSecret(sk: Uint8Array, merkleRoot?: Uint8Array): Uint8Array {
  const d0 = bi(sk);
  const Pp = mulG(SECP256K1, d0)!;
  const d = Pp.y % 2n === 0n ? d0 : N - d0;
  const t = bi(taggedHash("TapTweak", merkleRoot ? concatBytes(b32(Pp.x), merkleRoot) : b32(Pp.x)));
  return b32(mod(d + t, N));
}

/** Control block untuk jalur skrip: (versi daun | paritas) ‖ kunci internal ‖ jalur Merkle. */
export function controlBlock(leaf: TapLeaf, internalX: Uint8Array, parity: number, path: Uint8Array[]): Uint8Array {
  return concatBytes(Uint8Array.of(leaf.leafVersion | parity), internalX, ...path);
}

/** Verifikasi control block terhadap kunci output (inti pembuktian jalur skrip). */
export function verifyControlBlock(script: Uint8Array, cb: Uint8Array, outputKey: Uint8Array): boolean {
  if (cb.length < 33 || (cb.length - 33) % 32 !== 0) return false;
  const leafVersion = cb[0] & 0xfe;
  const parity = cb[0] & 1;
  const internal = cb.slice(1, 33);
  let h = tapLeafHash({ script, leafVersion });
  for (let i = 33; i < cb.length; i += 32) h = tapBranchHash(h, cb.slice(i, i + 32));
  try {
    const t = tapTweakPubkey(internal, h);
    return bytesToHex(t.outputKey) === bytesToHex(outputKey) && t.parity === parity;
  } catch {
    return false;
  }
}
