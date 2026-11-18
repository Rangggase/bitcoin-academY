// Tampilan transaksi mentah berwarna dengan penjelasan tiap field. Hanya data publik; tidak mengimpor kode kunci.
import { hexToBytes } from "@noble/hashes/utils.js";
import { type Group, type Segment, annotateTx } from "../core/txannotate";
import { sizes, parseTx, txid as txidOf, wtxid as wtxidOf } from "../core/tx";
import { behind, h } from "./dom";

export const GROUP_LABEL: Record<Group, string> = {
  version: "Versi", marker: "Marker/flag SegWit", count: "Jumlah (input/output)", input: "Input", output: "Output", witness: "Witness (tanda tangan)", locktime: "Locktime",
};

export interface TxSummary {
  txid: string;
  wtxid: string;
  size: number;
  vsize: number;
  weight: number;
  inputs: number;
  outputs: number;
}

export function txSummary(hex: string): TxSummary {
  const { tx } = parseTx(hexToBytes(hex.trim()));
  const s = sizes(tx);
  return { txid: txidOf(tx), wtxid: wtxidOf(tx), size: s.total, vsize: s.vsize, weight: s.weight, inputs: tx.inputs.length, outputs: tx.outputs.length };
}

/** Hex berwarna per field + legenda + tabel penjelasan. Melempar bila hex tidak valid. */
export function annotatedView(hex: string): HTMLElement {
  const segs: Segment[] = annotateTx(hexToBytes(hex.trim()));
  const present = [...new Set(segs.map((s) => s.group))];
  return h("div", { class: "txview" },
    h("div", { class: "legend", "aria-label": "Legenda warna" }, ...present.map((g) => h("span", { class: `lg seg-${g}` }, GROUP_LABEL[g]))),
    h("p", { class: "hexblock", "aria-label": "Hex transaksi berwarna" }, ...segs.map((s) => h("span", { class: `seg seg-${s.group}`, title: `${s.label}: ${s.note}` }, s.hex))),
    behind("penjelasan tiap field (byte demi byte)",
      h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Field", "Hex", "Arti"].map((x) => h("th", {}, x)))),
        h("tbody", {}, ...segs.map((s) => h("tr", {}, h("td", {}, h("span", { class: `lg seg-${s.group}` }, s.label)), h("td", {}, h("code", { class: "hex" }, s.hex.length > 72 ? `${s.hex.slice(0, 64)}…(${s.hex.length / 2} byte)` : s.hex)), h("td", {}, s.note))))))));
}
