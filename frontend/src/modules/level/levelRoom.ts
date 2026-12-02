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
    h("p", { class: "visually-hidden" }, v.description), v.fallback, v.controls);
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
  const root = h("div", { class: "level-room" }, list, zones.materi, zones.visual, zones.data, v.labels);

  const tabsMode = () => matchMedia("(max-width: 899px)").matches;
  function syncRect() {
    if (tabsMode()) {
      stage.setViewRect(null);
      stage.dim(TABS[current][0] !== "visual");
      root.classList.toggle("lr-show-visual", TABS[current][0] === "visual");
      return;
    }
    stage.dim(false);
    const r = zones.visual.getBoundingClientRect();
    stage.setViewRect(r.width > 0 ? { x: r.left, w: r.width } : null);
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
  requestAnimationFrame(() => { ro.observe(zones.visual); select(mem.tab ?? (tabsMode() ? 1 : 0), false); });
  document.body.classList.add("on-level");
  onLeave(() => {
    ro.disconnect();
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

/**
 * Tempatkan banyak label sekaligus di dalam zona Visual. Urutan baca-lalu-tulis: posisi zona dan lebar label dibaca
 * SEKALI (satu layout), baru transform ditulis. Membaca layout di sela penulisan memicu layout berulang tiap label
 * (terukur ±300 ms per frame di halaman level yang panjang).
 */
export function placeLabels(items: { el: HTMLElement; x: number; y: number; visible: boolean }[]): void {
  const zoneEl = document.getElementById("lr-visual");
  const zone = zoneEl?.getBoundingClientRect();
  const floor = zoneEl?.querySelector(".lr-controls")?.getBoundingClientRect().top ?? Infinity; // label tidak boleh menimpa kendali
  const widths = items.map((it) => it.el.offsetWidth || 140);
  const heights = items.map((it) => it.el.offsetHeight || 24);
  items.forEach((it, i) => {
    const inside = !!zone && it.visible && it.x > zone.left - 4 && it.x < zone.right + 4 && it.y < floor;
    if (it.el.hidden !== !inside) it.el.hidden = !inside;
    if (!inside || !zone) return;
    const w = widths[i];
    const cx = Math.max(zone.left + 6 + w / 2, Math.min(zone.right - 6 - w / 2, it.x));
    const cy = Math.max(zone.top + 6 + heights[i], it.y); // label di atas tepi zona Visual ditahan di dalam zona
    it.el.style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px) translate(-50%, -100%)`;
  });
}
