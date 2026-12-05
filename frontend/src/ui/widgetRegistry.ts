// Pemetaan id widget → pembangun widget Materi, beserta semua modul widget. Dimuat malas oleh levelPages.ts SETELAH
// halaman level tampil (widget memang dibangun setelah gambar pertama), sehingga teks pelajaran dan visual level tidak
// menunggu kode widget diunduh.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import type { CapstoneStore } from "../progress/store";
import type { LevelContent } from "../content/types";
import { coinSelectWidget, feeMarketWidget, txSizeWidget, txStatusWidget } from "./feeWidgets";
import { rbfCpfpLabWidget } from "./txLabWidgets";
import { multisigStudioWidget } from "./msStudioWidgets";
import { nodeWidget } from "./nodeWidgets";
import { sighashLabWidget } from "./sighashWidgets";
import { journeyPorts, nodePorts, walletPorts } from "./portsImpl";
import { capstoneWidget } from "./capstoneWidgets";
import { txBuilderWidget } from "./txBuilderWidgets";
import { addressWatchWidget, txDecoderWidget, utxoPlayWidget } from "./txWidgets";
import { descriptorWidget, multisigPsbtWidget, schnorrWidget, taprootWidget } from "./expertWidgets";
import { curveWidget, ecdsaWidget, nonceWidget } from "./ecWidgets";
import { encodingWidget, passphraseWidget } from "./encWidgets";
import { hdExplorerWidget, watchOnlyWidget } from "./hdWidgets";
import { chainWidget, merkleWidget, powWidget, targetWidget } from "./chainWidgets";
import { compareWidget, fxChartWidget, livePriceWidget, pipelineWidget } from "./marketWidgets";
import { backtestWidget, correlationWidget, costsWidget, returnsWidget, riskWidget } from "./riskWidgets";
import { monteCarloWidget, onchainWidget, overfitWidget, sensitivityWidget } from "./scenarioWidgets";
import { dcaWidget, priceChartWidget } from "./priceWidgets";
import { channelWidget, dustWidget, selfishWidget, throughputWidget } from "./securityWidgets";
import { attackWidget, forkRaceWidget, halvingWidget, retargetWidget, staleSimWidget } from "./consensusWidgets";
import { walletFlowWidget, mnemonicLabWidget } from "./walletWidgets";
import { blockWidget, hashWidget } from "./widgets";

export function widgetEl(s: LevelContent["sections"][number]): HTMLElement | null {
  return (
    s.widget === "hash" ? hashWidget() : s.widget === "block" ? blockWidget() : s.widget === "wallet" ? walletFlowWidget() : s.widget === "mnemonic-lab" ? mnemonicLabWidget() : s.widget === "pow" ? powWidget() : s.widget === "target" ? targetWidget() : s.widget === "merkle" ? merkleWidget() : s.widget === "chain" ? chainWidget() : s.widget === "hd" ? hdExplorerWidget() : s.widget === "watch" ? watchOnlyWidget() : s.widget === "curve" ? curveWidget() : s.widget === "ecdsa" ? ecdsaWidget() : s.widget === "nonce" ? nonceWidget() : s.widget === "encoding" ? encodingWidget() : s.widget === "passphrase" ? passphraseWidget() : s.widget === "multisig-psbt" ? multisigPsbtWidget() : s.widget === "schnorr" ? schnorrWidget() : s.widget === "taproot" ? taprootWidget() : s.widget === "descriptor" ? descriptorWidget() : s.widget === "utxoplay" ? utxoPlayWidget() : s.widget === "addresswatch" ? addressWatchWidget() : s.widget === "txdecoder" ? txDecoderWidget() : s.widget === "txbuilder" ? txBuilderWidget(walletPorts) : s.widget === "txsize" ? txSizeWidget() : s.widget === "feemarket" ? feeMarketWidget() : s.widget === "coinselect" ? coinSelectWidget() : s.widget === "rbfcpfp" ? rbfCpfpLabWidget() : s.widget === "txstatus" ? txStatusWidget() : s.widget === "msstudio" ? multisigStudioWidget(walletPorts, nodePorts) : s.widget === "sighashlab" ? sighashLabWidget() : s.widget === "nodelab" ? nodeWidget(nodePorts) : s.widget === "stalesim" ? staleSimWidget() : s.widget === "forkrace" ? forkRaceWidget() : s.widget === "attack51" ? attackWidget() : s.widget === "retarget" ? retargetWidget() : s.widget === "halving" ? halvingWidget() : s.widget === "selfish" ? selfishWidget() : s.widget === "dust" ? dustWidget() : s.widget === "throughput" ? throughputWidget() : s.widget === "channel" ? channelWidget() : s.widget === "pricechart" ? priceChartWidget() : s.widget === "dca" ? dcaWidget() : s.widget === "pipeline" ? pipelineWidget() : s.widget === "liveprice" ? livePriceWidget() : s.widget === "fxchart" ? fxChartWidget() : s.widget === "compare" ? compareWidget() : s.widget === "returns" ? returnsWidget() : s.widget === "risk" ? riskWidget() : s.widget === "correlation" ? correlationWidget() : s.widget === "backtest" ? backtestWidget() : s.widget === "costs" ? costsWidget() : s.widget === "montecarlo" ? monteCarloWidget() : s.widget === "sensitivity" ? sensitivityWidget() : s.widget === "overfit" ? overfitWidget() : s.widget === "onchain" ? onchainWidget() : null
  );
}

/** Widget yang mengalikan titik secp256k1 (kunci publik, tanda tangan) saat dibuat. */
const SECP_WIDGETS = new Set(["curve", "ecdsa", "nonce", "multisig-psbt", "schnorr", "taproot", "descriptor", "rbfcpfp", "sighashlab", "msstudio", "txbuilder"]);
let secpWarm = false;

/**
 * Perkalian G pertama di halaman membangun tabel prakomputasi `@noble/curves` (terukur 31–47 ms di CPU 4×, sekali per
 * sesi). Sebelum widget pertama yang membutuhkannya, tabel dibangun di tugas sendiri agar tidak menumpuk dengan kerja
 * widget itu (bagian 19 tahap 5). Mengembalikan true bila tabel baru saja dibangun.
 */
export function warmSecpFor(s: LevelContent["sections"][number]): boolean {
  if (secpWarm || !s.widget || !SECP_WIDGETS.has(s.widget)) return false;
  secpWarm = true;
  secp256k1.Point.BASE.multiply(1n); // jalur yang sama dengan getPublicKey: perkalian waktu-konstan bertopeng
  return true;
}

/** Isi capstone (alur dompet → faucet → transaksi → bukti blok). */
export const capstoneBody = (cap: CapstoneStore): HTMLElement => capstoneWidget(journeyPorts, cap);
