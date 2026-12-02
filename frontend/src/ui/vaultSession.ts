// Jembatan PUBLIK antara widget Modul 2 Expert yang memegang kunci (multisig + PSBT dan Taproot, di Materi) dan visual
// 3D "brankas" beserta zona Data. Arah keluar: snapshot berisi data publik saja (kunci publik, hash glif dari kunci
// publik, alamat, skrip, ukuran, hasil verifikasi). Arah masuk: perintah sederhana (jalankan peran PSBT, ubah m,
// pohon skrip). Berkas ini tidak mengimpor kode kunci, jaringan, maupun penyimpanan.

export type Who = "Alice" | "Bob" | "Carol";
export type MsStage = "kosong" | "dibuat" | "diperbarui" | "digabung" | "final";

export interface MsSignerPublic {
  who: Who;
  pubkey: string; // kunci publik terkompresi (hex, PUBLIK)
  glyph: string; // SHA-256 kunci publik, untuk glif
  scriptIndex: number; // posisi kunci di witnessScript (urutan BIP67)
  signed: boolean; // sudah menandatangani salinannya sendiri
  sigValid: boolean | null; // tanda tangan sebagian masih cocok dengan transaksi saat ini
  inCombined: boolean; // tanda tangannya ada di dokumen gabungan
}
export interface MsPublic {
  m: number;
  signers: MsSignerPublic[];
  stage: MsStage;
  tampered: boolean;
  address: string;
  scriptAsm: string;
  scriptBytes: number;
  final: { txid: string; vsize: number; weight: number; witnessItems: number; sigsUsed: Who[] } | null;
  p2trKeyPathVsize: number; // transaksi yang sama bila dibelanjakan lewat jalur kunci Taproot (satu tanda tangan 64 byte)
  message: { text: string; ok: boolean } | null;
}
export interface TapPublic {
  withTree: boolean;
  internal: string; // kunci internal P, x-only (PUBLIK)
  keyA: string; // kunci x-only di daun A dan B (PUBLIK)
  keyB: string;
  leafA: string; // hash TapLeaf
  leafB: string;
  root: string | null;
  tweak: string;
  outputKey: string; // Q, x-only
  parity: number;
  address: string;
  glyphP: string; // SHA-256 kunci publik untuk glif
  glyphQ: string;
  keyPathOk: boolean;
  scriptPathOk: boolean | null; // null = tanpa pohon skrip
  controlBlockBytes: number | null;
  leafScriptBytes: number;
}
export interface VaultPublic { ms: MsPublic | null; tap: TapPublic | null }

export type MsCommand =
  | { kind: "m"; m: number } | { kind: "creator" } | { kind: "updater" } | { kind: "sign"; who: Who } | { kind: "combine" }
  | { kind: "finalize" } | { kind: "reset" } | { kind: "tamper"; on: boolean } | { kind: "quick" };
export type TapCommand = { kind: "tree"; on: boolean };

export const EMPTY_VAULT: VaultPublic = { ms: null, tap: null };

let snapshot: VaultPublic = EMPTY_VAULT;
const listeners = new Set<(s: VaultPublic) => void>();
let msHandler: ((c: MsCommand) => void) | null = null;
let tapHandler: ((c: TapCommand) => void) | null = null;

/** Penjaga terakhir sebelum snapshot keluar dari widget berkunci: tolak bila memuat nilai rahasia (≥ 8 karakter). */
export function assertPublicVault(s: unknown, forbidden: string[]): void {
  const j = JSON.stringify(s);
  for (const f of forbidden) if (f && f.length >= 8 && j.includes(f)) throw new Error("Nilai rahasia tidak boleh keluar dari widget Expert.");
}

function emit() { for (const f of [...listeners]) f(snapshot); }
export function publishMs(ms: MsPublic | null): void { snapshot = { ...snapshot, ms }; emit(); }
export function publishTap(tap: TapPublic | null): void { snapshot = { ...snapshot, tap }; emit(); }
export const vaultSnapshot = (): VaultPublic => snapshot;
export function subscribeVault(f: (s: VaultPublic) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** Widget yang paling baru dipasang menjadi penerima perintah (widget lama otomatis tergantikan). */
export function handleMsCommands(f: (c: MsCommand) => void): () => void {
  msHandler = f;
  return () => { if (msHandler === f) msHandler = null; };
}
export function handleTapCommands(f: (c: TapCommand) => void): () => void {
  tapHandler = f;
  return () => { if (tapHandler === f) tapHandler = null; };
}
/** false = widget yang dituju belum ada di halaman. */
export function sendMsCommand(c: MsCommand): boolean {
  if (!msHandler) return false;
  msHandler(c);
  return true;
}
export function sendTapCommand(c: TapCommand): boolean {
  if (!tapHandler) return false;
  tapHandler(c);
  return true;
}
export function resetVault(): void {
  msHandler = null;
  tapHandler = null;
  snapshot = EMPTY_VAULT;
  emit();
}
