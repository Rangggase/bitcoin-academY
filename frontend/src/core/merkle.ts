// Merkle tree transaksi, dengan konvensi Bitcoin: hash dibalik saat ditampilkan, level ganjil menduplikasi elemen terakhir.
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { dsha256 } from "./pow";

const rev = (b: Uint8Array) => Uint8Array.from(b).reverse();
const combine = (l: string, r: string): string => bytesToHex(rev(dsha256(concatBytes(rev(hexToBytes(l)), rev(hexToBytes(r))))));

/** "txid" edukatif: SHA-256 ganda atas teks, ditampilkan terbalik seperti txid sungguhan. */
export const txidFromText = (text: string): string => bytesToHex(rev(dsha256(utf8ToBytes(text))));

export interface MerkleTree {
  levels: string[][]; // levels[0] = daun (txid), levels.at(-1) = [akar]
  duplicated: boolean[]; // duplicated[k] = level k berjumlah ganjil sehingga elemen terakhir dipasangkan dengan dirinya sendiri
  root: string;
}

export function buildMerkle(txids: string[]): MerkleTree {
  if (txids.length === 0) throw new Error("blok harus punya minimal satu transaksi");
  const levels: string[][] = [txids.slice()];
  const duplicated: boolean[] = [];
  while (levels.at(-1)!.length > 1) {
    const cur = levels.at(-1)!;
    const dup = cur.length % 2 === 1;
    duplicated.push(dup);
    const padded = dup ? [...cur, cur.at(-1)!] : cur;
    const next: string[] = [];
    for (let i = 0; i < padded.length; i += 2) next.push(combine(padded[i], padded[i + 1]));
    levels.push(next);
  }
  return { levels, duplicated, root: levels.at(-1)![0] };
}

export interface ProofStep {
  sibling: string;
  side: "left" | "right"; // posisi saudara relatif terhadap node yang sedang dibuktikan
}

/** Bukti Merkle (cabang) untuk satu transaksi: hanya ~log2(n) hash, bukan seluruh transaksi. */
export function merkleProof(tree: MerkleTree, index: number): ProofStep[] {
  if (index < 0 || index >= tree.levels[0].length) throw new Error("indeks transaksi di luar rentang");
  const steps: ProofStep[] = [];
  let i = index;
  for (let lv = 0; lv < tree.levels.length - 1; lv++) {
    const cur = tree.levels[lv];
    const isRight = i % 2 === 1;
    const sibIdx = isRight ? i - 1 : Math.min(i + 1, cur.length - 1); // ganjil: saudara = diri sendiri
    steps.push({ sibling: cur[sibIdx], side: isRight ? "left" : "right" });
    i = Math.floor(i / 2);
  }
  return steps;
}

export function verifyProof(txid: string, proof: ProofStep[], root: string): { ok: boolean; path: string[] } {
  let h = txid;
  const path = [h];
  for (const s of proof) {
    h = s.side === "left" ? combine(s.sibling, h) : combine(h, s.sibling);
    path.push(h);
  }
  return { ok: h === root, path };
}

/** Indeks simpul pada tiap level yang berubah jika daun `index` berubah (jalur ke akar). */
export const pathToRoot = (tree: MerkleTree, index: number): number[] => tree.levels.map((_, lv) => index >> lv);
