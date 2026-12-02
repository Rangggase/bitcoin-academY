// Modal fokus penuh (elemen <dialog> bawaan: fokus terkunci di dalam, Esc menutup, latar diredupkan) dan
// modal konfirmasi siaran dua langkah. Modal TIDAK pernah menyiarkan sendiri: ia hanya memanggil onConfirm yang
// disuntikkan pemanggil, dan hanya setelah pengguna mencentang pernyataan DAN mengetik kata konfirmasi.
import { h } from "../ui/dom";
import { icon } from "./icon";
import { button } from "./ui";

type Child = Node | string | null | undefined | false;
let seq = 0;

export function openModal(o: { title: string; body: Child[]; actions?: HTMLElement[]; onClose?: () => void; tone?: "default" | "danger" }): { close: () => void; dialog: HTMLDialogElement } {
  const id = `modal${++seq}`;
  const opener = document.activeElement as HTMLElement | null;
  const closeBtn = h("button", { type: "button", class: "icon-btn", "aria-label": "Tutup" }, icon("close"));
  const dlg = h("dialog", { class: `modal ${o.tone === "danger" ? "modal-danger" : ""} hud-frame`, "aria-labelledby": `${id}-t` },
    h("div", { class: "modal-head" }, h("h2", { id: `${id}-t` }, o.title), closeBtn),
    h("div", { class: "modal-body" }, ...o.body),
    o.actions?.length ? h("div", { class: "modal-actions" }, ...o.actions) : null) as HTMLDialogElement;
  const close = () => { if (dlg.open) dlg.close(); };
  closeBtn.addEventListener("click", close);
  dlg.addEventListener("close", () => {
    document.body.classList.remove("modal-open");
    dlg.remove();
    opener?.focus?.();
    o.onClose?.();
  });
  document.body.append(dlg);
  document.body.classList.add("modal-open"); // CSS meredupkan scene 3D di belakang
  dlg.showModal();
  return { close, dialog: dlg };
}

export interface BroadcastSummary {
  network: string; // label jaringan, mis. "Signet (BIP325)" atau "regtest (lokal)"
  recipient: string;
  amountSat: number;
  feeSat: number;
  feeRate: string; // teks, mis. "2,00 sat/vB"
  recipients?: { address: string; amountSat: number }[]; // bila lebih dari satu penerima
  change?: { address: string; amountSat: number } | null; // kembalian ke pengirim (informasi)
  word: string; // kata konfirmasi dari backend, mis. SIARKAN
}

const fmt = (n: number) => n.toLocaleString("id-ID");

/** Konfirmasi siaran: ringkasan jaringan, penerima, jumlah, fee, total; dua langkah wajib sebelum tombol aktif. */
export function broadcastConfirm(s: BroadcastSummary, onConfirm: (typedWord: string) => void | Promise<void>): { close: () => void } {
  const chk = h("input", { type: "checkbox", id: "bc-chk" }) as HTMLInputElement;
  const typed = h("input", { type: "text", id: "bc-word", autocomplete: "off", spellcheck: false, "aria-describedby": "bc-word-hint" }) as HTMLInputElement;
  const status = h("p", { class: "note", "aria-live": "polite", id: "bc-status" });
  const go = button({ label: "Siarkan sekarang", variant: "moment", icon: "live", disabled: true });
  const cancel = button({ label: "Batal", variant: "ghost" });
  const ready = () => chk.checked && typed.value === s.word;
  const upd = () => {
    go.disabled = !ready();
    status.textContent = ready() ? "Siap. Tombol siarkan aktif." : `Langkah tersisa: ${!chk.checked ? "centang pernyataan" : ""}${!chk.checked && typed.value !== s.word ? " dan " : ""}${typed.value !== s.word ? `ketik ${s.word}` : ""}.`;
  };
  chk.addEventListener("change", upd);
  typed.addEventListener("input", upd);
  const m = openModal({
    title: "Konfirmasi siaran transaksi",
    tone: "danger",
    body: [
      h("p", { class: "modal-warn" }, icon("warn"), h("span", {}, "Transaksi yang sudah disiarkan tidak bisa dibatalkan. Periksa setiap baris.")),
      h("table", { class: "kv confirm" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Jaringan"), h("td", {}, s.network)),
        h("tr", {}, h("th", { scope: "row" }, "Penerima"), h("td", {}, ...(s.recipients?.length ? s.recipients.map((r) => h("div", {}, h("code", { class: "hex" }, r.address), ` ← ${fmt(r.amountSat)} sat`)) : [h("code", { class: "hex" }, s.recipient)]))),
        h("tr", {}, h("th", { scope: "row" }, "Jumlah"), h("td", { class: "mono" }, `${fmt(s.amountSat)} sat`)),
        h("tr", {}, h("th", { scope: "row" }, "Fee"), h("td", { class: "mono" }, `${fmt(s.feeSat)} sat (${s.feeRate})`)),
        s.change ? h("tr", {}, h("th", { scope: "row" }, "Kembalian"), h("td", {}, h("code", { class: "hex" }, s.change.address), ` ← ${fmt(s.change.amountSat)} sat (milik Anda)`)) : null,
        h("tr", { class: "total" }, h("th", { scope: "row" }, "Total keluar"), h("td", { class: "mono" }, `${fmt(s.amountSat + s.feeSat)} sat`)))),
      h("label", { class: "check" }, chk, h("span", {}, "Saya mengerti ini jaringan uji, dan saya sudah memeriksa jaringan, penerima, jumlah, dan fee.")),
      h("label", { for: "bc-word" }, `Langkah 2: ketik ${s.word}`), typed,
      h("p", { class: "note", id: "bc-word-hint" }, "Huruf besar semua, persis seperti tertulis."),
      status,
    ],
    actions: [cancel, go],
  });
  cancel.addEventListener("click", m.close);
  go.addEventListener("click", async () => {
    if (!ready()) return; // pertahanan kedua: tombol nonaktif pun tidak bisa memicu
    go.disabled = true;
    status.textContent = "Mengirim…";
    try {
      await onConfirm(typed.value);
      m.close();
    } catch (e) {
      status.textContent = e instanceof Error ? e.message : "Gagal menyiarkan.";
      go.disabled = !ready();
    }
  });
  upd();
  return m;
}
