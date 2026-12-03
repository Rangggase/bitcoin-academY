// Klien HTTP ke backend lokal (/api). Hanya data publik: jaringan dan alamat. TIDAK PERNAH mengirim kunci atau seed.
import type { AddressData } from "../core/utxo";

export interface FaucetInfo {
  name: string;
  url: string;
  note: string;
}
export interface NetworkInfo {
  label: string;
  address_hrp: string;
  explorer_web: string | null;
  has_explorer: boolean;
  faucets: FaucetInfo[];
  note: string;
}
export interface AppConfig {
  network: string;
  checked_on: string;
  networks: Record<string, NetworkInfo>;
  mainnet_allowed: false;
  broadcast_enabled: boolean;
  broadcast_confirm_word: string;
}

export interface RejectDetail {
  reason: string;
  explanation: string;
  node_message: string;
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: RejectDetail) {
    super(message);
  }
}

type Fetch = typeof fetch;

async function getJson<T>(url: string, f: Fetch, timeoutMs = 25000, init: RequestInit = {}): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await f(url, { ...init, signal: ctl.signal, headers: { Accept: "application/json", ...(init.headers as Record<string, string> | undefined) } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new ApiError(504, "Permintaan terlalu lama (timeout). Coba lagi.");
    throw new ApiError(0, "Backend tidak terjangkau. Pastikan backend FastAPI berjalan (lihat README) lalu coba lagi.");
  } finally {
    clearTimeout(timer);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* badan bukan JSON */
  }
  if (!res.ok) {
    const raw = body && typeof body === "object" && "detail" in body ? (body as { detail: unknown }).detail : "";
    if (raw && typeof raw === "object" && "explanation" in raw) {
      const d = raw as RejectDetail;
      throw new ApiError(res.status, d.explanation, d);
    }
    const detail = typeof raw === "string" ? raw : "";
    const fallback: Record<number, string> = { 429: "Explorer membatasi permintaan. Tunggu sebentar.", 500: "Backend bermasalah. Pastikan backend FastAPI berjalan (lihat README).", 502: "Backend atau explorer sedang bermasalah (proxy tidak mendapat jawaban). Pastikan backend FastAPI berjalan.", 504: "Explorer tidak menjawab tepat waktu." };
    throw new ApiError(res.status, detail || fallback[res.status] || `Kesalahan HTTP ${res.status}.`);
  }
  if (body === null) throw new ApiError(502, "Respons backend bukan JSON.");
  return body as T;
}

export const fetchConfig = (f: Fetch = fetch): Promise<AppConfig> => getJson<AppConfig>("/api/config", f);

/** Alamat dan nama jaringan dikodekan di URL; keduanya publik. Kunci tidak pernah lewat sini. */
export const fetchAddress = (address: string, network: string, f: Fetch = fetch): Promise<AddressData> =>
  getJson<AddressData>(`/api/address/${encodeURIComponent(address)}?network=${encodeURIComponent(network)}`, f);

export interface BroadcastRequest {
  network: string;
  hex: string;
  txid: string;
  confirm: string;
}
export interface BroadcastResult {
  network: string;
  network_label: string;
  txid: string;
  explorer_url: string | null;
}

/** Mengirim transaksi YANG SUDAH DITANDATANGANI (hex publik). Hanya dipanggil setelah konfirmasi eksplisit pengguna di UI. */
export const broadcastTx = (req: BroadcastRequest, f: Fetch = fetch): Promise<BroadcastResult> =>
  getJson<BroadcastResult>("/api/broadcast", f, 30000, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) });

export interface MempoolBlockInfo {
  n_tx: number;
  vsize: number;
  total_fees: number;
  fee_min: number;
  fee_max: number;
  fee_range: number[];
}
export interface FeesData {
  network: string;
  network_label: string;
  recommended: { fastest: number; half_hour: number; hour: number; economy: number; minimum: number };
  recommended_source: string;
  mempool_blocks: MempoolBlockInfo[];
  estimates_by_target: Record<string, number>;
  fetched_at: string;
  simulated?: boolean;
}
export const fetchFees = (network: string, f: Fetch = fetch): Promise<FeesData> => getJson<FeesData>(`/api/fees?network=${encodeURIComponent(network)}`, f);

