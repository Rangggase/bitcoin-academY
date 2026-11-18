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
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Fetch = typeof fetch;

async function getJson<T>(url: string, f: Fetch, timeoutMs = 25000): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await f(url, { signal: ctl.signal, headers: { Accept: "application/json" } });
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
    const detail = body && typeof body === "object" && "detail" in body ? String((body as { detail: unknown }).detail) : "";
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
