// Tata letak ruang level: Materi (kiri, bisa dilipat) · Visual 3D (tengah) · Data "Lihat di balik layar" (kanan).
// Di layar < 900 px ketiganya menjadi tab Materi / Visual / Data. Canvas 3D milik stage; zona Visual transparan dan
// gambar 3D dipusatkan ke zona itu (setViewRect). Label 3D adalah DOM di lapisan .lr-labels.
import { tabKeyTarget } from "../../components/logic";
import type { Stage } from "../../three/stage";
import { h } from "../../ui/dom";
import { onLeave } from "../../ui/lifecycle";

export interface LevelVisual {
  /** Kendali di zona Visual (tombol/masukan yang menggerakkan scene). */
  controls: HTMLElement;
  /** Ilustrasi 2D (mode Mati/tanpa WebGL); diperbarui sendiri oleh visual. */
  fallback: HTMLElement;
  /** Opsional: panel di ATAS zona Visual (mis. grafik 2D utama Modul 4). Scene 3D dipaskan ke ruang di bawahnya. */
  head?: HTMLElement;
  /** Isi zona Data. */
  data: HTMLElement;
  /** Deskripsi teks dari apa yang digambar scene (untuk pembaca layar). */
  description: string;
  /** Lapisan label yang mengikuti anchor 3D. */
  labels: HTMLElement;
  dispose?: () => void;
}

const TABS = [["materi", "Materi"], ["visual", "Visual"], ["data", "Data"]] as const;

/** Keadaan tata letak yang bertahan saat halaman level yang sama digambar ulang (mis. setelah mencentang latihan). */
export interface LevelRoomMemory { tab: number | null; collapsed: boolean }

/**
 * `sameLevel()` dipanggil saat meninggalkan halaman: true = halaman level yang sama akan digambar ulang, jadi visual
 * (rantai, dompet) dan kait stage dipertahankan; false = pindah halaman, semuanya dibersihkan.
 */