export interface TxStatus {
  network: string;
  network_label: string;
  explorer_url: string | null;
  txid: string;
  confirmed: boolean;
  block_height: number | null;
  block_time: number | null;
  confirmations: number;
  tip_height: number;
  size: number;
  weight: number;
  vsize: number;
  fee: number | null;
  fee_rate: number | null;
  rbf_signaled: boolean;
  n_in: number;
  n_out: number;
  inputs: { txid: string; vout: number; value: number | null; sequence: number }[];
  outputs: { address: string | null; value: number; type: string | null }[];
  package: { ancestors: number; descendants: number; effective_fee_per_vsize: number | null } | null;
}
/** Status transaksi (baca-saja): hanya txid dan jaringan yang dikirim. */
export const fetchTxStatus = (txid: string, network: string, f: Fetch = fetch): Promise<TxStatus> =>
  getJson<TxStatus>(`/api/tx/${encodeURIComponent(txid)}?network=${encodeURIComponent(network)}`, f);

// ---------- Node regtest lokal (opsional, Modul 3 Expert). Hanya data publik: alamat, hex bertanda tangan, tinggi blok. ----------
export interface TxProof {
  network: string;
  network_label: string;
  explorer_url: string | null;
  txid: string;
  block_hash: string;
  block_height: number;
  header_hex: string;
  merkle: string[];
  pos: number;
}
/** Header blok + bukti Merkle untuk transaksi terkonfirmasi (baca-saja; Capstone). */
export const fetchTxProof = (txid: string, network: string, f: Fetch = fetch): Promise<TxProof> =>
  getJson<TxProof>(`/api/tx/${encodeURIComponent(txid)}/proof?network=${encodeURIComponent(network)}`, f);

export interface NodeStatus { chain: string; blocks: number; headers: number | null; bestblockhash: string }
export interface NodeCoin { txid: string; vout: number; value: number; height: number | null; coinbase: boolean }
export interface NodeBlock { height: number; hash: string; header_hex: string; txids: string[]; merkleroot: string }

const jsonPost = { method: "POST", headers: { "Content-Type": "application/json" } };
export const nodeStatus = (f: Fetch = fetch): Promise<NodeStatus> => getJson<NodeStatus>("/api/node/status", f);
export const nodeBlock = (height: number, f: Fetch = fetch): Promise<NodeBlock> => getJson<NodeBlock>(`/api/node/block/${height}`, f);
export const nodeUtxos = (address: string, f: Fetch = fetch): Promise<{ address: string; tip: number | null; coins: NodeCoin[]; total: number }> =>
  getJson(`/api/node/utxos/${encodeURIComponent(address)}`, f, 60000);
export const nodeMine = (req: { address: string; blocks: number; confirm: string }, f: Fetch = fetch): Promise<{ mined: number; last: string | null }> =>
  getJson("/api/node/mine", f, 120000, { ...jsonPost, body: JSON.stringify(req) });
/** Siarkan ke node regtest LOKAL. Hanya dipanggil setelah konfirmasi eksplisit pengguna di UI. */
export const nodeBroadcastTx = (req: { hex: string; txid: string; confirm: string }, f: Fetch = fetch): Promise<{ txid: string; network: string }> =>
  getJson("/api/node/broadcast", f, 30000, { ...jsonPost, body: JSON.stringify(req) });

// ---------- Blok terbaru jaringan uji (baca-saja), untuk visual rantai blok ----------
export interface RecentBlocks {
  network: string;
  network_label: string;
  tip_height: number | null;
  blocks: { hash: string; height: number; version: number; prev_hash: string; merkle_root: string; time: number; bits: number; nonce: number; tx_count: number; size: number; weight: number }[];
}
export const fetchRecentBlocks = (network: string, f: Fetch = fetch): Promise<RecentBlocks> =>
  getJson<RecentBlocks>(`/api/blocks/recent?network=${encodeURIComponent(network)}`, f, 20000);

