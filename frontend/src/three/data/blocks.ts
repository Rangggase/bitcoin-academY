// Pemetaan data blok → parameter visual, plus verifikasi header di browser. Murni (tanpa three.js), diuji unit.
import { bitsToTarget, blockHash, meetsTarget, mineRange } from "../../core/pow";
import { buildMerkle, txidFromText } from "../../core/merkle";

export interface ChainBlock {
  hash: string;
  height: number;
  version: number;
  prev_hash: string;
  merkle_root: string;
  time: number;
  bits: number;
  nonce: number;
  tx_count: number;
  size: number;
  weight: number;
}

export type DataStatus = "nyata" | "simulasi";

export interface BlockCheck {
  hashOk: boolean; // hash dihitung ulang dari 6 field header = hash yang dilaporkan
  powOk: boolean; // hash ≤ target dari bits
  linkOk: boolean | null; // prev_hash = hash blok sebelumnya dalam daftar (null untuk blok pertama di daftar)
}

const header = (b: ChainBlock) => ({ version: b.version, prevHash: b.prev_hash, merkleRoot: b.merkle_root, time: b.time, bits: b.bits, nonce: b.nonce });

export function checkChain(blocks: ChainBlock[]): BlockCheck[] {
  return blocks.map((b, i) => {
    const computed = blockHash(header(b));
    return {
      hashOk: computed === b.hash,
      powOk: meetsTarget(computed, bitsToTarget(b.bits)),
      linkOk: i === 0 ? null : b.prev_hash === blocks[i - 1].hash && b.height === blocks[i - 1].height + 1,
    };
  });
}

export const MAX_WEIGHT = 4_000_000;

export interface BlockVisual {
  scale: number; // sisi kubus: 0,55..1,05 menurut weight / 4.000.000 (blok penuh = terbesar)
  glow: number; // 0,25..1: blok terbaru paling terang
  fullness: number; // weight / batas blok, 0..1
}

/** Ukuran kubus mengikuti keterisian blok (weight), terang mengikuti urutan (terbaru paling terang). */
export function blockVisuals(blocks: ChainBlock[]): BlockVisual[] {
  const n = blocks.length;
  return blocks.map((b, i) => {
    const fullness = Math.min(1, Math.max(0, b.weight / MAX_WEIGHT));
    return { fullness, scale: 0.55 + 0.5 * Math.sqrt(fullness), glow: n <= 1 ? 1 : 0.25 + 0.75 * (i / (n - 1)) };
  });
}

/**
 * Rantai SIMULASI untuk saat backend/explorer tidak terjangkau. Bukan data acak: setiap header benar-benar "ditambang"
 * dengan target regtest yang sangat mudah (bits 0x207fffff), dan akar Merkle dihitung dari txid contoh, sehingga
 * pemeriksaan hash/PoW/tautan di halaman tetap bermakna. Selalu diberi label SIMULASI di UI.
 */
export function simulatedChain(count = 8, startTime = 1_767_225_600 /* 1 Jan 2026 UTC */): ChainBlock[] {
  const bits = 0x207fffff;
  const target = bitsToTarget(bits);
  const out: ChainBlock[] = [];
  let prev = "00".repeat(32);
  for (let h = 1; h <= count; h++) {
    const txs = Array.from({ length: 1 + (h % 4) }, (_, k) => txidFromText(`simulasi blok ${h} tx ${k}`));
    const merkle_root = buildMerkle(txs).root;
    const base = { version: 0x20000000, prevHash: prev, merkleRoot: merkle_root, time: startTime + h * 600, bits, nonce: 0 };
    const r = mineRange(base, target, 0, 1_000_000);
    if (r.nonce === null || r.hash === null) throw new Error("simulasi gagal menambang");
    const weight = 800 + 560 * txs.length * 4;
    out.push({ hash: r.hash, height: h, version: base.version, prev_hash: prev, merkle_root, time: base.time, bits, nonce: r.nonce, tx_count: txs.length, size: Math.round(weight / 3), weight });
    prev = r.hash;
  }
  return out;
}

/** Field header yang ditampilkan bidang pindai, berurutan dari atas ke bawah kubus. */
export function headerLayers(b: ChainBlock): { key: string; label: string; value: string; bytes: number }[] {
  return [
    { key: "version", label: "Versi", value: `0x${b.version.toString(16)}`, bytes: 4 },
    { key: "prev", label: "Hash blok sebelumnya", value: b.prev_hash, bytes: 32 },
    { key: "merkle", label: "Akar Merkle", value: b.merkle_root, bytes: 32 },
    { key: "time", label: "Waktu", value: new Date(b.time * 1000).toISOString().replace(".000Z", " UTC").replace("T", " "), bytes: 4 },
    { key: "bits", label: "Bits (target)", value: `0x${b.bits.toString(16)}`, bytes: 4 },
    { key: "nonce", label: "Nonce", value: String(b.nonce), bytes: 4 },
  ];
}
