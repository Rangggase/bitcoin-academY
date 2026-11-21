// Logika murni visual Modul 1 Menengah: odometer nonce, batang hash, tata letak pohon Merkle, dan sorotan jalur bukti.
// Tanpa three.js; diuji unit. Semua nilai yang digambar berasal dari hash yang benar-benar dihitung.
import type { MerkleTree } from "../../core/merkle";

/** Digit nonce untuk odometer (uint32 → 10 digit desimal, rata kanan dengan nol). */
export function odometerDigits(nonce: number, width = 10): number[] {
  if (!Number.isInteger(nonce) || nonce < 0 || nonce > 0xffffffff) throw new Error("nonce harus uint32");
  return String(nonce).padStart(width, "0").split("").map(Number);
}

/** 64 nibble hash (0..15) untuk cincin batang; nibble paling kiri = byte paling signifikan (yang dibandingkan dengan target). */
export function hashNibbles(hex: string): number[] {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error("hash harus 64 hex");
  return hex.split("").map((c) => parseInt(c, 16));
}

/** Berapa nibble terdepan yang WAJIB nol untuk n bit nol, dan batas nibble parsial (0..15) bila n bukan kelipatan 4. */
export function targetNibbles(zeroBits: number): { zeroNibbles: number; partialMax: number | null } {
  const zeroNibbles = Math.floor(zeroBits / 4);
  const rem = zeroBits % 4;
  return { zeroNibbles, partialMax: rem ? (16 >> rem) - 1 : null };
}

export interface TreeNode { level: number; index: number; x: number; y: number; hash: string; duplicate: boolean }

/**
 * Posisi node pohon: daun di bawah (y = 0) dengan jarak tetap, tiap induk di tengah kedua anaknya. Level berjumlah ganjil
 * menduplikasi elemen terakhir (aturan Bitcoin); duplikat ikut digambar sebagai node "bayangan".
 */
export function treeLayout(tree: MerkleTree, spacing = 1.2, levelGap = 1.3): TreeNode[] {
  const out: TreeNode[] = [];
  let xs = tree.levels[0].map((_, i) => (i - (tree.levels[0].length - 1) / 2) * spacing);
  tree.levels.forEach((lv, l) => {
    if (l > 0) {
      const prev = xs;
      const padded = tree.duplicated[l - 1] ? [...prev, prev.at(-1)! + spacing * 2 ** (l - 1)] : prev;
      xs = lv.map((_, i) => (padded[i * 2] + padded[i * 2 + 1]) / 2);
    }
    lv.forEach((hash, i) => out.push({ level: l, index: i, x: xs[i], y: l * levelGap, hash, duplicate: false }));
    // Duplikat elemen terakhir pada level ganjil (bukan level akar)
    if (l < tree.levels.length - 1 && tree.duplicated[l]) out.push({ level: l, index: lv.length, x: xs.at(-1)! + spacing * 2 ** l, y: l * levelGap, hash: lv.at(-1)!, duplicate: true });
  });
  return out;
}

export type ProofRole = "jalur" | "saudara" | "akar";
/** Node yang menyala untuk bukti transaksi `index`: jalur dari daun ke akar, dan saudara (hash bukti) tiap level. */
export function proofHighlights(tree: MerkleTree, index: number): { level: number; index: number; role: ProofRole; duplicate: boolean }[] {
  const out: { level: number; index: number; role: ProofRole; duplicate: boolean }[] = [];
  let i = index;
  for (let l = 0; l < tree.levels.length - 1; l++) {
    const n = tree.levels[l].length;
    out.push({ level: l, index: i, role: "jalur", duplicate: false });
    const sib = i % 2 === 1 ? i - 1 : i + 1;
    out.push({ level: l, index: sib >= n ? n : sib, role: "saudara", duplicate: sib >= n }); // saudara di luar rentang = duplikat diri sendiri
    i = Math.floor(i / 2);
  }
  out.push({ level: tree.levels.length - 1, index: 0, role: "akar", duplicate: false });
  return out;
}