export function levelRoom(stage: Stage, materi: HTMLElement, v: LevelVisual, mem: LevelRoomMemory = { tab: null, collapsed: false }, sameLevel: () => boolean = () => false): HTMLElement {
  const zones: Record<string, HTMLElement> = {};
  const collapse = h("button", { type: "button", class: "ghost hud-btn lr-collapse", "aria-expanded": "true", "aria-controls": "lr-materi" }, "Lipat materi");
  zones.materi = h("section", { id: "lr-materi", class: "lr-zone lr-materi", "aria-label": "Materi" }, collapse, materi);
  zones.visual = h("section", { id: "lr-visual", class: "lr-zone lr-visual", "aria-label": "Visual 3D" },
    h("p", { class: "visually-hidden" }, v.description), v.head ?? null, v.fallback, v.controls);
  // tabindex 0: zona Data bisa digulir sendiri, jadi harus bisa difokus keyboard.
  zones.data = h("section", { id: "lr-data", class: "lr-zone lr-data panel hud-frame", "aria-label": "Lihat di balik layar: data", tabindex: "0" },
    h("p", { class: "hud-label" }, "Lihat di balik layar"), v.data);

  const list = h("div", { role: "tablist", class: "lr-tabs", "aria-label": "Zona ruang level" });
  let current = 0;
  const btns = TABS.map(([id, label], i) => {
    const b = h("button", { type: "button", role: "tab", id: `lr-tab-${id}`, "aria-controls": `lr-${id}`, class: "tab" }, label);
    b.addEventListener("click", () => select(i, false));
    b.addEventListener("keydown", (e) => { const t = tabKeyTarget(e.key, i, TABS.length); if (t !== null) { e.preventDefault(); select(t, true); } });
    list.append(b);
    return b;
  });
  const root = h("div", { class: v.head ? "level-room lr-has-head" : "level-room" }, list, zones.materi, zones.visual, zones.data, v.labels);

  const tabsMode = () => matchMedia("(max-width: 899px)").matches;
  /** Ruang yang terlihat di zona Visual: di bawah bilah tab/header, di atas panel kendali. null = terlalu sempit. */
  function fitRect(zr: DOMRect): { x: number; w: number; y: number; h: number } | null {
    const top = Math.max(zr.top, list.getBoundingClientRect().bottom, v.head ? v.head.getBoundingClientRect().bottom + 8 : 0, 0);
    const bottom = Math.min(v.controls.getBoundingClientRect().top - 8, innerHeight);
    const free = bottom - top;
    if (zr.width <= 0 || free < 100) return null;
    return { x: Math.round(zr.left), w: Math.round(zr.width), y: Math.round(top), h: Math.round(free) };
  }
  function syncRect() {
    if (tabsMode()) {
      const shown = TABS[current][0] === "visual";
      stage.dim(!shown);
      root.classList.toggle("lr-show-visual", shown);
      // Layar sempit: scene dipaskan ke ruang antara bilah tab dan panel kendali, bukan ke seluruh jendela.
      stage.setViewRect(shown ? fitRect(zones.visual.getBoundingClientRect()) : null);
      return;
    }
    stage.dim(false);
    const r = zones.visual.getBoundingClientRect();
    // Jendela pendek (< 700 px): panel kendali menutupi sebagian besar kolom, jadi scene dipaskan ke ruang di atasnya.
    // Ukuran desktop biasa tetap memakai pemusatan horizontal saja (tata letak yang sudah diuji).
    const fit = innerHeight < 700 || v.head ? fitRect(r) : null;
    stage.setViewRect(fit ?? (r.width > 0 ? { x: r.left, w: r.width } : null));
  }
  function select(i: number, focus: boolean) {
    current = i;
    mem.tab = i;
    btns.forEach((b, j) => { b.setAttribute("aria-selected", String(j === i)); b.tabIndex = j === i ? 0 : -1; });
    TABS.forEach(([id], j) => {
      zones[id].classList.toggle("lr-hidden", j !== i);
      zones[id].setAttribute("role", "tabpanel");
      zones[id].setAttribute("aria-labelledby", `lr-tab-${id}`);
    });
    if (focus) btns[i].focus();
    syncRect();
  }
  const applyCollapse = (c: boolean) => {
    root.classList.toggle("lr-collapsed", c);
    collapse.setAttribute("aria-expanded", String(!c));
    collapse.textContent = c ? "Buka materi" : "Lipat materi";
  };
  applyCollapse(mem.collapsed);
  collapse.addEventListener("click", () => {
    const c = root.classList.toggle("lr-collapsed");
    mem.collapsed = c;
    collapse.setAttribute("aria-expanded", String(!c));
    collapse.textContent = c ? "Buka materi" : "Lipat materi";
    requestAnimationFrame(syncRect);
  });
  const ro = new ResizeObserver(() => syncRect());
  // Di layar sempit halaman bisa digulir: persegi tampilan ikut bergeser.
  let scrollQueued = false;
  const onScroll = () => { if (scrollQueued) return; scrollQueued = true; requestAnimationFrame(() => { scrollQueued = false; syncRect(); }); };
  addEventListener("scroll", onScroll, { passive: true });
  requestAnimationFrame(() => { ro.observe(zones.visual); ro.observe(v.controls); if (v.head) ro.observe(v.head); select(mem.tab ?? (tabsMode() ? 1 : 0), false); });
  document.body.classList.add("on-level");
  onLeave(() => {
    ro.disconnect();
    removeEventListener("scroll", onScroll);
    if (sameLevel()) return; // gambar ulang halaman yang sama: visual dan kait stage tetap hidup
    stage.setViewRect(null);
    stage.dim(false);
    stage.onAnchors(null);
    stage.onPick(null);
    v.dispose?.();
    document.body.classList.remove("on-level");
  });
  return root;
}

/** Tempatkan label 3D (dipindah ke ui/labelLayout.ts agar bisa dipakai berkas kunci tanpa mengimpor modul ini). */
export { placeLabels } from "../../ui/labelLayout";
