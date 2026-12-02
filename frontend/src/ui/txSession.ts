// Jembatan PUBLIK antara pembuat transaksi (berkunci, di Materi) dan visual 3D/zona Data Modul 3 Menengah.
// Arah keluar: snapshot berisi data publik saja (alamat, nilai, hex transaksi bertanda tangan, txid). Arah masuk:
// perintah sederhana (pilih koin, susun, buka konfirmasi siaran). Berkas ini tidak mengimpor kode kunci maupun jaringan.

export interface TxCoinPublic { id: string; txid: string; vout: number; value: number; confirmations: number; usable: boolean; selected: boolean }
export interface TxResultPublic {
  hex: string;
  txid: string;
  wtxid: string;
  inputs: { id: string; txid: string; value: number }[];
  outs: { role: "pay" | "change"; value: number; address: string }[];
  inputTotal: number;
  outputTotal: number;
  change: number;
  changeAbsorbed: number;
  fee: number;
  feeRate: number;
  vsize: number;
  weight: number;
  size: number;
  valid: boolean[]; // verifikasi tanda tangan lokal per input
  tampered: boolean;
  belowMinRelay: boolean;
}
export interface TxPublic {
  network: string;
  hasWallet: boolean;
  simulated: boolean;
  coins: TxCoinPublic[];
  result: TxResultPublic | null;
  error: string | null;
  preGate: { allowed: boolean; reasons: string[] }; // semua syarat siaran KECUALI konfirmasi di modal
  sending: boolean;
  published: { txid: string; url: string | null } | null;
}
export type TxCommand = { kind: "toggle"; id: string } | { kind: "auto" } | { kind: "build" } | { kind: "demo" } | { kind: "review" };

export const EMPTY_TX: TxPublic = { network: "", hasWallet: false, simulated: false, coins: [], result: null, error: null, preGate: { allowed: false, reasons: ["Buat dompet uji dulu."] }, sending: false, published: null };

let snapshot: TxPublic = EMPTY_TX;
const listeners = new Set<(s: TxPublic) => void>();
let handler: ((c: TxCommand) => void) | null = null;

/**
 * Penjaga terakhir sebelum snapshot keluar dari widget berkunci: tolak bila memuat salah satu nilai rahasia
 * (mnemonic, kunci privat dalam hex, dll.). Nilai pendek (< 8 karakter) diabaikan agar tidak salah tangkap.
 */
export function assertPublicTx(s: TxPublic, forbidden: string[]): void {
  const j = JSON.stringify(s);
  for (const f of forbidden) if (f && f.length >= 8 && j.includes(f)) throw new Error("Nilai rahasia tidak boleh keluar dari pembuat transaksi.");
}

export function publishTx(s: TxPublic): void {
  snapshot = s;
  for (const f of [...listeners]) f(s);
}
export const txSnapshot = (): TxPublic => snapshot;
export function subscribeTx(f: (s: TxPublic) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** Widget yang paling baru dipasang menjadi penerima perintah (widget lama otomatis tergantikan). */
export function handleTxCommands(f: (c: TxCommand) => void): () => void {
  handler = f;
  return () => { if (handler === f) handler = null; };
}
/** Kirim perintah ke pembuat transaksi. false = belum ada pembuat transaksi di halaman. */
export function sendTxCommand(c: TxCommand): boolean {
  if (!handler) return false;
  handler(c);
  return true;
}
export function resetTx(): void {
  handler = null;
  publishTx(EMPTY_TX);
}
