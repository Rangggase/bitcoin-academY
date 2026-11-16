import { bitDifference, GENESIS_PREV, hashText, simpleBlockHash } from "../core/hashdemo";
import { behind, h } from "./dom";

const row = (label: string, value: string) =>
  h("tr", {}, h("th", { scope: "row" }, label), h("td", {}, h("code", { class: "hex" }, value)));

/** Demo hash: dua masukan, tampilkan byte, hash, dan jumlah bit yang berbeda. */
export function hashWidget(): HTMLElement {
  const a = h("input", { type: "text", id: "hash-a", value: "Bitcoin", autocomplete: "off", spellcheck: false });
  const b = h("input", { type: "text", id: "hash-b", value: "bitcoin", autocomplete: "off", spellcheck: false });
  const out = h("div", { "aria-live": "polite" });

  const render = () => {
    const ta = hashText(a.value);
    const tb = hashText(b.value);
    const diff = bitDifference(ta.hashHex, tb.hashHex);
    const same = a.value === b.value;
    out.replaceChildren(
      h(
        "p",
        { class: same ? "note" : "result" },
        same
          ? "Kedua teks sama, jadi hash-nya identik (deterministik). Ubah salah satu huruf."
          : `Hash berbeda di ${diff} dari 256 bit (${((diff / 256) * 100).toFixed(1)}%). Harapan acak ≈ 128 bit.`,
      ),
      h("table", { class: "kv" }, h("tbody", {}, row("Hash A", ta.hashHex), row("Hash B", tb.hashHex))),
      behind(
        "nilai antara",
        h(
          "table",
          { class: "kv" },
          h(
            "tbody",
            {},
            row("Byte A (UTF-8, hex)", ta.inputBytesHex || "(kosong)"),
            row("Panjang A", `${ta.byteLength} byte`),
            row("Byte B (UTF-8, hex)", tb.inputBytesHex || "(kosong)"),
            row("Panjang B", `${tb.byteLength} byte`),
          ),
        ),
        h("p", { class: "note" }, "SHA-256 dihitung atas byte di atas, bukan atas huruf. Keluarannya selalu 32 byte (64 karakter hex)."),
      ),
    );
  };
  a.addEventListener("input", render);
  b.addEventListener("input", render);
  render();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Demo hash SHA-256" },
    h("div", { class: "grid2" }, h("label", { for: "hash-a" }, "Teks A", a), h("label", { for: "hash-b" }, "Teks B", b)),
    out,
  );
}

/** Demo blok sederhana: ubah data, lihat hash, dan efek ke blok berikutnya. */
export function blockWidget(): HTMLElement {
  const data = h("input", { type: "text", id: "blk-data", value: "Alice kirim 1 ke Bob", autocomplete: "off" });
  const out = h("div", { "aria-live": "polite" });
  const original = simpleBlockHash({ index: 1, data: "Alice kirim 1 ke Bob", prevHash: GENESIS_PREV }).hashHex;

  const render = () => {
    const t1 = simpleBlockHash({ index: 1, data: data.value, prevHash: GENESIS_PREV });
    const t2 = simpleBlockHash({ index: 2, data: "Bob kirim 0,5 ke Carol", prevHash: original });
    const broken = t1.hashHex !== original;
    out.replaceChildren(
      h("table", { class: "kv" }, h("tbody", {}, row("Hash blok #1 (sekarang)", t1.hashHex), row("Hash blok #1 (asli)", original))),
      h(
        "p",
        { class: broken ? "result bad" : "result ok" },
        broken
          ? "Hash blok #1 berubah, tetapi blok #2 masih menyimpan hash ASLI blok #1, jadi sambungan antarblok putus. Rantai terdeteksi rusak."
          : "Data sama dengan aslinya: sambungan ke blok #2 masih cocok.",
      ),
      behind(
        "teks yang di-hash",
        h("table", { class: "kv" }, h("tbody", {}, row("Teks blok #1", `1|${data.value}|${GENESIS_PREV.slice(0, 8)}…`), row("Teks blok #2", `2|Bob kirim 0,5 ke Carol|${original.slice(0, 8)}…`), row("Hash blok #2", t2.hashHex))),
        h("p", { class: "note" }, "Penyederhanaan edukatif: blok Bitcoin asli adalah header biner 80 byte yang di-hash dua kali."),
      ),
    );
  };
  data.addEventListener("input", render);
  render();
  return h("div", { class: "widget", role: "group", "aria-label": "Demo blok sederhana" }, h("label", { for: "blk-data" }, "Data blok #1", data), out);
}
