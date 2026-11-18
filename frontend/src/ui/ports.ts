// "Port" antara widget yang memegang kunci dan dunia jaringan. Widget kunci TIDAK mengimpor kode jaringan;
// ia hanya menerima fungsi-fungsi ini dari akar komposisi (pages.ts) dan hanya mengirim DATA PUBLIK (alamat, hex transaksi bertanda tangan).
export interface PortCoin {
  txid: string;
  vout: number;
  value: number;
  confirmed: boolean;
  confirmations: number;
}
export interface PortNetwork {
  label: string;
  address_hrp: string;
  explorer_web: string | null;
  has_explorer: boolean;
}
export interface PortConfig {
  network: string;
  networks: Record<string, PortNetwork>;
  broadcast_enabled: boolean;
  broadcast_confirm_word: string;
}
export interface PortReject {
  reason: string;
  explanation: string;
  node_message: string;
}
export class PortError extends Error {
  constructor(message: string, public detail?: PortReject) {
    super(message);
  }
}
export interface WalletPorts {
  loadConfig(): Promise<PortConfig>;
  loadCoins(address: string, network: string): Promise<{ coins: PortCoin[]; tip: number; explorerUrl: string | null }>;
  broadcast(req: { network: string; hex: string; txid: string; confirm: string }): Promise<{ txid: string; explorerUrl: string | null }>;
}
