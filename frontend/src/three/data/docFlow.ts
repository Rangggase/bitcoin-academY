// Tata letak ruang Modul 3 Expert: PSBT sebagai DOKUMEN yang berpindah antar penanda tangan dan mengumpulkan tanda
// tangan. Murni dan publik (tanpa WebGL), supaya aturannya bisa diuji:
//  - Creator + Updater menyusun dokumen induk (tanpa tanda tangan).
//  - Tiap penanda tangan menerima SALINAN sendiri dan membubuhkan satu cap (tanda tangan sebagian). Kunci privat
//    tidak pernah berpindah: yang berpindah hanya dokumen.
//  - Combiner menggabungkan salinan menjadi satu dokumen dengan semua cap, diurutkan menurut urutan kunci di skrip.
//  - Finalizer + Extractor menyegel m cap pertama (urutan skrip) menjadi witness: dokumen menjadi transaksi.
//  - Siaran (hanya mode node regtest, hanya lewat modal konfirmasi): transaksi berpindah ke node.
import type { StudioView } from "./levelViews";

export type StationId = "creator" | "s1" | "s2" | "s3" | "combiner" | "final" | "node";
export const STATIONS: Record<StationId, { x: number; y: number }> = {
  creator: { x: -4.3, y: 0 },
  s1: { x: -1.3, y: 2.0 },
  s2: { x: -1.3, y: 0 },
  s3: { x: -1.3, y: -2.0 },
  combiner: { x: 1.4, y: 0 },
  final: { x: 3.8, y: 1.15 },
  node: { x: 3.8, y: -1.05 },
};
export const signerStation = (n: number): StationId => `s${n}` as StationId;

export type StampState = "kosong" | "ok" | "bad" | "cadangan" | "segel";
export interface Stamp { n: number | null; state: StampState }
export type DocKind = "induk" | "salinan" | "gabungan" | "final";
export interface DocPlace {
  id: string;
  kind: DocKind;
  station: StationId;
  x: number;
  y: number;
  from: string | null; // dokumen asal saat muncul (untuk animasi berpindah)
  stamps: Stamp[];
  dim: boolean; // isinya sudah diteruskan ke dokumen berikutnya
}
export interface Link { a: StationId; b: StationId; on: boolean }
export interface DocLayout { docs: DocPlace[]; links: Link[]; active: StationId[] }

const RANK: Record<StudioView["stage"], number> = { kosong: 0, kunci: 1, tersusun: 2, digabung: 3, final: 4, tersiar: 5 };

export function docLayout(v: StudioView): DocLayout {
  const r = RANK[v.stage];
  const docs: DocPlace[] = [];
  const at = (s: StationId) => STATIONS[s];
  const signed = v.signers.filter((k) => k.signed);
  if (r >= 2) docs.push({ id: "induk", kind: "induk", station: "creator", ...at("creator"), from: null, stamps: [], dim: signed.length > 0 });
  for (const k of signed) {
    const st = signerStation(k.n);
    docs.push({ id: `salinan-${k.n}`, kind: "salinan", station: st, ...at(st), from: "induk", stamps: [{ n: k.n, state: r >= 3 && v.combinedValid === false ? "bad" : "ok" }], dim: r >= 3 && k.inCombined });
  }
  // Cap di dokumen gabungan menurut urutan kunci di skrip; slot kosong sampai m.
  const inComb = [...v.signers].filter((k) => k.inCombined).sort((a, b) => a.scriptIndex - b.scriptIndex);
  const firstCopy = signed.find((k) => k.inCombined);
  if (r >= 3) {
    const stamps: Stamp[] = inComb.map((k, i) => ({ n: k.n, state: v.combinedValid === false ? "bad" : i < v.m ? "ok" : "cadangan" }));
    while (stamps.length < v.m) stamps.push({ n: null, state: "kosong" });
    docs.push({ id: "gabungan", kind: "gabungan", station: "combiner", ...at("combiner"), from: firstCopy ? `salinan-${firstCopy.n}` : "induk", stamps, dim: r >= 4 });
  }
  if (r >= 4) {
    const used = [...v.signers].filter((k) => k.used).sort((a, b) => a.scriptIndex - b.scriptIndex);
    const st: StationId = r >= 5 ? "node" : "final";
    docs.push({ id: "final", kind: "final", station: st, ...at(st), from: r >= 5 ? null : "gabungan", stamps: used.map((k) => ({ n: k.n, state: "segel" })), dim: false });
  }
  const links: Link[] = [
    ...[1, 2, 3].map((n): Link => ({ a: "creator", b: signerStation(n), on: v.signers.some((k) => k.n === n && k.signed) })),
    ...[1, 2, 3].map((n): Link => ({ a: signerStation(n), b: "combiner", on: v.signers.some((k) => k.n === n && k.inCombined) })),
    { a: "combiner", b: "final", on: r >= 4 },
    { a: "final", b: "node", on: r >= 5 },
  ];
  const active: StationId[] = [];
  if (r >= 1) active.push("creator");
  if (r >= 2) for (const k of v.signers) if (k.signed) active.push(signerStation(k.n));
  if (r >= 3) active.push("combiner");
  if (r >= 4) active.push("final");
  if (r >= 5) active.push("node");
  return { docs, links, active };
}
