// Skrip multisig (OP_CHECKMULTISIG), pengurutan kunci BIP67, dan alamat P2WSH. Untuk jaringan uji/belajar.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes } from "@noble/hashes/utils.js";
import { encodeSegwitAddress } from "./encoding";

export const OP_CHECKMULTISIG = 0xae;
export const OP_CHECKSIG = 0xac;

const lexCmp = (a: Uint8Array, b: Uint8Array): number => {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};

/** BIP67: urutkan kunci publik terkompresi secara leksikografis agar alamat tidak bergantung urutan penyusun. */
export const sortPubkeys = (keys: Uint8Array[]): Uint8Array[] => [...keys].sort(lexCmp);

/** OP_m ‹kunci…› OP_n OP_CHECKMULTISIG. */
export function multisigScript(m: number, keys: Uint8Array[], sorted = true): Uint8Array {
  const n = keys.length;
  if (n < 1 || n > 16) throw new Error("jumlah kunci harus 1–16");
  if (m < 1 || m > n) throw new Error("m harus di antara 1 dan n");
  for (const k of keys) if (k.length !== 33 || (k[0] !== 2 && k[0] !== 3)) throw new Error("kunci publik harus terkompresi (33 byte)");
  const ks = sorted ? sortPubkeys(keys) : keys;
  return concatBytes(Uint8Array.of(0x50 + m), ...ks.map((k) => concatBytes(Uint8Array.of(33), k)), Uint8Array.of(0x50 + n, OP_CHECKMULTISIG));
}

/** Urai skrip multisig standar menjadi (m, kunci). Mengembalikan null bila bukan multisig. */
export function parseMultisig(script: Uint8Array): { m: number; keys: Uint8Array[] } | null {
  if (script.length < 37 || script.at(-1) !== OP_CHECKMULTISIG) return null;
  const m = script[0] - 0x50;
  const n = script.at(-2)! - 0x50;
  if (m < 1 || n < m || n > 16 || script.length !== 3 + 34 * n) return null;
  const keys: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const o = 1 + 34 * i;
    if (script[o] !== 33) return null;
    keys.push(script.slice(o + 1, o + 34));
  }
  return { m, keys };
}

export function disasm(script: Uint8Array): string {
  const out: string[] = [];
  for (let i = 0; i < script.length; ) {
    const op = script[i++];
    if (op >= 1 && op <= 75) {
      out.push(`<${bytesToHex(script.slice(i, i + op))}>`);
      i += op;
    } else if (op === 0) out.push("OP_0");
    else if (op >= 0x51 && op <= 0x60) out.push(`OP_${op - 0x50}`);
    else if (op === OP_CHECKMULTISIG) out.push("OP_CHECKMULTISIG");
    else if (op === OP_CHECKSIG) out.push("OP_CHECKSIG");
    else if (op === 0xad) out.push("OP_CHECKSIGVERIFY");
    else if (op === 0xab) out.push("OP_CODESEPARATOR");
    else out.push(`0x${op.toString(16).padStart(2, "0")}`);
  }
  return out.join(" ");
}

/** Program witness P2WSH = SHA-256(witnessScript) (32 byte). */
export const p2wshProgram = (ws: Uint8Array): Uint8Array => sha256(ws);
export const p2wshAddress = (ws: Uint8Array, hrp = "tb"): string => encodeSegwitAddress(hrp, 0, p2wshProgram(ws));
