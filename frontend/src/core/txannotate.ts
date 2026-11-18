// Memecah transaksi mentah menjadi segmen berlabel (untuk penjelasan tiap field). Hanya data publik; tidak menyentuh kunci.
import { bytesToHex } from "@noble/hashes/utils.js";
import { readCompactSize } from "./tx";

export type Group = "version" | "marker" | "count" | "input" | "output" | "witness" | "locktime";
export interface Segment {
  group: Group;
  label: string;
  hex: string;
  note: string;
}

const le = (b: Uint8Array): bigint => b.reduceRight((a, x) => (a << 8n) | BigInt(x), 0n);
const rev = (b: Uint8Array) => Uint8Array.from(b).reverse();
const fmtBtc = (sat: bigint) => `${sat / 100000000n}.${String(sat % 100000000n).padStart(8, "0")}`;

function scriptKind(s: Uint8Array): string {
  if (s.length === 22 && s[0] === 0 && s[1] === 0x14) return "P2WPKH (SegWit v0, hash kunci publik 20 byte)";
  if (s.length === 34 && s[0] === 0 && s[1] === 0x20) return "P2WSH (SegWit v0, hash skrip 32 byte)";
  if (s.length === 34 && s[0] === 0x51 && s[1] === 0x20) return "P2TR (Taproot, kunci output 32 byte)";
  if (s.length === 25 && s[0] === 0x76 && s[1] === 0xa9 && s[2] === 0x14 && s[23] === 0x88 && s[24] === 0xac) return "P2PKH (legacy)";
  if (s.length === 23 && s[0] === 0xa9 && s[1] === 0x14 && s[22] === 0x87) return "P2SH";
  return "skrip lain";
}

function seqNote(n: number): string {
  if (n === 0xffffffff) return "final (tanpa RBF, tanpa locktime relatif)";
  if (n < 0xfffffffe) return "boleh digantikan lewat RBF (BIP125): urutan < 0xfffffffe";
  return "tanpa RBF; locktime transaksi aktif";
}

export function annotateTx(raw: Uint8Array): Segment[] {
  const segs: Segment[] = [];
  let pos = 0;
  const take = (n: number): Uint8Array => {
    if (pos + n > raw.length) throw new Error("transaksi terpotong");
    const out = raw.slice(pos, pos + n);
    pos += n;
    return out;
  };
  const push = (group: Group, label: string, bytes: Uint8Array, note: string) => segs.push({ group, label, hex: bytesToHex(bytes), note });
  const varint = (group: Group, label: string, note: (n: number) => string): number => {
    const start = pos;
    const [n, next] = readCompactSize(raw, pos);
    pos = next;
    push(group, label, raw.slice(start, next), note(n));
    return n;
  };

  const ver = take(4);
  push("version", "Versi", ver, `versi ${Number(le(ver))} (little-endian). Versi 2 memungkinkan locktime relatif (BIP68).`);
  let segwit = false;
  if (raw[pos] === 0 && raw[pos + 1] === 1) {
    segwit = true;
    push("marker", "Marker", take(1), "0x00: penanda format SegWit (membedakannya dari “0 input”).");
    push("marker", "Flag", take(1), "0x01: menandakan ada bagian witness di akhir.");
  }
  const nIn = varint("count", "Jumlah input", (n) => `${n} input`);
  for (let i = 0; i < nIn; i++) {
    const txid = take(32);
    push("input", `Input ${i}: txid asal`, txid, `Disimpan terbalik (little-endian). Di explorer tertulis ${bytesToHex(rev(txid))}`);
    const vout = take(4);
    push("input", `Input ${i}: indeks output (vout)`, vout, `output ke-${Number(le(vout))} dari transaksi asal`);
    const sl = varint("input", `Input ${i}: panjang scriptSig`, (n) => (n === 0 ? "0: kosong, tanda tangan ada di witness (SegWit native)" : `${n} byte`));
    if (sl) push("input", `Input ${i}: scriptSig`, take(sl), "skrip pembuka legacy");
    const seq = take(4);
    push("input", `Input ${i}: sequence`, seq, `${"0x" + Number(le(seq)).toString(16).padStart(8, "0")}: ${seqNote(Number(le(seq)))}`);
  }
  const nOut = varint("count", "Jumlah output", (n) => `${n} output`);
  for (let i = 0; i < nOut; i++) {
    const val = take(8);
    push("output", `Output ${i}: nilai`, val, `${le(val)} sat = ${fmtBtc(le(val))} BTC (8 byte little-endian)`);
    const sl = varint("output", `Output ${i}: panjang skrip`, (n) => `${n} byte`);
    const script = take(sl);
    push("output", `Output ${i}: scriptPubKey`, script, `${scriptKind(script)}: syarat untuk membelanjakan output ini`);
  }
  if (segwit) {
    for (let i = 0; i < nIn; i++) {
      const items = varint("witness", `Witness input ${i}: jumlah item`, (n) => `${n} item`);
      for (let k = 0; k < items; k++) {
        const l = varint("witness", `Witness input ${i} item ${k}: panjang`, (n) => `${n} byte`);
        const data = take(l);
        const kind = data.length >= 70 && data.length <= 73 && data[0] === 0x30 ? "tanda tangan ECDSA (DER) + 1 byte jenis sighash (01 = ALL)" : data.length === 33 && (data[0] === 2 || data[0] === 3) ? "kunci publik terkompresi" : data.length === 0 ? "item kosong" : "data";
        push("witness", `Witness input ${i} item ${k}`, data, kind);
      }
    }
  }
  const lt = take(4);
  push("locktime", "Locktime", lt, Number(le(lt)) === 0 ? "0: transaksi bisa masuk blok kapan saja" : `${le(lt)}: tidak valid sebelum tinggi blok/waktu ini`);
  if (pos !== raw.length) throw new Error("ada byte sisa setelah transaksi");
  return segs;
}
