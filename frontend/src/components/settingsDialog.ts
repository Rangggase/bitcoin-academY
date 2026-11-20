// Dialog pengaturan visual (elemen <dialog> bawaan: modal, fokus terkunci, Esc menutup).
import { h } from "../ui/dom";
import { icon } from "./icon";
import type { SettingsStore, VisualSettings } from "../settings/store";

export function settingsButton(store: SettingsStore): HTMLElement {
  const dlg = h("dialog", { class: "settings", "aria-labelledby": "set-title" }) as HTMLDialogElement;
  const draw = () => {
    const s = store.get();
    const radio = <K extends keyof VisualSettings>(key: K, value: VisualSettings[K], label: string, hint?: string) => {
      const input = h("input", { type: "radio", name: `set-${key}`, value: String(value), checked: s[key] === value }) as HTMLInputElement;
      input.addEventListener("change", () => { store.set({ [key]: value } as Partial<VisualSettings>); });
      return h("label", { class: "opt" }, input, h("span", {}, label, hint ? h("small", { class: "note" }, ` ${hint}`) : null));
    };
    const toggle = (key: "bloom" | "grain" | "parallax" | "reading" | "devFps", label: string, hint?: string) => {
      const input = h("input", { type: "checkbox", checked: s[key] }) as HTMLInputElement;
      input.addEventListener("change", () => store.set({ [key]: input.checked }));
      return h("label", { class: "opt" }, input, h("span", {}, label, hint ? h("small", { class: "note" }, ` ${hint}`) : null));
    };
    const close = h("button", { type: "button", class: "ghost" }, "Tutup");
    close.addEventListener("click", () => dlg.close());
    dlg.replaceChildren(
      h("h2", { id: "set-title" }, "Pengaturan visual"),
      h("fieldset", {}, h("legend", {}, "Kualitas scene 3D"),
        radio("quality", "auto", "Otomatis", "(dipilih dari perangkat, turun sendiri bila FPS rendah)"),
        radio("quality", "high", "Tinggi"), radio("quality", "medium", "Sedang"), radio("quality", "low", "Rendah"),
        radio("quality", "off", "Mati", "(mode 2D penuh; semua fungsi tetap berjalan)")),
      h("fieldset", {}, h("legend", {}, "Gerakan"),
        radio("motion", "normal", "Normal"), radio("motion", "reduced", "Dikurangi", "(tanpa parallax, partikel, dan animasi kamera)")),
      h("fieldset", {}, h("legend", {}, "Efek dan keterbacaan"),
        toggle("bloom", "Bloom (pendar cahaya)"), toggle("grain", "Butiran film"), toggle("parallax", "Parallax mengikuti kursor"),
        toggle("reading", "Mode baca", "(panel padat, tanpa blur dan glow)"), toggle("devFps", "Tampilkan FPS", "(mode pengembang)")),
      h("p", { class: "note" }, "Suara: tidak ada. Pengaturan tersimpan di browser ini saja. Badge jaringan uji tidak dapat disembunyikan."),
      close,
    );
  };
  const btn = h("button", { type: "button", class: "ghost hud-btn", "aria-haspopup": "dialog" }, icon("settings"), h("span", { class: "btn-text" }, " Pengaturan"));
  btn.addEventListener("click", () => { draw(); dlg.showModal(); });
  return h("span", {}, btn, dlg);
}

/** Terapkan pengaturan yang memengaruhi CSS global (mode baca, gerakan). */
export function applyDocumentSettings(s: VisualSettings): void {
  const root = document.documentElement;
  root.toggleAttribute("data-reading", s.reading);
  root.toggleAttribute("data-reduced", s.motion === "reduced");
}
