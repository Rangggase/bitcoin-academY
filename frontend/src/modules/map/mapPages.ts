// Halaman peta modul (#/peta) dan ruang modul (#/modul/mX). Scene 3D milik stage (ruang orbit); halaman ini hanya DOM:
// teks, daftar yang bisa difokus dengan Tab (fokus = menyorot stasiun/segmen di 3D), dan label yang mengikuti anchor 3D.
import { EDU_BANNER } from "../../content/eduNote";
import { MODULES, levelMeta, requirementsOf } from "../../content/registry";
import { icon } from "../../components/icon";
import { type StatusKind, statusBadge, withTooltip } from "../../components/ui";
import { LEVEL_LABEL, LEVELS, type ModuleId, type ProgressStore } from "../../progress/store";
import { type LevelStatus, type StationData, levelStatus, stationSummary, unlockHint } from "../../three/data/orbit";
import type { Stage } from "../../three/stage";
import { h } from "../../ui/dom";
import { onLeave } from "../../ui/lifecycle";

export function stationsFrom(store: ProgressStore): StationData[] {
  return MODULES.map((m) => ({
    id: m.id,
    title: m.title,
    levels: LEVELS.map((l) => levelStatus({
      hasContent: !!levelMeta(m.id, l),
      unlocked: store.isUnlocked(m.id, l, (x) => requirementsOf(m.id, x)),
      complete: store.isComplete(m.id, l, requirementsOf(m.id, l)),
    })),
  }));
}

const STATUS: Record<LevelStatus, { kind: StatusKind; text: string }> = {
  selesai: { kind: "ok", text: "Selesai" },
  terbuka: { kind: "info", text: "Terbuka" },
  terkunci: { kind: "locked", text: "Terkunci" },
  "belum-ada": { kind: "ilustrasi", text: "Belum tersedia" },
};
const shortTitle = (t: string) => t.replace(/^Modul (\d) · /, "M$1 · ");

/** Label DOM yang mengikuti posisi stasiun 3D (tetikus). Padanan keyboard: daftar di panel. */
function stationLabels(stage: Stage, stations: StationData[]): HTMLElement {
  const layer = h("div", { class: "station-labels", "aria-hidden": "true" });
  const items = new Map(stations.map((s) => {
    const a = h("a", { href: `#/modul/${s.id}`, class: "station-label hud-frame", tabindex: "-1" },
      h("span", { class: "station-title" }, shortTitle(s.title)), h("span", { class: "station-sum" }, stationSummary(s.levels).text));
    a.addEventListener("mouseenter", () => stage.highlight(s.id));
    a.addEventListener("mouseleave", () => stage.highlight(null));
    layer.append(a);
    return [`station:${s.id}`, a] as const;
  }));
  let sig = "";
  stage.onAnchors((anchors) => {
    let next = "";
    for (const [k, p] of anchors) next += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (next === sig) return; // DOM hanya diperbarui bila posisi berubah (hindari layout tiap frame)
    sig = next;
    for (const [k, el] of items) {
      const p = anchors.get(k);
      el.hidden = !p || !p.visible;
      if (!p) continue;
      // Tetap di dalam layar dan di kanan panel teks (label tidak boleh tertutup panel atau terpotong tepi).
      const w = el.offsetWidth || 220;
      const panelRight = (document.querySelector(".room-panel") as HTMLElement | null)?.getBoundingClientRect().right ?? 0;
      const x = Math.max(panelRight + 12 + w / 2, Math.min(innerWidth - 12 - w / 2, p.x));
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
    }
  });
  return layer;
}

