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

// Port Capstone "Perjalanan Sebuah Koin": dompet + faucet + fee + status + bukti blok. Tetap hanya data publik.
export interface JourneyConfig extends PortConfig {
  faucets: Record<string, { name: string; url: string; note: string }[]>;
}
export interface JourneyPorts {
  loadConfig(): Promise<JourneyConfig>;
  loadCoins: WalletPorts["loadCoins"];
  broadcast: WalletPorts["broadcast"];
  fees(network: string): Promise<{ hour: number; economy: number; minimum: number; source: string }>;
  txStatus(txid: string, network: string): Promise<{ confirmed: boolean; confirmations: number; blockHeight: number | null; explorerUrl: string | null }>;
  proof(txid: string, network: string): Promise<{ block_hash: string; block_height: number; header_hex: string; merkle: string[]; pos: number; explorerUrl: string | null }>;
}

// Port ke node regtest lokal (opsional). Sama seperti WalletPorts: hanya data publik.
export interface NodePorts {
  status(): Promise<{ chain: string; blocks: number; bestblockhash: string }>;
  utxos(address: string): Promise<{ tip: number | null; coins: { txid: string; vout: number; value: number; height: number | null; coinbase: boolean }[]; total: number }>;
  mine(req: { address: string; blocks: number; confirm: string }): Promise<{ mined: number; last: string | null }>;
  block(height: number): Promise<{ height: number; hash: string; header_hex: string; txids: string[]; merkleroot: string }>;
  broadcast(req: { hex: string; txid: string; confirm: string }): Promise<{ txid: string }>;
}
