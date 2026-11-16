import "./styles.css";
import { LEVELS, type LevelId, type ModuleId, ProgressStore, browserStorage } from "./progress/store";
import { h } from "./ui/dom";
import { glossaryPage, homePage, levelPage, modulePage, notFound, securityPage } from "./ui/pages";

const store = new ProgressStore(browserStorage());
const root = document.getElementById("app")!;

function layout(content: HTMLElement): HTMLElement {
  return h(
    "div",
    { class: "shell" },
    h("div", { class: "banner", role: "note" }, "⚠️ Hanya jaringan uji · Bukan dompet dana nyata · Bukan saran investasi · Kunci tidak pernah keluar dari browser Anda"),
    h(
      "header",
      {},
      h("a", { href: "#/", class: "brand" }, "₿ Bitcoin Academy"),
      h("nav", { "aria-label": "Menu utama" }, h("a", { href: "#/" }, "Beranda"), h("a", { href: "#/glosarium" }, "Glosarium"), h("a", { href: "#/keamanan" }, "Keamanan")),
    ),
    h("main", { id: "konten", tabindex: "-1" }, content),
    h("footer", {}, "Bitcoin Academy · proyek belajar · sumber primer: BIP dan dokumentasi Bitcoin Core"),
  );
}

function route(): HTMLElement {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts.length === 0) return homePage(store);
  if (parts[0] === "glosarium") return glossaryPage();
  if (parts[0] === "keamanan") return securityPage(store);
  if (parts[0] === "modul" && parts[1]) {
    const m = parts[1] as ModuleId;
    if (!["m1", "m2", "m3", "m4"].includes(m)) return notFound();
    if (!parts[2]) return modulePage(store, m);
    if (LEVELS.includes(parts[2] as LevelId)) return levelPage(store, m, parts[2] as LevelId, render);
  }
  return notFound();
}

let lastHash = "";
function render(): void {
  const scrollY = location.hash === lastHash ? window.scrollY : 0;
  lastHash = location.hash;
  root.replaceChildren(layout(route()));
  window.scrollTo(0, scrollY);
  if (scrollY === 0) document.getElementById("konten")?.focus({ preventScroll: true });
}

window.addEventListener("hashchange", render);
// Setelah kuis dinilai, status level berubah; render ulang saat pengguna berpindah halaman cukup,
// tetapi bilah kemajuan di halaman diperbarui lewat render() saat centang diubah.
render();
