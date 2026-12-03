// Bukti bahwa sebuah transaksi ada di sebuah blok (dipakai Capstone): header 80 byte + cabang Merkle.
// Semua dihitung ulang di browser: hash header, proof of work (hash ≤ target dari "bits"), dan akar Merkle dari txid + cabang.
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { type ProofStep, verifyProof } from "./merkle";
import { type Header, bitsToTarget, blockHash, leadingZeroBits, meetsTarget, targetHex } from "./pow";

const rev = (b: Uint8Array) => bytesToHex(Uint8Array.from(b).reverse());
const le32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const HEX64 = /^[0-9a-f]{64}$/;

/** Urai header 80 byte (hex) menjadi field-nya. Hash dan akar Merkle ditampilkan terbalik seperti di explorer. */
export function parseHeader(hex: string): Header {
  const b = hexToBytes(hex);
  if (b.length !== 80) throw new Error("Header harus 80 byte.");
  return { version: le32(b, 0) | 0, prevHash: rev(b.slice(4, 36)), merkleRoot: rev(b.slice(36, 68)), time: le32(b, 68), bits: le32(b, 72), nonce: le32(b, 76) };
}

/** Cabang Esplora (`merkle` + `pos`) → langkah: bit ke-k dari pos = 1 berarti simpul kita di kanan, saudara di kiri. */
export function branchSteps(merkle: string[], pos: number): ProofStep[] {
  if (!Number.isInteger(pos) || pos < 0) throw new Error("Posisi transaksi di blok tidak valid.");
  if (merkle.some((m) => !HEX64.test(m))) throw new Error("Cabang Merkle harus berisi hash 64 karakter heksadesimal.");
  if (merkle.length < 32 && pos >= 2 ** merkle.length) throw new Error("Posisi transaksi tidak cocok dengan panjang cabang Merkle.");
  return merkle.map((sibling, k) => ({ sibling, side: Math.floor(pos / 2 ** k) % 2 === 1 ? "left" : "right" }));
}

export interface InclusionVerdict {
  header: Header;
  computedHash: string;
  hashOk: boolean; // hash header yang dihitung = hash blok dari explorer
  target: string;
  zeroBits: number;
  powOk: boolean; // hash ≤ target
  steps: ProofStep[];
  path: string[]; // txid → … → akar
  rootOk: boolean; // akar hasil cabang = akar Merkle di header
  ok: boolean;
}

export function verifyInclusion(txid: string, p: { block_hash: string; header_hex: string; merkle: string[]; pos: number }): InclusionVerdict {
  if (!HEX64.test(txid)) throw new Error("txid harus 64 karakter heksadesimal.");
  const header = parseHeader(p.header_hex);
  const computedHash = blockHash(header);
  const target = bitsToTarget(header.bits);
  const steps = branchSteps(p.merkle, p.pos);
  const v = verifyProof(txid, steps, header.merkleRoot);
  const hashOk = computedHash === p.block_hash, powOk = meetsTarget(computedHash, target);
  return { header, computedHash, hashOk, target: targetHex(target), zeroBits: leadingZeroBits(computedHash), powOk, steps, path: v.path, rootOk: v.ok, ok: hashOk && powOk && v.ok };
}
