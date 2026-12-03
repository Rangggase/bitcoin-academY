// Akar komposisi: menghubungkan widget berkunci (yang tidak boleh mengimpor jaringan) ke klien /api.
// Hanya data publik yang melewati fungsi-fungsi ini: alamat, nama jaringan, dan hex transaksi yang SUDAH ditandatangani.
import { ApiError, broadcastTx, fetchAddress, fetchConfig, fetchFees, fetchTxProof, fetchTxStatus, nodeBlock, nodeBroadcastTx, nodeMine, nodeStatus, nodeUtxos } from "../net/api";
import { type JourneyPorts, type NodePorts, PortError, type WalletPorts } from "./ports";

const wrap = async <T>(f: () => Promise<T>): Promise<T> => {
  try {
    return await f();
  } catch (e) {
    if (e instanceof ApiError) throw new PortError(e.message, e.detail);
    throw e;
  }
};

export const walletPorts: WalletPorts = {
  loadConfig: () => wrap(() => fetchConfig()),
  loadCoins: (address, network) =>
    wrap(async () => {
      const d = await fetchAddress(address, network);
      return { coins: d.utxos, tip: d.tip_height, explorerUrl: d.explorer_url };
    }),
  broadcast: (req) =>
    wrap(async () => {
      const r = await broadcastTx(req);
      return { txid: r.txid, explorerUrl: r.explorer_url };
    }),
};

export const journeyPorts: JourneyPorts = {
  loadConfig: () =>
    wrap(async () => {
      const c = await fetchConfig();
      return { ...c, faucets: Object.fromEntries(Object.entries(c.networks).map(([id, n]) => [id, n.faucets ?? []])) };
    }),
  loadCoins: walletPorts.loadCoins,
  broadcast: walletPorts.broadcast,
  fees: (network) =>
    wrap(async () => {
      const f = await fetchFees(network);
      return { hour: f.recommended.hour, economy: f.recommended.economy, minimum: f.recommended.minimum, source: f.recommended_source };
    }),
  txStatus: (txid, network) =>
    wrap(async () => {
      const s = await fetchTxStatus(txid, network);
      return { confirmed: s.confirmed, confirmations: s.confirmations, blockHeight: s.block_height, explorerUrl: s.explorer_url };
    }),
  proof: (txid, network) =>
    wrap(async () => {
      const p = await fetchTxProof(txid, network);
      return { block_hash: p.block_hash, block_height: p.block_height, header_hex: p.header_hex, merkle: p.merkle, pos: p.pos, explorerUrl: p.explorer_url };
    }),
};

export const nodePorts: NodePorts = {
  status: () => wrap(() => nodeStatus()),
  utxos: (address) => wrap(() => nodeUtxos(address)),
  mine: (req) => wrap(() => nodeMine(req)),
  block: (height) => wrap(() => nodeBlock(height)),
  broadcast: (req) => wrap(() => nodeBroadcastTx(req)),
};
