// Akar komposisi: menghubungkan widget berkunci (yang tidak boleh mengimpor jaringan) ke klien /api.
// Hanya data publik yang melewati fungsi-fungsi ini: alamat, nama jaringan, dan hex transaksi yang SUDAH ditandatangani.
import { ApiError, broadcastTx, fetchAddress, fetchConfig, nodeBlock, nodeBroadcastTx, nodeMine, nodeStatus, nodeUtxos } from "../net/api";
import { type NodePorts, PortError, type WalletPorts } from "./ports";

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

export const nodePorts: NodePorts = {
  status: () => wrap(() => nodeStatus()),
  utxos: (address) => wrap(() => nodeUtxos(address)),
  mine: (req) => wrap(() => nodeMine(req)),
  block: (height) => wrap(() => nodeBlock(height)),
  broadcast: (req) => wrap(() => nodeBroadcastTx(req)),
};
