import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./design/tokens.css";
import "./styles.css";
import "./design/base.css";
import "./design/landing.css";
import "./design/components.css";
import { installCommandPalette } from "./components/commandPalette";
import { icon } from "./components/icon";
import { applyDocumentSettings, settingsButton } from "./components/settingsDialog";
import { landingPage } from "./modules/landing/landing";
import { mapPage, moduleRoomPage, stationsFrom } from "./modules/map/mapPages";
import { type SceneSpec, createStage } from "./three/stage";
import { SettingsStore, settingsStorage } from "./settings/store";
import { leavePage } from "./ui/lifecycle";
import { CapstoneStore, LEVELS, type LevelId, type ModuleId, ProgressStore, browserStorage } from "./progress/store";
import { h } from "./ui/dom";
import { capstonePage, glossaryPage, levelPage, levelSceneId, notFound, securityPage } from "./ui/pages";

const store = new ProgressStore(browserStorage());
const capStore = new CapstoneStore(browserStorage());
const settings = new SettingsStore(settingsStorage());
applyDocumentSettings(settings.get());
settings.subscribe(applyDocumentSettings);
const palette = installCommandPalette(store);
const stage = createStage(settings); // satu canvas 3D bersama untuk semua halaman
let nextScene: SceneSpec | null = null;
stage.setStations(stationsFrom(store)); // data progres untuk ruang orbit (disiapkan di latar)
const root = document.getElementById("app")!;

function layout(content: HTMLElement): HTMLElement {
  return h(
    "div",
    { class: "shell" },
    h("aside", { class: "banner", "aria-label": "Peringatan keamanan" }, "⚠️ Hanya jaringan uji · Bukan dompet dana nyata · Bukan saran investasi · Kunci tidak pernah keluar dari browser Anda"),
    h(
      "header",
      { class: "site-header" },
      h("a", { href: "#/", class: "brand" }, h("span", { class: "brand-mark", "aria-hidden": "true" }, "₿"), " Bitcoin Academy"),
      h("span", { class: "net-badge", role: "status" }, "TESTNET • TANPA UANG SUNGGUHAN"),
      h("nav", { "aria-label": "Menu utama" }, h("a", { href: "#/" }, "Beranda"), h("a", { href: "#/glosarium" }, "Glosarium"), h("a", { href: "#/capstone" }, "Capstone"), h("a", { href: "#/keamanan" }, "Keamanan"),
        (() => { const b = h("button", { type: "button", class: "ghost hud-btn", "aria-keyshortcuts": "Control+K" }, icon("search"), h("span", { class: "btn-text" }, " Cari"), h("span", { class: "kbd-hint", "aria-hidden": "true" }, "Ctrl K")); b.addEventListener("click", palette.open); return b; })(),
        settingsButton(settings)),
    ),
    h("main", { id: "konten", tabindex: "-1" }, content),
    h("footer", {}, "Bitcoin Academy · proyek belajar · sumber primer: BIP dan dokumentasi Bitcoin Core · ", h("a", { href: "#/katalog" }, "Katalog komponen")),
  );
}

function route(): HTMLElement {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  nextScene = null;
  if (parts.length === 0) { nextScene = { room: "core" }; return landingPage(store, stage); }
  if (parts[0] === "peta") { nextScene = { room: "orbit", focus: null }; return mapPage(store, stage); }
  if (parts[0] === "glosarium") return glossaryPage(parts[1] ? decodeURIComponent(parts[1]) : "");
  if (parts[0] === "katalog") {
    // Katalog dimuat malas: tidak masuk bundle awal.
    const slot = h("div", { "aria-busy": "true" }, h("p", { class: "note" }, "Memuat katalog komponen…"));
    void import("./modules/catalog/catalog").then(({ catalogPage, wireCatalogToc }) => {
      const c = catalogPage();
      wireCatalogToc(c);
      slot.replaceChildren(c);
      slot.removeAttribute("aria-busy");
    });
    return slot;
  }
  if (parts[0] === "keamanan") return securityPage(store, capStore);
  if (parts[0] === "capstone") return capstonePage(store, capStore);
  if (parts[0] === "modul" && parts[1]) {
    const m = parts[1] as ModuleId;
    if (!["m1", "m2", "m3", "m4"].includes(m)) return notFound();
    if (!parts[2]) { nextScene = { room: "orbit", focus: m }; return moduleRoomPage(store, stage, m) ?? notFound(); }
    if (LEVELS.includes(parts[2] as LevelId)) {
      const l = parts[2] as LevelId;
      const page = levelPage(store, m, l, render, stage);
      const sid = levelSceneId(m, l);
      if (sid && page.classList.contains("level-room")) nextScene = { room: "level", id: sid };
      return page;
    }
  }
  return notFound();
}

let lastHash = "";
function render(): void {
  const scrollY = location.hash === lastHash ? window.scrollY : 0;
  lastHash = location.hash;
  leavePage();
  root.replaceChildren(layout(route()));
  document.body.classList.toggle("on-room", nextScene?.room === "orbit");
  stage.show(nextScene);
  window.scrollTo(0, scrollY);
  if (scrollY === 0) document.getElementById("konten")?.focus({ preventScroll: true });
}

window.addEventListener("hashchange", render);
// Setelah kuis dinilai, status level berubah; render ulang saat pengguna berpindah halaman cukup,
// tetapi bilah kemajuan di halaman diperbarui lewat render() saat centang diubah.
render();
