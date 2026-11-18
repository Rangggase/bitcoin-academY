// Data CONTOH untuk belajar tanpa internet atau backend. SIMULASI: txid dan nilai dibuat-buat, bukan data jaringan.
import type { AddressData } from "./utxo";

export const SAMPLE_ADDRESS = "tb1qsimulasi0000000000000000000000000000";

const id = (n: number) => n.toString(16).padStart(2, "0").repeat(32);

export function sampleAddressData(network = "signet", label = "Signet (BIP325)"): AddressData {
  const tip = 100_000;
  return {
    network, network_label: label, address: SAMPLE_ADDRESS, kind: "P2WPKH", explorer_url: null, tip_height: tip,
    balance: { confirmed: 62_000, unconfirmed: 8_000 },
    stats: { tx_count: 4, received_total: 120_000, spent_total: 50_000 },
    utxos: [
      { txid: id(0xa1), vout: 0, value: 50_000, confirmed: true, block_height: tip - 20, confirmations: 21 },
      { txid: id(0xb2), vout: 1, value: 8_000, confirmed: false, block_height: null, confirmations: 0 },
      { txid: id(0xc3), vout: 0, value: 12_000, confirmed: true, block_height: tip, confirmations: 1 },
    ].sort((a, b) => b.value - a.value),
    history: [
      { txid: id(0xb2), net: 8_000, fee: 140, confirmed: false, block_height: null, block_time: null, confirmations: 0 },
      { txid: id(0xc3), net: 12_000, fee: 150, confirmed: true, block_height: tip, block_time: 1_700_000_600, confirmations: 1 },
      { txid: id(0xd4), net: -50_000, fee: 200, confirmed: true, block_height: tip - 10, block_time: 1_700_000_000, confirmations: 11 },
      { txid: id(0xa1), net: 100_000, fee: 120, confirmed: true, block_height: tip - 20, block_time: 1_699_999_000, confirmations: 21 },
    ],
    history_truncated: false,
    fetched_at: "SIMULASI",
    simulated: true,
  };
}
