// Komponen UI dasar design system: tombol, panel HUD, badge status, kartu data, tab.
// Semua teks lewat textContent (pembantu h); status tidak pernah hanya warna (selalu ikon + teks).
import { h } from "../ui/dom";
import { type IconName, icon } from "./icon";
import { tabKeyTarget } from "./logic";

type Child = Node | string | null | undefined | false;

// ---------- Tombol ----------
export type ButtonVariant = "primary" | "ghost" | "danger" | "moment";
export function button(o: { label: string; variant?: ButtonVariant; icon?: IconName; onClick?: (e: MouseEvent) => void; disabled?: boolean; type?: "button" | "submit"; id?: string; describedBy?: string }): HTMLButtonElement {
  const b = h("button", { type: o.type ?? "button", class: `btn ${o.variant ?? "primary"}`, disabled: o.disabled, id: o.id, "aria-describedby": o.describedBy },
    o.icon ? icon(o.icon) : null, h("span", {}, o.label)) as HTMLButtonElement;
  if (o.onClick) b.addEventListener("click", o.onClick);
  return b;
}

// ---------- Panel / bingkai HUD ----------
/**
 * Panel kaca. `coord` = indikator koordinat kecil di sudut (mis. "SIGNET · BLOK 284.113"): HARUS berasal dari data
 * sungguhan atau label status (SIMULASI), bukan hiasan acak.
 */
export function panel(o: { label?: string; title?: string; coord?: string; variant?: "glass" | "solid"; chamfer?: boolean; headingLevel?: 2 | 3 }, ...children: Child[]): HTMLElement {
  const H = o.headingLevel === 3 ? "h3" : "h2";
  return h("section", { class: `panel ${o.variant === "solid" ? "solid" : ""} ${o.chamfer === false ? "" : "hud-frame"}` },
    o.coord ? h("span", { class: "panel-coord", "aria-label": `Koordinat data: ${o.coord}` }, o.coord) : null,
    o.label ? h("p", { class: "hud-label" }, o.label) : null,
    o.title ? h(H, { class: "panel-title" }, o.title) : null,
    ...children);
}

// ---------- Badge status ----------
export type StatusKind = "nyata" | "simulasi" | "ilustrasi" | "ok" | "warn" | "danger" | "info" | "locked";
const STATUS: Record<StatusKind, { icon: IconName; cls: string }> = {
  nyata: { icon: "live", cls: "st-live" }, simulasi: { icon: "layers", cls: "st-sim" }, ilustrasi: { icon: "info", cls: "st-ill" },
  ok: { icon: "ok", cls: "st-ok" }, warn: { icon: "warn", cls: "st-warn" }, danger: { icon: "fail", cls: "st-danger" },
  info: { icon: "info", cls: "st-info" }, locked: { icon: "lock", cls: "st-locked" },
};
export function statusBadge(kind: StatusKind, text: string): HTMLElement {
  return h("span", { class: `status-badge ${STATUS[kind].cls}` }, icon(STATUS[kind].icon, { size: 14 }), h("span", {}, text));
}

// ---------- Kartu data ----------
export function dataCard(o: { label: string; value: string; unit?: string; mono?: boolean; status?: { kind: StatusKind; text: string }; source?: string; updated?: string; hint?: string }): HTMLElement {
  return h("article", { class: "data-card hud-frame" },
    h("p", { class: "hud-label" }, o.label),
    h("p", { class: `data-value ${o.mono ? "mono" : ""}` }, o.value, o.unit ? h("span", { class: "data-unit" }, ` ${o.unit}`) : null),
    o.status ? statusBadge(o.status.kind, o.status.text) : null,
    o.hint ? h("p", { class: "note" }, o.hint) : null,
    o.source || o.updated ? h("p", { class: "data-meta" }, o.source ? `Sumber: ${o.source}` : "", o.source && o.updated ? " · " : "", o.updated ? `Diperbarui: ${o.updated}` : "") : null);
}

// ---------- Tab (pola ARIA tabs, roving tabindex, aktivasi otomatis) ----------
let tabSeq = 0;
export function tabs(o: { label: string; items: { id: string; label: string; content: () => Node }[]; initial?: number; onChange?: (i: number) => void }): HTMLElement {
  const uid = `tabs${++tabSeq}`;
  const list = h("div", { role: "tablist", "aria-label": o.label, class: "tablist" });
  const panelEl = h("div", { role: "tabpanel", class: "tabpanel", tabindex: "0" });
  let current = -1;
  const btns = o.items.map((it, i) => {
    const b = h("button", { type: "button", role: "tab", id: `${uid}-${it.id}`, "aria-controls": `${uid}-panel`, class: "tab" }, it.label);
    b.addEventListener("click", () => select(i, false));
    b.addEventListener("keydown", (e) => {
      const t = tabKeyTarget(e.key, i, o.items.length);
      if (t === null) return;
      e.preventDefault();
      select(t, true);
    });
    list.append(b);
    return b;
  });
  panelEl.id = `${uid}-panel`;
  function select(i: number, focus: boolean) {
    if (i === current) { if (focus) btns[i].focus(); return; }
    current = i;
    btns.forEach((b, j) => {
      b.setAttribute("aria-selected", String(j === i));
      b.tabIndex = j === i ? 0 : -1;
    });
    panelEl.setAttribute("aria-labelledby", btns[i].id);
    panelEl.replaceChildren(o.items[i].content());
    if (focus) btns[i].focus();
    o.onChange?.(i);
  }
  select(Math.min(o.initial ?? 0, o.items.length - 1), false);
  return h("div", { class: "tabs" }, list, panelEl);
}

// ---------- Tooltip (hover dan fokus keyboard; Esc menyembunyikan; teks juga dibaca pembaca layar) ----------
let tipSeq = 0;
export function withTooltip(trigger: HTMLElement, text: string): HTMLElement {
  const id = `tip${++tipSeq}`;
  const tip = h("span", { role: "tooltip", id, class: "tooltip" }, text);
  trigger.setAttribute("aria-describedby", id);
  const wrap = h("span", { class: "tip-wrap" }, trigger, tip);
  const show = () => wrap.classList.add("tip-on");
  const hide = () => wrap.classList.remove("tip-on");
  for (const ev of ["mouseenter", "focusin"]) wrap.addEventListener(ev, show);
  for (const ev of ["mouseleave", "focusout"]) wrap.addEventListener(ev, hide);
  wrap.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  return wrap;
}
