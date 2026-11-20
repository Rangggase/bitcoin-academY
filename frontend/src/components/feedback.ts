// Umpan balik: loader "kubus yang sedang ditambang" (hash sungguhan + progres langkah yang jujur), getaran galat, kilatan sukses.
import { h } from "../ui/dom";
import { icon } from "./icon";
import { loaderHash, stepProgress } from "./logic";

/**
 * Loader: kubus dengan nonce dan hash SHA-256 ganda yang benar-benar dihitung tiap tick, plus progres berdasarkan langkah
 * NYATA yang dilaporkan pemanggil (bukan bilah palsu). Gerakan dikurangi → tanpa animasi, hash diperbarui jarang.
 */
export function miningLoader(o: { label: string; steps: string[] }): { el: HTMLElement; step: (done: number) => void; stop: () => void } {
  const nonceEl = h("span", { class: "mono" });
  const hashEl = h("code", { class: "loader-hash" });
  const bar = h("span", { class: "loader-bar-fill" });
  const stepEl = h("p", { class: "note", "aria-live": "polite" });
  const el = h("div", { class: "miner", role: "status", "aria-label": o.label },
    h("div", { class: "miner-cube", "aria-hidden": "true" }, h("span", { class: "miner-core" })),
    h("div", { class: "miner-text" },
      h("p", { class: "hud-label" }, o.label),
      h("p", { class: "note", "aria-hidden": "true" }, "nonce ", nonceEl, " · hash ", hashEl),
      h("div", { class: "loader-bar", "aria-hidden": "true" }, bar), stepEl));
  let nonce = 0;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-reduced");
  const tick = () => {
    const r = loaderHash(nonce++);
    nonceEl.textContent = String(r.nonce);
    hashEl.textContent = `${r.hash.slice(0, 16)}…`;
  };
  tick();
  const timer = window.setInterval(tick, reduced() ? 1000 : 90);
  const step = (done: number) => {
    const p = stepProgress(done, o.steps.length);
    bar.style.width = `${p.pct}%`;
    stepEl.textContent = done < o.steps.length ? `${o.steps[done]} (${p.label})` : `Selesai (${p.label})`;
  };
  step(0);
  return { el, step, stop: () => clearInterval(timer) };
}

/** Galat: getaran halus + warna danger + pesan yang menjelaskan sebab dan cara memperbaiki (ikon + teks, bukan warna saja). */
export function errorMessage(cause: string, fix: string): HTMLElement {
  const el = h("div", { class: "feedback feedback-error shake", role: "alert" }, icon("fail"),
    h("div", {}, h("p", { class: "feedback-title" }, cause), h("p", {}, h("b", {}, "Cara memperbaiki: "), fix)));
  el.addEventListener("animationend", () => el.classList.remove("shake"), { once: true });
  return el;
}

/** Sukses: kilatan oranye singkat (sekali, bukan berulang) + pesan. */
export function successMessage(text: string): HTMLElement {
  const el = h("div", { class: "feedback feedback-ok flash", role: "status" }, icon("ok"), h("p", {}, text));
  el.addEventListener("animationend", () => el.classList.remove("flash"), { once: true });
  return el;
}
