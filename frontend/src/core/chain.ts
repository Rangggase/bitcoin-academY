// Rantai blok edukatif memakai header Bitcoin 80 byte. Hash dihitung langsung dari isi (seperti Bitcoin),
// jadi mengubah data langsung merusak PoW blok itu dan sambungan ke blok berikutnya.
import { type Header, bitsToTarget, blockHash, mineRange, meetsTarget, zeroBitsToCompact } from "./pow";
import { txidFromText } from "./merkle";

export const ZERO_HASH = "0".repeat(64);
export const CHAIN_ZERO_BITS = 12; // ~4.096 percobaan per blok: instan, tetapi cukup untuk memperlihatkan biayanya
const BASE_TIME = 1_700_000_000; // waktu tetap agar demo deterministik (edukatif)

export interface DemoBlock {
  index: number;
  data: string; // satu "transaksi" teks; merkle root = txid-nya (blok satu transaksi)
  prevHash: string;
  nonce: number;
}

export interface BlockStatus {
  hash: string;
  powOk: boolean;
  linkOk: boolean;
  valid: boolean;
}

export function headerOf(b: DemoBlock, zeroBits = CHAIN_ZERO_BITS): Header {
  return { version: 0x20000000, prevHash: b.prevHash, merkleRoot: txidFromText(b.data), time: BASE_TIME + b.index * 600, bits: zeroBitsToCompact(zeroBits), nonce: b.nonce };
}

export const hashOf = (b: DemoBlock, zeroBits = CHAIN_ZERO_BITS): string => blockHash(headerOf(b, zeroBits));

/** Cari nonce untuk blok ini (mengubah b.nonce). Mengembalikan jumlah percobaan. */
export function mineBlock(b: DemoBlock, zeroBits = CHAIN_ZERO_BITS): number {
  const target = bitsToTarget(zeroBitsToCompact(zeroBits));
  const r = mineRange(headerOf({ ...b, nonce: 0 }, zeroBits), target, 0, 0x1_0000_0000);
  if (r.nonce === null) throw new Error("nonce tidak ditemukan");
  b.nonce = r.nonce;
  return r.attempts;
}

/**
 * Nonce hasil penambangan untuk rantai bawaan halaman (nonce pertama dari 0 yang memenuhi target, sama persis dengan hasil
 * mineChain). Menambang ulang rantai ini setiap kali level dibuka memakan ±0,25–0,9 dtk thread utama di ponsel (bagian 16
 * tahap 5), padahal hasilnya selalu sama. Nonce ini tetap DIVERIFIKASI saat dipakai (hash tiap blok dihitung ulang);
 * bila data atau aturan header berubah, buildChain jatuh kembali ke menambang. Tes chain menjaga isinya sama dengan mineChain.
 */
export const PRESET_NONCES: ReadonlyMap<string, readonly number[]> = new Map([
  [["Genesis: Satoshi memulai", "Alice kirim 1 ke Bob", "Bob kirim 0,5 ke Carol", "Carol kirim 0,2 ke Dave"].join("\n"), [307, 1158, 3216, 3151]],
  [["Alice → Bob 1", "Bob → Carol 0,5", "Carol → Dave 0,2", "Dave → Eve 0,1"].join("\n"), [5400, 10003, 8591, 9233]],
]);

/** Rantai yang sudah ditambang: dari nonce prasetel bila tersedia dan lolos verifikasi, selain itu ditambang. */
export function buildChain(datas: string[], zeroBits = CHAIN_ZERO_BITS): { chain: DemoBlock[]; attempts: number } {
  const preset = zeroBits === CHAIN_ZERO_BITS ? PRESET_NONCES.get(datas.join("\n")) : undefined;
  if (preset && preset.length === datas.length) {
    const chain: DemoBlock[] = [];
    datas.forEach((data, i) => chain.push({ index: i, data, prevHash: i === 0 ? ZERO_HASH : hashOf(chain[i - 1], zeroBits), nonce: preset[i] }));
    // Percobaan = nonce + 1 karena penambangan mulai dari nonce 0 (sama dengan mineRange).
    if (validateChain(chain, zeroBits).every((s) => s.valid)) return { chain, attempts: preset.reduce((a, n) => a + n + 1, 0) };
  }
  return mineChain(datas, zeroBits);
}

/** Tambang rantai dari nol (selalu menambang; dipakai buildChain dan tes nonce prasetel). */
export function mineChain(datas: string[], zeroBits = CHAIN_ZERO_BITS): { chain: DemoBlock[]; attempts: number } {
  const chain: DemoBlock[] = [];
  let attempts = 0;
  datas.forEach((data, i) => {
    const b: DemoBlock = { index: i, data, prevHash: i === 0 ? ZERO_HASH : hashOf(chain[i - 1], zeroBits), nonce: 0 };
    attempts += mineBlock(b, zeroBits);
    chain.push(b);
  });
  return { chain, attempts };
}

export function validateChain(chain: DemoBlock[], zeroBits = CHAIN_ZERO_BITS): BlockStatus[] {
  const target = bitsToTarget(zeroBitsToCompact(zeroBits));
  return chain.map((b, i) => {
    const hash = hashOf(b, zeroBits);
    const powOk = meetsTarget(hash, target);
    const linkOk = i === 0 ? b.prevHash === ZERO_HASH : b.prevHash === hashOf(chain[i - 1], zeroBits);
    return { hash, powOk, linkOk, valid: powOk && linkOk };
  });
}

/** Tambang ulang blok `from` sampai `to` (inklusif), memperbarui prevHash tiap blok. Mengembalikan total percobaan. */
export function remine(chain: DemoBlock[], from: number, to: number, zeroBits = CHAIN_ZERO_BITS): number {
  let attempts = 0;
  for (let i = from; i <= to; i++) {
    chain[i].prevHash = i === 0 ? ZERO_HASH : hashOf(chain[i - 1], zeroBits);
    attempts += mineBlock(chain[i], zeroBits);
  }
  return attempts;
}
