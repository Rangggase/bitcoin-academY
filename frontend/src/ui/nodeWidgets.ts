// Widget node regtest lokal: status node dan verifikasi blok sendiri (header 80 byte, proof of work, akar Merkle).
// Tidak memegang kunci. Hanya membaca data publik lewat NodePorts.
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { buildMerkle } from "../core/merkle";
import { type Header, bitsToTarget, blockHash, meetsTarget } from "../core/pow";
import { behind, fill, h } from "./dom";
import { type NodePorts, PortError } from "./ports";

const rev = (b: Uint8Array) => bytesToHex(Uint8Array.from(b).reverse());
const le32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

export function parseHeader(hex: string): Header {
  const b = hexToBytes(hex);
  if (b.length !== 80) throw new Error("Header harus 80 byte.");
  return { version: le32(b, 0) | 0, prevHash: rev(b.slice(4, 36)), merkleRoot: rev(b.slice(36, 68)), time: le32(b, 68), bits: le32(b, 72), nonce: le32(b, 76) };
}

export interface BlockVerdict {
  hashOk: boolean;
  powOk: boolean;
  merkleOk: boolean;
  merkleHeaderOk: boolean;
  header: Header;
  computedHash: string;
  computedRoot: string;
}
export function verifyBlock(b: { hash: string; header_hex: string; txids: string[]; merkleroot: string }): BlockVerdict {
  const header = parseHeader(b.header_hex);
  const computedHash = blockHash(header);
  const computedRoot = buildMerkle(b.txids).root;
  return {
    header, computedHash, computedRoot,
    hashOk: computedHash === b.hash,
    powOk: meetsTarget(computedHash, bitsToTarget(header.bits)),
    merkleOk: computedRoot === b.merkleroot,
    merkleHeaderOk: computedRoot === header.merkleRoot,
  };
}

export function nodeWidget(ports: NodePorts): HTMLElement {
  const statusBox = h("div", { "aria-live": "polite" });
  const blockBox = h("div", { "aria-live": "polite" });
  const heightIn = h("input", { type: "number", id: "nd-height", min: "0", value: "1", inputmode: "numeric" }) as HTMLInputElement;
  const err = (e: unknown) => h("p", { class: "result bad", role: "alert" }, e instanceof PortError || e instanceof Error ? e.message : "Galat tak dikenal.");
  const mark = (ok: boolean) => (ok ? "✔ cocok" : "✘ TIDAK cocok");

  const btnStatus = h("button", { type: "button", id: "nd-status" }, "Periksa node");
  btnStatus.addEventListener("click", async () => {
    fill(statusBox, h("p", {}, "Menghubungi node lokal…"));
    try {
      const s = await ports.status();
      fill(statusBox, h("p", { class: "result ok" }, `Terhubung. Chain: ${s.chain}, tinggi blok: ${s.blocks}.`), h("p", {}, "Blok terbaik: ", h("code", { class: "hex" }, s.bestblockhash)));
      heightIn.value = String(s.blocks);
    } catch (e) {
      fill(statusBox, err(e), h("p", { class: "note" }, "Node belum berjalan? Lihat docs/regtest-windows.md untuk langkah menjalankan bitcoind -regtest."));
    }
  });

  const btnBlock = h("button", { type: "button", id: "nd-verify" }, "Ambil dan verifikasi blok");
  btnBlock.addEventListener("click", async () => {
    fill(blockBox, h("p", {}, "Mengambil blok…"));
    try {
      const b = await ports.block(Number(heightIn.value));
      const v = verifyBlock(b);
      fill(blockBox,
        h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", {}, "Hash dari node"), h("td", {}, h("code", { class: "hex" }, b.hash))),
          h("tr", {}, h("th", {}, "Hash hitung sendiri (SHA-256d header)"), h("td", {}, h("code", { class: "hex" }, v.computedHash), " ", h("b", { class: v.hashOk ? "ok" : "bad" }, mark(v.hashOk)))),
          h("tr", {}, h("th", {}, "Proof of work (hash ≤ target dari bits)"), h("td", {}, h("b", { class: v.powOk ? "ok" : "bad" }, v.powOk ? "✔ memenuhi target" : "✘ TIDAK memenuhi"), ` (bits 0x${v.header.bits.toString(16)}, regtest sengaja sangat mudah)`)),
          h("tr", {}, h("th", {}, `Akar Merkle dari ${b.txids.length} txid`), h("td", {}, h("code", { class: "hex" }, v.computedRoot), " ", h("b", { class: v.merkleOk && v.merkleHeaderOk ? "ok" : "bad" }, mark(v.merkleOk && v.merkleHeaderOk)))))),
        behind("header 80 byte", h("code", { class: "hex" }, b.header_hex),
          h("p", { class: "note" }, `versi ${v.header.version}, waktu ${v.header.time}, nonce ${v.header.nonce}, prev ${v.header.prevHash}`)));
    } catch (e) {
      fill(blockBox, err(e));
    }
  });

  return h("div", { class: "widget" }, h("h3", {}, "Node regtest lokal"),
    h("p", { class: "banner-inline" }, "Opsional. Butuh Bitcoin Core milik Anda sendiri berjalan dengan -regtest (jaringan pribadi, koin tak bernilai). Backend menolak chain selain regtest."),
    btnStatus, statusBox,
    h("label", {}, "Tinggi blok ", heightIn), " ", btnBlock, blockBox);
}
