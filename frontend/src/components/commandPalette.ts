// Command palette (Ctrl+K / ⌘K): lompat ke halaman, modul, level, atau istilah glosarium.
// Pola ARIA combobox + listbox; panah atas/bawah memilih, Enter membuka, Esc menutup.
import { GLOSSARY, MODULES, levelMeta, requirementsOf } from "../content/registry";
import { LEVEL_LABEL, LEVELS, type ProgressStore } from "../progress/store";
import { h } from "../ui/dom";
import { icon } from "./icon";
import { type PaletteItem, searchPalette } from "./logic";

function items(store: ProgressStore): PaletteItem[] {
  const out: PaletteItem[] = [
    { id: "p-home", title: "Beranda", group: "Halaman", href: "#/" },
    { id: "p-map", title: "Peta modul", group: "Halaman", href: "#/peta", keywords: "orbit stasiun 3D" },
    { id: "p-gloss", title: "Glosarium", group: "Halaman", href: "#/glosarium" },
    { id: "p-sec", title: "Keamanan", group: "Halaman", href: "#/keamanan" },
    { id: "p-cat", title: "Katalog komponen", group: "Halaman", href: "#/katalog", keywords: "design system" },
  ];
  for (const m of MODULES) {
    out.push({ id: `m-${m.id}`, title: m.title, group: "Modul", href: `#/modul/${m.id}`, hint: m.goal });
    for (const l of LEVELS) {
      const c = levelMeta(m.id, l);
      const unlocked = store.isUnlocked(m.id, l, (x) => requirementsOf(m.id, x));
      out.push({ id: `l-${m.id}-${l}`, title: `${m.title} · ${LEVEL_LABEL[l]}`, group: "Level", href: unlocked && c ? `#/modul/${m.id}/${l}` : `#/modul/${m.id}`,
        hint: !c ? "belum tersedia" : unlocked ? c.title : "terkunci: selesaikan level sebelumnya", locked: !unlocked || !c, keywords: c?.title });
    }
  }
  for (const g of GLOSSARY) out.push({ id: `g-${g.term}`, title: g.term, group: "Glosarium", href: `#/glosarium/${encodeURIComponent(g.term)}`, hint: g.definition });
  return out;
}

export function installCommandPalette(store: ProgressStore): { open: () => void } {
  let dlg: HTMLDialogElement | null = null;
  const open = () => {
    if (dlg?.open) return;
    const all = items(store);
    const input = h("input", { type: "text", role: "combobox", "aria-expanded": "true", "aria-controls": "cp-list", "aria-autocomplete": "list", "aria-label": "Cari halaman, level, atau istilah", placeholder: "Cari halaman, level, atau istilah…", autocomplete: "off", spellcheck: false, class: "cp-input" }) as HTMLInputElement;
    const list = h("ul", { role: "listbox", id: "cp-list", class: "cp-list", "aria-label": "Hasil" });
    const live = h("p", { class: "visually-hidden", "aria-live": "polite" });
    let results: PaletteItem[] = [];
    let active = 0;
    const go = (it: PaletteItem) => { dlg?.close(); location.hash = it.href; };
    const draw = () => {
      results = searchPalette(all, input.value, 9);
      active = Math.min(active, Math.max(0, results.length - 1));
      list.replaceChildren(...results.map((it, i) => {
        const li = h("li", { role: "option", id: `cp-${i}`, "aria-selected": String(i === active), class: `cp-item ${i === active ? "on" : ""}` },
          h("span", { class: "cp-group" }, it.group),
          h("span", { class: "cp-title" }, it.locked ? icon("lock", { size: 14 }) : null, it.title),
          it.hint ? h("span", { class: "cp-hint" }, it.hint) : null);
        li.addEventListener("click", () => go(it));
        return li;
      }));
      if (results.length) input.setAttribute("aria-activedescendant", `cp-${active}`); else input.removeAttribute("aria-activedescendant");
      live.textContent = results.length ? `${results.length} hasil` : "Tidak ada hasil";
      list.querySelector(".on")?.scrollIntoView({ block: "nearest" });
    };
    input.addEventListener("input", () => { active = 0; draw(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); active = (active + 1) % Math.max(1, results.length); draw(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = (active - 1 + results.length) % Math.max(1, results.length); draw(); }
      else if (e.key === "Enter" && results[active]) { e.preventDefault(); go(results[active]); }
    });
    dlg = h("dialog", { class: "palette hud-frame", "aria-label": "Command palette" },
      h("div", { class: "cp-bar" }, icon("search"), input, h("kbd", {}, "Esc")), list, live,
      h("p", { class: "note cp-foot" }, "↑↓ memilih · Enter membuka · Ctrl+K membuka palet dari halaman mana pun")) as HTMLDialogElement;
    dlg.addEventListener("close", () => { dlg?.remove(); dlg = null; });
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg?.close(); }); // klik di luar kotak menutup
    document.body.append(dlg);
    dlg.showModal();
    draw();
    input.focus();
  };
  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
  });
  return { open };
}
