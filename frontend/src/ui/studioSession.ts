// Jembatan PUBLIK antara Studio PSBT multisig (Modul 3 Expert, di Materi, memegang kunci uji) dan visual 3D
// "dokumen yang berpindah antar penanda tangan". Arah keluar: snapshot berisi data publik saja (hash glif dari kunci
// publik, alamat, ringkasan transaksi, status tanda tangan, txid). Arah masuk: perintah sederhana yang menjalankan
// tombol yang SAMA dengan yang ada di widget. Perintah "review" hanya MEMBUKA modal konfirmasi siaran; menyiarkan
// tetap butuh dua langkah di modal itu. Berkas ini tidak mengimpor kode kunci, jaringan, maupun penyimpanan.

export type StudioStage = "kosong" | "kunci" | "tersusun" | "digabung" | "final" | "tersiar";

export interface StudioSignerPublic {
  n: number; // 1..3, nomor penanda tangan di widget
  glyph: string; // SHA-256 kunci publik, untuk glif
  scriptIndex: number; // posisi kunci di witnessScript (BIP67)
  signed: boolean; // salinannya sendiri sudah bertanda tangan
  inCombined: boolean; // tanda tangannya ada di dokumen gabungan
  used: boolean; // tanda tangannya dipakai di witness akhir
}
export interface StudioPublic {
  m: number;
  mode: "sim" | "node";
  stage: StudioStage;
  signers: StudioSignerPublic[];
  address: string; // alamat P2WSH multisig (PUBLIK)
  summary: { dest: string; amount: number; fee: number; change: number; vsizeEst: number } | null;
  combined: { sigs: number; valid: boolean } | null;
  final: { txid: string; vsize: number; weight: number } | null;
  /** Gerbang siaran TANPA langkah modal (centang + kata). allowed=false di mode simulasi. */
  gate: { allowed: boolean; reasons: string[] } | null;
  published: string | null;
  error: string | null;
}

export type StudioCommand =
  | { kind: "keys" } | { kind: "m"; m: number } | { kind: "build" } | { kind: "sign"; n: number } | { kind: "combine" }
  | { kind: "finalize" } | { kind: "quick" } | { kind: "review" };

let snapshot: StudioPublic | null = null;
const listeners = new Set<(s: StudioPublic | null) => void>();
let handler: ((c: StudioCommand) => void) | null = null;

/** Penjaga terakhir sebelum snapshot keluar dari widget berkunci: tolak bila memuat nilai rahasia (≥ 8 karakter). */
export function assertPublicStudio(s: unknown, forbidden: string[]): void {
  const j = JSON.stringify(s);
  for (const f of forbidden) if (f && f.length >= 8 && j.includes(f)) throw new Error("Nilai rahasia tidak boleh keluar dari Studio PSBT.");
}

function emit() { for (const f of [...listeners]) f(snapshot); }
export function publishStudio(s: StudioPublic | null): void { snapshot = s; emit(); }
export const studioSnapshot = (): StudioPublic | null => snapshot;
export function subscribeStudio(f: (s: StudioPublic | null) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
/** Widget yang paling baru dipasang menjadi penerima perintah. */
export function handleStudioCommands(f: (c: StudioCommand) => void): () => void {
  handler = f;
  return () => { if (handler === f) handler = null; };
}
/** false = Studio belum ada di halaman. */
export function sendStudioCommand(c: StudioCommand): boolean {
  if (!handler) return false;
  handler(c);
  return true;
}
export function resetStudio(): void {
  handler = null;
  snapshot = null;
  emit();
}
