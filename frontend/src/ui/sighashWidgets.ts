// Widget lab sighash (BIP143). Simulasi murni: kunci acak sesaat di memori, koin tiruan, tanpa jaringan.
import { randomBytes } from "@noble/hashes/utils.js";
import { p2wpkh } from "../core/address";
import { pubKey } from "../core/bip32";
import { runSighashLabAsync } from "../core/sighashAsync";
import { HASH_TYPES, type LabResult, MUTATIONS } from "../core/sighashlab";
import { addressToScript } from "../core/txbuild";
import { behind, fill, h } from "./dom";

export function sighashLabWidget(): HTMLElement {
  const out = h("div", { "aria-live": "polite" });
  const run = h("button", { type: "button", id: "sh-run" }, "Jalankan lab dengan kunci acak baru");
  const status = h("p", { class: "note", role: "status" });
  // 48 verifikasi ECDSA berjalan di Web Worker (±0,5 dtk); hasil lama tetap tampil sampai hasil baru tiba.
  let seq = 0;
  const draw = () => {
    const my = ++seq;
    const dest = p2wpkh(pubKey(randomBytes(32)), "tb").address;
    const script = addressToScript(dest, "tb").script;
    run.disabled = true;
    out.setAttribute("aria-busy", "true");
    status.textContent = "Menandatangani dan memverifikasi 48 kombinasi…";
    runSighashLabAsync(script, script).then(
      (lab) => { if (my === seq) show(lab); },
      (e: Error) => { if (my === seq) status.textContent = `Lab gagal: ${e.message}`; },
    ).finally(() => { if (my === seq) { run.disabled = false; out.removeAttribute("aria-busy"); } });
  };
  const show = (lab: LabResult) => {
    status.textContent = "";
    const head = h("tr", {}, h("th", {}, "Jenis sighash"), ...MUTATIONS.map((m) => h("th", {}, m.label)));
    const rows = HASH_TYPES.map((t) =>
      h("tr", {}, h("th", { scope: "row" }, t.label, h("br"), h("small", {}, `mengunci: ${t.commits}`)),
        ...MUTATIONS.map((m) => {
          const stillValid = lab.matrix[t.id][m.id];
          return h("td", { class: stillValid ? "bad" : "ok", "data-hash": t.id, "data-mut": m.id, "data-valid": String(stillValid) }, stillValid ? "tetap valid ⚠" : "batal ✔");
        })));
    fill(out,
      h("p", {}, "Transaksi uji: 2 input, 2 output. Input 0 ditandatangani dengan tiap jenis sighash, lalu transaksi diubah. ",
        h("b", {}, "“batal ✔”"), " = tanda tangan tidak lagi cocok (perubahan itu terkunci). ", h("b", {}, "“tetap valid ⚠”"), " = pihak lain boleh mengubahnya tanpa membatalkan tanda tangan Anda."),
      h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel hasil sighash (bisa digulir ke samping)" }, h("table", { class: "kv" }, h("thead", {}, head), h("tbody", {}, ...rows))),
      h("p", { class: "note" }, "Semua jenis selalu mengunci locktime dan versi. Kolom “tetap valid” pada SIGHASH_NONE/ANYONECANPAY menunjukkan mengapa jenis selain ALL harus dipakai dengan sadar penuh."),
      behind("tanda tangan tiap jenis",
        h("table", { class: "kv" }, h("tbody", {}, ...HASH_TYPES.map((t) => h("tr", {}, h("th", {}, t.label), h("td", {}, h("code", { class: "hex" }, [...lab.sigs[t.id]].map((b) => b.toString(16).padStart(2, "0")).join("")))))),
        h("p", { class: "note" }, "Byte terakhir tiap tanda tangan adalah kode jenis sighash (0x01 ALL, 0x02 NONE, 0x03 SINGLE, +0x80 ANYONECANPAY)."))));
  };
  run.addEventListener("click", draw);
  draw();
  return h("div", { class: "widget" }, h("h3", {}, "Lab sighash"), h("p", { class: "banner-inline" }, "Simulasi: kunci acak sesaat dan koin tiruan. Tidak ada jaringan."), run, status, out);
}
