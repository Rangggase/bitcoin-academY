// Data tampilan untuk ruang 3D level. Objek di sini adalah SATU-SATUNYA yang boleh dikirim ke canvas.
// Aturan: tidak pernah berisi nilai rahasia (entropi, mnemonic, seed, kunci privat, WIF). Hanya struktur
// (jumlah bit/byte/kata) dan nilai publik (hash blok, SHA-256 kunci publik untuk glif).
import type { FanView } from "./fanView";
import type { VolView } from "./volView";

// ---------- Modul 1 Pemula: rantai blok ----------
export interface ChainBlockView {
  index: number;
  time: number; // detik unix
  data: string;
  prevHash: string;
  nonce: number;
  hash: string;
  powOk: boolean;
  linkOk: boolean;
}
export interface ChainView {
  kind: "chain";
  blocks: ChainBlockView[];
  open: number | null; // blok yang sedang dibuka (exploded view)
}

/** Field yang tampil saat blok dibuka, urut dari bawah ke atas kubus. */
export const BLOCK_FIELDS = [
  { key: "index", label: "Indeks" },
  { key: "time", label: "Waktu" },
  { key: "data", label: "Data" },
  { key: "prev", label: "Hash sebelumnya" },
  { key: "nonce", label: "Nonce" },
  { key: "hash", label: "Hash blok ini" },
] as const;

export type BlockState = "valid" | "rusak-data" | "rusak-sambungan" | "rusak-leluhur";

/** Status satu blok saja: PoW tidak memenuhi target, atau sambungan ke blok sebelumnya putus. */
export function blockState(b: ChainBlockView): Exclude<BlockState, "rusak-leluhur"> {
  if (!b.powOk) return "rusak-data";
  if (!b.linkOk) return "rusak-sambungan";
  return "valid";
}

/**
 * Status di dalam rantai: blok yang sendirinya benar tetapi berada di belakang blok rusak juga tidak sah ("rusak karena
 * leluhur"), karena node menolak seluruh cabang mulai dari blok rusak pertama.
 */
export function chainStates(blocks: ChainBlockView[]): BlockState[] {
  let broken = false;
  return blocks.map((b) => {
    const own = blockState(b);
    if (own !== "valid") { broken = true; return own; }
    return broken ? "rusak-leluhur" : "valid";
  });
}

// ---------- Modul 2 Pemula: pipa entropi → alamat ----------
export interface PipeStage {
  id: string;
  label: string;
  size: number; // jumlah sel yang digambar (bit, kata, atau byte)
  unit: "bit" | "kata" | "byte" | "karakter";
  secret: boolean; // RAHASIA: canvas hanya memperlihatkan bentuk, tanpa nilai
}

/** Struktur pipa untuk entropi `entBits` (128..256). Checksum = ENT/32, kata = (ENT+CS)/11 (BIP39). */
export function pipeStages(entBits = 128, addressChars = 42): PipeStage[] {
  if (![128, 160, 192, 224, 256].includes(entBits)) throw new Error("Entropi BIP39 harus 128–256 bit, kelipatan 32.");
  const cs = entBits / 32;
  return [
    { id: "entropi", label: "Entropi", size: entBits, unit: "bit", secret: true },
    { id: "checksum", label: "Checksum", size: cs, unit: "bit", secret: true },
    { id: "mnemonic", label: "Mnemonic", size: (entBits + cs) / 11, unit: "kata", secret: true },
    { id: "seed", label: "Seed", size: 512, unit: "bit", secret: true },
    { id: "master", label: "Kunci master + chain code", size: 512, unit: "bit", secret: true },
    { id: "privat", label: "Kunci privat anak", size: 256, unit: "bit", secret: true },
    { id: "publik", label: "Kunci publik", size: 33, unit: "byte", secret: false },
    { id: "hash160", label: "hash160", size: 20, unit: "byte", secret: false },
    { id: "alamat", label: "Alamat tb1…", size: addressChars, unit: "karakter", secret: false },
  ];
}

export interface PipeView {
  kind: "pipe";
  stages: PipeStage[];
  current: number; // indeks tahap yang disorot (0..stages.length-1)
  hasWallet: boolean;
  /** SHA-256 dari kunci publik (64 hex, PUBLIK) untuk glif di ruang kunci publik; null bila belum ada dompet. */
  publicGlyphHash: string | null;
}

/** Penjaga terakhir sebelum data dikirim ke canvas: tolak bila ada teks yang tidak diizinkan. */
export function assertPublicView(v: ChainView | PipeView | MineView | HdView | CoinView | MachineView | CurveView | VaultView | MempoolView | StudioView | NetView | AttackView | DcaView | RaceView | VolView | FanView, forbidden: string[]): void {
  const s = JSON.stringify(v);
  for (const f of forbidden) if (f && f.length >= 8 && s.includes(f)) throw new Error("Nilai rahasia tidak boleh masuk ke tampilan 3D.");
}