// ---------- Modul 4: histori harga (data pasar publik, bukan data pengguna) ----------
export type PriceRange = "1y" | "3y" | "5y" | "max";
export interface PriceHistory {
  range: PriceRange;
  currency: "USD";
  source: string;
  source_label: string;
  source_web: string;
  fallback_used: boolean;
  truncated: boolean;
  stale: boolean;
  stale_reason?: string;
  cached?: boolean;
  age_s?: number | null;
  ttl_s?: number;
  stored_at?: string;
  fetched_at: string;
  attempts: { source: string; ok: boolean; error: string | null }[];
  resolution_note: string;
  points: [number, number][];
}

export const fetchPriceHistory = (range: PriceRange, f: Fetch = fetch): Promise<PriceHistory> =>
  getJson<PriceHistory>(`/api/price/history?range=${encodeURIComponent(range)}`, f);

// ---------- Modul 4 Menengah: kurs, harga terkini, keadaan pipeline ----------
export type FxHistory = Omit<PriceHistory, "currency"> & { pair: "USD/IDR" };
export const fetchFxHistory = (range: PriceRange, f: Fetch = fetch): Promise<FxHistory> =>
  getJson<FxHistory>(`/api/fx/history?range=${encodeURIComponent(range)}`, f);

export interface LatestPrice {
  source: string;
  source_label: string;
  source_web: string;
  usd: number;
  idr: number | null;
  idr_source: string | null;
  idr_note: string;
  source_time: number | null; // waktu harga menurut sumber (detik unix)
  fetched_at: string; // waktu backend mengambil dari sumber
  fallback_used: boolean;
  attempts: { source: string; ok: boolean; error: string | null }[];
  stale: boolean;
  stale_reason?: string;
  cached: boolean;
  age_s: number | null;
  ttl_s: number;
}
export const fetchLatestPrice = (f: Fetch = fetch): Promise<LatestPrice> => getJson<LatestPrice>("/api/price/latest", f);

export interface PipelineState {
  cache: { key: string; age_s: number; ttl_s: number }[];
  db: {
    file: string;
    bytes: number;
    series: { kind: string; source: string; rows: number; first_day: number; last_day: number; updated_at: number }[];
    ticks: { rows: number; first_at: number | null; last_at: number | null };
    log_rows: number;
  };
  log: { at: number; endpoint: string; outcome: "cache" | "upstream" | "fallback" | "sqlite" | "error"; source: string | null; detail: string | null; ms: number | null }[];
  ticks: { at: number; source: string; usd: number; idr: number | null; idr_source: string | null; source_time: number | null }[];
  ttl: Record<string, number>;
}
export const fetchPipeline = (f: Fetch = fetch): Promise<PipelineState> => getJson<PipelineState>("/api/price/pipeline", f);

// ---------- Modul 4 Mahir: harga emas (pembanding korelasi) ----------
export type GoldHistory = Omit<PriceHistory, "currency"> & { pair: "XAU/USD"; unit: string };
export const fetchGoldHistory = (range: PriceRange, f: Fetch = fetch): Promise<GoldHistory> =>
  getJson<GoldHistory>(`/api/market/gold?range=${encodeURIComponent(range)}`, f);

// ---------- Modul 4 Expert: statistik penambangan publik jaringan utama (baca-saja) ----------
export interface OnchainMining extends Omit<PriceHistory, "currency" | "points" | "range"> {
  network: string;
  hashrate: [number, number][]; // [hari, H/s]
  difficulty: [number, number | null, number, number][]; // [waktu, tinggi, difficulty, rasio penyesuaian]
  fees: [number, number | null, number][]; // [hari, rata-rata tinggi blok, rata-rata fee per blok (sat)]
  current: { hashrate: number; difficulty: number } | null;
  units: { hashrate: string; fees: string };
}
export const fetchOnchainMining = (f: Fetch = fetch): Promise<OnchainMining> => getJson<OnchainMining>("/api/onchain/mining", f, 20000);
