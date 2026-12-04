// Kolom rahasia (seed / kunci privat uji). Aturan keamanan visual:
// - Tertutup secara bawaan: isi rahasia TIDAK ada di DOM sampai pengguna menekan "Tampilkan" (yang tampil hanya titik buram).
// - Ditutup lagi otomatis saat tab disembunyikan atau setelah 2 menit.
// - Peringatan "HANYA UNTUK TESTNET" selalu terlihat. Tidak ada tombol salin (papan klip dapat dibaca aplikasi lain).
// - Tidak pernah ke canvas WebGL, judul tab, URL, atau penyimpanan.
import { h } from "../ui/dom";
import { onDispose } from "../ui/lifecycle";
import { icon } from "./icon";
import { maskedPlaceholder } from "./logic";

let seq = 0;

export function secretField(o: { label: string; kind: "seed" | "key"; getSecret: () => string; autoHideMs?: number }): HTMLElement {
  const id = `secret${++seq}`;
  const value = h("div", { class: "secret-value", id, "aria-live": "off" });
  const btn = h("button", { type: "button", class: "btn ghost", "aria-controls": id, "aria-pressed": "false" }) as HTMLButtonElement;
  const state = h("span", { class: "visually-hidden", "aria-live": "polite" });
  let shown = false;
  let timer = 0;

  const render = () => {
    clearTimeout(timer);
    if (shown) {
      value.replaceChildren(h("span", { class: o.kind === "seed" ? "secret-seed" : "secret-key" }, o.getSecret()));
      value.classList.remove("masked");
      timer = window.setTimeout(() => { shown = false; render(); }, o.autoHideMs ?? 120_000);
    } else {
      value.replaceChildren(h("span", { "aria-hidden": "true" }, maskedPlaceholder(o.kind)), h("span", { class: "visually-hidden" }, "Isi tersembunyi."));
      value.classList.add("masked");
    }
    btn.replaceChildren(icon(shown ? "eyeOff" : "eye"), h("span", {}, shown ? "Sembunyikan" : "Tampilkan"));
    btn.setAttribute("aria-pressed", String(shown));
    state.textContent = shown ? `${o.label} ditampilkan. Akan ditutup otomatis.` : `${o.label} tersembunyi.`;
  };
  btn.addEventListener("click", () => { shown = !shown; render(); });
  const onVis = () => { if (document.hidden && shown) { shown = false; render(); } };
  document.addEventListener("visibilitychange", onVis);
  // Lepas pendengar saat elemen keluar dari DOM (pindah halaman).
  const release = () => { document.removeEventListener("visibilitychange", onVis); clearTimeout(timer); mo.disconnect(); };
  const mo = new MutationObserver(() => { if (!wrap.isConnected) release(); });
  onDispose(release);

  const wrap = h("div", { class: "secret-field" },
    h("div", { class: "secret-head" }, h("span", { class: "hud-label" }, o.label), h("span", { class: "secret-warn" }, icon("shield", { size: 14 }), h("span", {}, "HANYA UNTUK TESTNET"))),
    value, h("div", { class: "row" }, btn), state);
  render();
  requestAnimationFrame(() => mo.observe(document.body, { childList: true, subtree: true }));
  return wrap;
}