// ---------- Modul 1 Menengah: mining + pohon Merkle ----------
export interface MineView {
  kind: "mine";
  mode: "mining" | "merkle";
  hash: string; // hash percobaan terakhir (atau hash yang ditemukan)
  zeroBits: number; // syarat: minimal n bit nol di depan
  meets: boolean; // hash ≤ target
  mining: boolean;
  tree: { levels: string[][]; duplicated: boolean[]; root: string };
  selected: number; // transaksi yang dibuktikan
}

// ---------- Modul 2 Menengah: pohon derivasi BIP32 ----------
export interface HdView {
  kind: "hd";
  sel: { purpose: number; account: number; change: 0 | 1; leaves: number; selectedLeaf: number };
  hasWallet: boolean;
  /** SHA-256 kunci PUBLIK tiap alamat daun (untuk glif); null bila belum ada dompet. Tidak pernah kunci privat. */
  leafGlyphs: (string | null)[];
}

// ---------- Modul 3 Menengah: mesin transaksi ----------
export type MachineState = "kosong" | "siap" | "tersusun" | "gagal" | "tidak-valid" | "tersiar";
export interface MachineView {
  kind: "machine";
  state: MachineState;
  wallet: { id: string; value: number; usable: boolean; txid: string }[]; // koin yang TIDAK dipilih
  inputs: { id: string; value: number; txid: string }[]; // urutan = urutan input di transaksi
  outs: { role: "pay" | "change"; value: number }[]; // urutan = urutan output di transaksi
  fee: number | null;
  buildKey: string | null; // wtxid: berubah → animasi peleburan diputar ulang
  focus: string | null; // "in:0", "out:1", "fee", "mesin"
}

// ---------- Modul 2 Mahir: kurva eliptik (ILUSTRASI) ----------
export interface CurveView {
  kind: "curve";
  field: "mod" | "real"; // bidang kecil mod 17, atau bilangan real (intuisi)
  op: "add" | "mul";
  P: { x: number; y: number } | null; // null = O
  Q: { x: number; y: number } | null;
  k: number; // untuk k·G (hanya mod 17)
  step: number; // add: 0..3 (lihat ADD_STEPS); mul: indeks langkah double-and-add
}

// ---------- Modul 2 Expert: brankas multisig dan penggabungan kunci (Schnorr/Taproot) ----------
export type VaultWho = "Alice" | "Bob" | "Carol";
export interface VaultKeyView {
  who: VaultWho;
  glyph: string; // SHA-256 kunci PUBLIK (untuk glif). Tidak pernah kunci privat.
  scriptIndex: number; // urutan kunci di witnessScript (BIP67)
  signed: boolean;
  valid: boolean | null;
  inCombined: boolean;
  used: boolean; // tanda tangannya dipakai di witness final
}
export interface VaultTapView {
  withTree: boolean;
  glyphP: string;
  glyphQ: string;
  ok: boolean; // jalur yang dipilih terverifikasi
}
export interface VaultView {
  kind: "vault";
  mode: "multisig" | "taproot";
  m: number;
  stage: "kosong" | "dibuat" | "diperbarui" | "digabung" | "final";
  tampered: boolean;
  keys: VaultKeyView[];
  tap: VaultTapView | null;
  path: "kunci" | "skrip";
}

// ---------- Modul 3 Mahir: perjalanan transaksi mempool → blok (SIMULASI) ----------
export interface MempoolTxView {
  id: string;
  rate: number; // fee rate transaksi itu sendiri (sat/vB)
  eff: number; // fee rate unit yang ditambang (paket CPFP = fee rate paket)
  kind: "lain" | "anda" | "anak";
  parent: string | null;
  proj: number; // blok proyeksi (0 = berikutnya), −1 = di luar proyeksi
}
export interface MempoolView {
  kind: "mempool";
  txs: MempoolTxView[];
  thresholds: number[]; // fee rate minimum tiap blok proyeksi
  chain: { height: number; n: number; yours: boolean }[]; // potongan rantai yang digambar (bawah → atas)
  yoursHeight: number | null;
  lastMined: { height: number; ids: string[] } | null;
  replaced: { id: string; rate: number } | null; // transaksi Anda yang baru saja diganti (RBF)
  evicted: string[];
}

// ---------- Modul 3 Expert: PSBT sebagai dokumen yang berpindah antar penanda tangan ----------
export type StudioStageView = "kosong" | "kunci" | "tersusun" | "digabung" | "final" | "tersiar";
export interface StudioSignerView {
  n: number; // 1..3
  glyph: string; // SHA-256 kunci PUBLIK
  scriptIndex: number;
  signed: boolean;
  inCombined: boolean;
  used: boolean;
}
export interface StudioView {
  kind: "studio";
  m: number;
  stage: StudioStageView;
  signers: StudioSignerView[];
  combinedValid: boolean | null;
  mode: "sim" | "node";
  canReview: boolean; // gerbang siaran terbuka (tanpa langkah modal); selalu false di mode simulasi
}

