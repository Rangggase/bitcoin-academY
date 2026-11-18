// Model data Modul 3 Pemula: bentuk respons backend, pemformatan satoshi tanpa float, validasi alamat, dan simulasi konsep UTXO.
// Tidak menyentuh kunci apa pun.
import { EncodingError, base58CheckDecode, decodeSegwitAddress } from "./encoding";

export interface Coin {
  txid: string;
  vout: number;
  value: number; // satoshi
  confirmed: boolean;
  block_height: number | null;
  confirmations: number;
}
export interface HistoryItem {
  txid: string;
  net: number; // perubahan bersih untuk alamat ini (satoshi)
  fee: number | null;
  confirmed: boolean;
  block_height: number | null;
  block_time: number | null;
  confirmations: number;
}
export interface AddressData {
  network: string;
  network_label: string;
  address: string;
  kind: string;
  explorer_url: string | null;
  tip_height: number;
  balance: { confirmed: number; unconfirmed: number };
  stats: { tx_count: number; received_total: number; spent_total: number };
  utxos: Coin[];
  history: HistoryItem[];
  history_truncated: boolean;
  fetched_at: string;
  simulated?: boolean;
}

/** 1 BTC = 100.000.000 sat. Format 8 desimal dari bilangan bulat (tanpa pembulatan float). */
export function satToBtc(sat: number): string {
  const neg = sat < 0;
  const a = Math.abs(Math.trunc(sat));
  const whole = Math.floor(a / 1e8);
  const frac = String(a % 1e8).padStart(8, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}
export const fmtSat = (n: number): string => n.toLocaleString("id-ID");

/** Jumlah konfirmasi = tinggi ujung rantai − tinggi blok + 1 (0 bila belum masuk blok). */
export const confirmations = (tip: number, blockHeight: number | null | undefined): number => (blockHeight == null ? 0 : Math.max(0, tip - blockHeight + 1));

export function confirmationLabel(c: number): string {
  if (c <= 0) return "belum masuk blok (mempool)";
  if (c === 1) return "1 konfirmasi";
  return `${c} konfirmasi`;
}

/** Ukuran relatif koin untuk visual (skala logaritmik agar koin kecil tetap terlihat): 0.3 … 1. */
export function coinScale(value: number, max: number): number {
  if (max <= 1 || value <= 1) return 0.3;
  return Math.min(1, Math.max(0.3, 0.3 + 0.7 * (Math.log10(value) / Math.log10(max))));
}

export const sumCoins = (coins: Coin[]): number => coins.reduce((a, c) => a + c.value, 0);

// ---------- Validasi alamat (sisi klien; backend memvalidasi ulang) ----------
export type AddressCheck =
  | { ok: true; kind: string; normalized: string }
  | { ok: false; reason: string; message: string };

const KIND: Record<string, string> = { "0:40": "P2WPKH", "0:64": "P2WSH", "1:64": "P2TR" };

/** Validasi alamat untuk jaringan uji dengan awalan Bech32 `hrp` (tb atau bcrt). Menolak mainnet. */
export function validateTestAddress(input: string, hrp: string): AddressCheck {
  const a = input.trim();
  if (!a) return { ok: false, reason: "kosong", message: "Masukkan alamat." };
  if (!/^[0-9A-Za-z]+$/.test(a) || a.length > 100) return { ok: false, reason: "format", message: "Alamat hanya boleh berisi huruf dan angka, maksimal 100 karakter." };
  try {
    if (/^(bc1|tb1|bcrt1)/i.test(a)) {
      const d = decodeSegwitAddress(a);
      if (d.hrp === "bc") return { ok: false, reason: "mainnet", message: "Alamat mainnet (bc1…) ditolak. Aplikasi ini hanya untuk jaringan uji." };
      if (d.hrp !== hrp) return { ok: false, reason: "hrp", message: `Awalan “${d.hrp}” tidak cocok dengan jaringan terpilih (seharusnya “${hrp}”).` };
      return { ok: true, kind: KIND[`${d.version}:${d.programHex.length}`] ?? `witness v${d.version}`, normalized: a.toLowerCase() };
    }
    const { payload } = base58CheckDecode(a);
    if (payload.length !== 21) return { ok: false, reason: "panjang", message: "Panjang data alamat tidak sesuai (harus 21 byte)." };
    if (payload[0] === 0x00 || payload[0] === 0x05) return { ok: false, reason: "mainnet", message: "Alamat mainnet (diawali 1 atau 3) ditolak. Aplikasi ini hanya untuk jaringan uji." };
    if (payload[0] === 0x6f) return { ok: true, kind: "P2PKH", normalized: a };
    if (payload[0] === 0xc4) return { ok: true, kind: "P2SH", normalized: a };
    return { ok: false, reason: "versi", message: "Versi alamat tidak dikenal untuk jaringan uji." };
  } catch (e) {
    if (e instanceof EncodingError) return { ok: false, reason: e.reason, message: e.message };
    return { ok: false, reason: "format", message: (e as Error).message };
  }
}

// ---------- Simulasi konsep UTXO (bukan transaksi sungguhan) ----------
export interface PaymentPlan {
  ok: boolean;
  error?: string;
  inputTotal: number;
  payment: number;
  fee: number;
  change: number;
  selected: number[];
}

export const DUST_LIMIT = 294; // sat; di bawah ini kembalian biasanya tidak dibuat (menjadi fee) pada output P2WPKH

/** Rencana pembayaran: koin dipakai UTUH; selisihnya kembali sebagai kembalian. Murni konsep, tidak membuat transaksi. */
export function planPayment(coins: number[], selected: number[], payment: number, fee: number): PaymentPlan {
  const uniq = [...new Set(selected)].filter((i) => i >= 0 && i < coins.length);
  const inputTotal = uniq.reduce((a, i) => a + coins[i], 0);
  const base = { inputTotal, payment, fee, change: 0, selected: uniq };
  if (!Number.isInteger(payment) || payment <= 0) return { ...base, ok: false, error: "Jumlah pembayaran harus bilangan bulat positif (satoshi)." };
  if (!Number.isInteger(fee) || fee < 0) return { ...base, ok: false, error: "Fee harus bilangan bulat ≥ 0." };
  if (uniq.length === 0) return { ...base, ok: false, error: "Pilih minimal satu koin sebagai input." };
  if (inputTotal < payment + fee) return { ...base, ok: false, error: `Dana tidak cukup: input ${fmtSat(inputTotal)} sat, butuh ${fmtSat(payment + fee)} sat (pembayaran + fee). Kurang ${fmtSat(payment + fee - inputTotal)} sat.` };
  const change = inputTotal - payment - fee;
  if (change > 0 && change < DUST_LIMIT) return { ...base, ok: true, change: 0, fee: fee + change, error: `Kembalian ${change} sat terlalu kecil (debu), jadi dibuang ke fee.` };
  return { ...base, ok: true, change };
}

/** Pemilihan otomatis sederhana: koin terbesar dulu sampai cukup. */
export function autoSelect(coins: number[], payment: number, fee: number): number[] {
  const order = coins.map((_, i) => i).sort((a, b) => coins[b] - coins[a]);
  const chosen: number[] = [];
  let total = 0;
  for (const i of order) {
    chosen.push(i);
    total += coins[i];
    if (total >= payment + fee) break;
  }
  return chosen;
}
