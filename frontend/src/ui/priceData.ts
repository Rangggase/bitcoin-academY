// Data harga Modul 4 bersama (format angka, pemuat data lewat backend lokal, data ILUSTRASI, catatan sumber).
// Dipakai widget Materi dan visual level. Tidak ada kunci di sini. SIMULASI EDUKATIF, bukan saran investasi.
import { EDU_NOTE } from "../content/eduNote";
import { mulberry32 } from "../core/consensus";
import { DAY, type PricePoint } from "../core/dca";
import { ApiError, type PriceHistory, type PriceRange, fetchPriceHistory } from "../net/api";
import { h } from "./dom";

export const usd = (v: number, d = 0) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "USD", minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
export const usdAuto = (v: number) => usd(v, v < 1 ? 4 : v < 100 ? 2 : 0);
export const usdShort = (v: number) => (v >= 1000 ? `$${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1, notation: "compact" }).format(v)}` : `$${v < 1 ? v.toFixed(2).replace(".", ",") : Math.round(v)}`);
export const dateFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const yearFmt = new Intl.DateTimeFormat("id-ID", { month: "short", year: "numeric", timeZone: "UTC" });
export const fmtDate = (t: number) => dateFmt.format(new Date(t * 1000));
export const fmtPct = (f: number) => `${f >= 0 ? "+" : "−"}${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format(Math.abs(f * 100))}%`;
export const fmtBtc = (b: number) => `${new Intl.NumberFormat("id-ID", { minimumFractionDigits: 8, maximumFractionDigits: 8 }).format(b)} BTC`;
export const isoDate = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
export const parseDate = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(`${s}T00:00:00Z`) / 1000 : NaN);
export const row = (k: string, ...v: (Node | string)[]) => h("tr", {}, h("th", { scope: "row" }, k), h("td", {}, ...v));
export const kv = (...rows: HTMLElement[]) => h("table", { class: "kv" }, h("tbody", {}, ...rows));
export const btn = (id: string, text: string, ghost = true) => h("button", { type: "button", id, class: ghost ? "ghost" : undefined }, text);
export const eduNote = () => h("p", { class: "note edu-note" }, EDU_NOTE);

// ---------- Data ----------
export interface LoadedPrices {
  points: PricePoint[];
  meta: PriceHistory | null; // null = data ILUSTRASI
}

const cache = new Map<PriceRange, Promise<LoadedPrices>>();
export function loadPrices(range: PriceRange, force = false): Promise<LoadedPrices> {
  if (force) cache.delete(range);
  let p = cache.get(range);
  if (!p) {
    p = fetchPriceHistory(range).then((meta) => ({ meta, points: meta.points.map(([t, v]) => ({ t, p: v })) }));
    p.catch(() => cache.delete(range));
    cache.set(range, p);
  }
  return p;
}

/** Deret ILUSTRASI deterministik (jalan acak geometrik). BUKAN harga Bitcoin; dipakai bila backend tidak terjangkau. */
export function illustrationPrices(): LoadedPrices {
  const rnd = mulberry32(2024);
  const t0 = Date.UTC(2016, 0, 1) / 1000;
  const pts: PricePoint[] = [];
  let p = 400;
  for (let i = 0; i < 9 * 365; i++) {
    const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    p *= Math.exp(0.0012 + 0.035 * z);
    pts.push({ t: t0 + i * DAY, p: Math.round(p * 100) / 100 });
  }
  return { points: pts, meta: null };
}

export interface SourceNoteOpts { what?: string; truncated?: string }
export function sourceNote(d: { meta: Omit<PriceHistory, "currency" | "points" | "range"> | null }, o: SourceNoteOpts = {}): HTMLElement {
  if (!d.meta) return h("p", { class: "result bad", "data-illustration": "1" }, "DATA ILUSTRASI: deret acak buatan, BUKAN harga Bitcoin. Dipakai hanya agar kalkulator bisa dicoba tanpa backend.");
  const m = d.meta;
  return h("div", { class: "note src-note" },
    h("p", {}, "Sumber data: ", h("a", { href: m.source_web, target: "_blank", rel: "noopener noreferrer" }, m.source_label), ` (${o.what ?? "harga USD"}, diambil ${new Date(m.fetched_at).toLocaleString("id-ID", { timeZone: "UTC" })} UTC lewat backend lokal). ${m.resolution_note}`),
    m.fallback_used ? h("p", {}, `Sumber utama gagal (${m.attempts.filter((a) => !a.ok).map((a) => `${a.source}: ${a.error}`).join("; ")}), jadi dipakai sumber cadangan.`) : null,
    m.truncated ? h("p", {}, o.truncated ?? "Data dipotong: sumber cadangan (API publik CoinGecko) hanya melayani 365 hari terakhir.") : null,
    m.stale ? h("p", { class: "result bad", "data-stale": "1" }, `DATA BASI: semua sumber sedang gagal; ini data terakhir yang berhasil diambil${m.stored_at ? ` (tersimpan ${new Date(m.stored_at).toLocaleString("id-ID", { timeZone: "UTC" })} UTC)` : ""}. Alasan: ${m.stale_reason ?? "-"}`) : null,
  );
}

export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "Gagal memuat data harga.");
