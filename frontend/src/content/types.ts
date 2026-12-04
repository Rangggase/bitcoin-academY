import type { LevelId, ModuleId } from "../progress/store";

export interface QuizQuestion {
  id: string;
  q: string;
  options: string[];
  answer: number; // indeks opsi benar
  why: string; // penjelasan, ditampilkan setelah menjawab
}

export interface Source {
  label: string;
  url: string;
}

export interface Section {
  id: string;
  title: string;
  /** HTML statis tepercaya (ditulis di repo, bukan dari pengguna). */
  html: string;
  /** Widget interaktif yang ditempel setelah teks. */
  widget?: "hash" | "block" | "wallet" | "mnemonic-lab" | "pow" | "target" | "merkle" | "chain" | "hd" | "watch" | "curve" | "ecdsa" | "nonce" | "encoding" | "passphrase" | "multisig-psbt" | "schnorr" | "taproot" | "descriptor" | "utxoplay" | "addresswatch" | "txdecoder" | "txbuilder" | "txsize" | "feemarket" | "coinselect" | "rbfcpfp" | "txstatus" | "msstudio" | "sighashlab" | "nodelab" | "stalesim" | "forkrace" | "attack51" | "retarget" | "halving" | "selfish" | "dust" | "throughput" | "channel" | "pricechart" | "dca" | "pipeline" | "liveprice" | "fxchart" | "compare" | "returns" | "risk" | "correlation" | "backtest" | "costs" | "montecarlo" | "sensitivity" | "overfit" | "onchain";
  /** Isi panel "Lihat di balik layar" (HTML statis tepercaya). */
  behindTheScenes?: string;
}

export interface LevelContent {
  module: ModuleId;
  level: LevelId;
  title: string;
  intro: string;
  sections: Section[];
  exercises: { id: string; text: string }[];
  checklist: { id: string; text: string }[]; // "Saya sudah bisa menjelaskan..."
  quiz: QuizQuestion[];
  sources: Source[];
}

export interface ModuleMeta {
  id: ModuleId;
  title: string;
  goal: string;
}

export interface GlossaryEntry {
  term: string;
  definition: string;
}

/** Bagian ringan konten level untuk landing, peta, dan palet perintah (dihasilkan: `npm run content-meta`). */
export interface LevelMeta {
  module: ModuleId;
  level: LevelId;
  title: string;
  checklistIds: readonly string[];
  exerciseIds: readonly string[];
}