export function mapPage(store: ProgressStore, stage: Stage): HTMLElement {
  const stations = stationsFrom(store);
  stage.setStations(stations);
  stage.onPick((key) => { if (key.startsWith("station:")) location.hash = `#/modul/${key.slice(8)}`; });
  onLeave(() => { stage.onAnchors(null); stage.onPick(null); stage.highlight(null); });

  const list = h("ol", { class: "station-list" }, ...stations.map((s) => {
    const sum = stationSummary(s.levels);
    const a = h("a", { href: `#/modul/${s.id}`, class: "station-item" },
      h("span", { class: "station-title" }, s.title),
      h("span", { class: "station-rings", "aria-hidden": "true" }, ...s.levels.map((l) => h("span", { class: `ring-seg seg-${l}` }))),
      h("span", { class: "note" }, sum.text));
    for (const ev of ["focus", "mouseenter"]) a.addEventListener(ev, () => stage.highlight(s.id));
    for (const ev of ["blur", "mouseleave"]) a.addEventListener(ev, () => stage.highlight(null));
    return h("li", {}, a);
  }));

  return h("div", { class: "room-page map-page" },
    stationLabels(stage, stations),
    h("section", { class: "panel hud-frame room-panel", "aria-labelledby": "peta-t" },
      h("nav", { "aria-label": "Jejak halaman", class: "crumb" }, h("a", { href: "#/" }, "Beranda"), " / Peta modul"),
      h("p", { class: "hud-label" }, "Peta modul"),
      h("h1", { id: "peta-t" }, "Empat modul, satu jalur belajar"),
      h("p", {}, "Setiap stasiun di orbit adalah satu modul, berurutan mengikuti jalur belajar. Cincin di bawah stasiun terbagi empat: Pemula, Menengah, Mahir, Expert."),
      h("ul", { class: "legend" },
        h("li", {}, statusBadge("ok", "Selesai"), " segmen terang"),
        h("li", {}, statusBadge("info", "Terbuka"), " segmen redup"),
        h("li", {}, statusBadge("locked", "Terkunci"), " segmen abu-abu"),
        h("li", {}, statusBadge("ilustrasi", "Belum tersedia"), " segmen sangat tipis")),
      list,
      h("p", { class: "note" }, icon("info", { size: 14 }), " Progres dibaca dari browser ini. Bentuk stasiun melambangkan isi modul (ilustrasi). Klik stasiun atau pilih dari daftar untuk masuk ke ruang modul.")));
}

export function moduleRoomPage(store: ProgressStore, stage: Stage, id: ModuleId): HTMLElement | null {
  const idx = MODULES.findIndex((m) => m.id === id);
  if (idx < 0) return null;
  const meta = MODULES[idx];
  const stations = stationsFrom(store);
  stage.setStations(stations);
  const levels = stations[idx].levels;
  onLeave(() => { stage.highlight(null); });

  const items = LEVELS.map((l, i) => {
    const st = levels[i];
    const c = levelMeta(id, l);
    const frac = c && st !== "terkunci" ? Math.round(store.fraction(id, l, requirementsOf(id, l)) * 100) : null;
    const inner = [
      h("span", { class: "lv-name" }, LEVEL_LABEL[l]),
      statusBadge(STATUS[st].kind, STATUS[st].text),
      c ? h("span", { class: "note" }, c.title.replace(/^Modul \d · [^:]+: /, "")) : null,
      frac !== null ? h("span", { class: "note mono" }, `Kemajuan ${frac}%`) : null,
    ];
    const open = st === "terbuka" || st === "selesai";
    const el = open
      ? h("a", { href: `#/modul/${id}/${l}`, class: "lv-item" }, ...inner)
      : withTooltip(h("span", { class: "lv-item lv-locked", tabindex: "0" }, icon("lock", { size: 16 }), ...inner), unlockHint(levels, i));
    const focusable = open ? el : (el.firstElementChild as HTMLElement);
    for (const ev of ["focus", "mouseenter"]) focusable.addEventListener(ev, () => stage.highlight(id, i));
    for (const ev of ["blur", "mouseleave"]) focusable.addEventListener(ev, () => stage.highlight(null));
    return h("li", {}, el);
  });

  const prev = MODULES[idx - 1], next = MODULES[idx + 1];
  return h("div", { class: "room-page module-room" },
    h("section", { class: "panel hud-frame room-panel", "aria-labelledby": "modul-t" },
      h("nav", { "aria-label": "Jejak halaman", class: "crumb" }, h("a", { href: "#/" }, "Beranda"), " / ", h("a", { href: "#/peta" }, "Peta modul"), " / ", shortTitle(meta.title)),
      h("p", { class: "hud-label" }, `Ruang modul · ${stationSummary(levels).text}`),
      h("h1", { id: "modul-t" }, meta.title),
      h("p", { class: "lead" }, meta.goal),
      id === "m4" ? h("p", { class: "banner-inline", role: "note", id: "m4-edu" }, h("b", {}, "Simulasi edukatif. "), EDU_BANNER) : null,
      h("ol", { class: "levels-room" }, ...items),
      h("nav", { class: "room-nav", "aria-label": "Pindah modul" },
        prev ? h("a", { class: "btn ghost", href: `#/modul/${prev.id}` }, "← ", shortTitle(prev.title)) : h("span"),
        h("a", { class: "btn ghost", href: "#/peta" }, "Peta"),
        next ? h("a", { class: "btn ghost", href: `#/modul/${next.id}` }, shortTitle(next.title), " →") : h("span"))));
}