// ---------- Modul 3 Pemula: koin UTXO ----------
export interface CoinItem {
  id: string; // "<txid>:<vout>"
  value: number; // satoshi
  confirmations: number;
  txid: string; // 64 hex, publik (untuk glif)
}
export interface CoinView {
  kind: "coins";
  mode: "pisah" | "tumpuk" | "bayar";
  coins: CoinItem[];
  focus: string | null;
  picked: string[]; // koin yang dibayarkan (mode bayar)
  plan: { payment: number; change: number; fee: number } | null; // null = belum sah (mis. dana kurang)
}

// ---------- Modul 1 Mahir: jaringan, fork, reorg, halving (SIMULASI + data konsensus nyata) ----------
export interface NetNodeView { id: string; label: string; miner: boolean; tip: string; height: number; mempool: string[]; splitSide: boolean }
/** status menurut Node Anda: di rantai aktifnya, stale (diterima tetapi kalah), atau belum sampai (masih menyebar). */
export interface NetBlockView { id: string; parent: string | null; height: number; miner: "A" | "B" | "genesis"; lane: number; active: boolean; status: "aktif" | "stale" | "belum-sampai"; holders: number; ntx: number }
export interface NetWaveView { from: string; to: string; id: string; sent: number; at: number; miner: "A" | "B" | "genesis" }
export interface NetReorgView { key: string; node: string; disconnected: string[]; connected: string[]; returned: string[] }
export interface HalvingEraView { era: number; start: number; subsidyBtc: number; cumulativePct: number }
export interface NetView {
  kind: "net";
  mode: "jaringan" | "halving";
  tick: number;
  stepMs: number;
  nodes: NetNodeView[];
  blocks: NetBlockView[]; // jendela tinggi terakhir, sudah diberi jalur (lane 0 = rantai aktif Node Anda)
  waves: NetWaveView[];
  reorg: NetReorgView | null; // reorg terakhir di Node Anda (untuk animasi)
  halving: { height: number; eras: HalvingEraView[] };
}

// ---------- Modul 1 Expert: jaringan jujur vs penyerang (SIMULASI) ----------
/** lane: 0 = rantai utama; +1 = cabang jujur yang bersaing; −1 = cabang penyerang; ±2 = yatim (jujur di atas, penyerang di bawah). */
export interface AtkBlockView { id: string; owner: "jujur" | "penyerang" | "awal"; height: number; lane: number; status: "utama" | "rahasia" | "publik" | "yatim"; tx: "tx-bayar" | "tx-balik" | null }
export interface AtkBarView { key: string; label: string; short: string; pct: number; tone: "danger" | "orange" | "cyan" }
export interface AttackView {
  kind: "attack";
  scenario: "double" | "selfish";
  step: number;
  share: number; // porsi hashrate penyerang (0..1)
  blocks: AtkBlockView[];
  /** Double spend: blok jujur yang memuat tx-bayar, konfirmasinya, dan apakah barang sudah dikirim. */
  merchant: { block: string | null; conf: number; z: number; delivered: boolean; voided: boolean } | null;
  outcome: "menang" | "gagal" | null;
  tie: boolean;
  bars: AtkBarView[];
  fairPct: number | null; // garis porsi adil (selfish: = hashrate pool)
  eventKey: string; // berubah saat cabang diselesaikan (rilis, reorg, yatim) → animasi
}

// ---------- Modul 4 Pemula: koin DCA yang terkumpul per periode (SIMULASI atas data harga) ----------
/** Satu kolom = satu rentang kalender (bulan, kuartal, semester, atau tahun). btc = jumlah BTC yang dibeli di kolom itu. */
export interface DcaColView { key: string; label: string; short: string; start: number; count: number; usd: number; btc: number; minPrice: number; maxPrice: number }
export interface DcaView {
  kind: "dca";
  /** Berubah bila deret koin berubah (rentang, interval, nominal, sumber data) → susun ulang tumpukan. */
  dataKey: string;
  cols: DcaColView[];
  /** Satu entri per pembelian, urut waktu: kolom tujuan dan BTC yang didapat. */
  coins: { col: number; btc: number }[];
  /** Jumlah pembelian yang sudah "dijatuhkan" (pemutaran). */
  shown: number;
  /** Kolom terbesar (BTC): tinggi tumpukan dinormalkan terhadap ini, linear. */
  maxColBtc: number;
  illustration: boolean;
}

// ---------- Modul 4 Menengah: DCA vs lump sum sebagai dua jalur cahaya (SIMULASI atas data harga) ----------
export interface RaceView {
  kind: "race";
  /** Berubah bila deret berubah → bangun ulang geometri jalur (sekali per data). */
  dataKey: string;
  /** Deret yang sudah dicuplik (≤ 600 titik, titik pertama dan terakhir selalu ada), urut waktu. */
  t: number[];
  dca: number[];
  lump: number[];
  invested: number[]; // setoran DCA kumulatif
  total: number; // total uang (= setoran lump sum)
  /** Skala bersama kedua jalur: nilai tertinggi (nilai atau setoran) di kedua deret. Tinggi jalur linear terhadap ini. */
  maxV: number;
  /** Indeks cuplikan terakhir yang sudah "dilalui" cahaya (pemutaran). */
  head: number;
  illustration: boolean;
}
