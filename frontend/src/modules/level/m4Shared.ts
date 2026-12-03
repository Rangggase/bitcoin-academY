// Bagian bersama visual level Modul 4 (rentang, format, kartu angka, catatan sumber di bawah grafik 2D).
// Tidak ada kunci di sini. SIMULASI EDUKATIF, bukan saran investasi.
import { DAY, type PricePoint } from "../../core/dca";
import { h } from "../../ui/dom";
import type { LoadedPrices } from "../../ui/priceData";

export const SPANS = [{ id: "1y", label: "1 tahun terakhir", years: 1 }, { id: "3y", label: "3 tahun terakhir", years: 3 }, { id: "5y", label: "5 tahun terakhir", years: 5 }, { id: "max", label: "Semua data", years: 0 }] as const;
export type Span = (typeof SPANS)[number]["id"];
export const fmt = (n: number) => n.toLocaleString("id-ID");
export const btcShort = (b: number) => (b >= 1 ? b.toLocaleString("id-ID", { maximumFractionDigits: 3 }) : b.toLocaleString("id-ID", { maximumSignificantDigits: 3 }));
export const utc = (iso: string) => `${new Date(iso).toLocaleString("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} UTC`;

/** Tanggal mulai rentang (sama dengan kalkulator Materi: akhir − n × 365 hari, tidak sebelum data pertama). */
export function spanStart(points: PricePoint[], span: Span): number {
  const first = points[0].t, last = points[points.length - 1].t;
  const sp = SPANS.find((s) => s.id === span)!;
  return sp.years ? Math.max(first, last - sp.years * 365 * DAY) : first;
}

export function spanSelect(id: string, initial: Span): HTMLSelectElement {
  return h("select", { id }, ...SPANS.map((s) => h("option", { value: s.id, ...(s.id === initial ? { selected: true } : {}) }, s.label))) as HTMLSelectElement;
}

/** Kartu angka ringkas (label panjang di layar lebar, pendek di layar sempit). */
export function numCard(id: string, label: string, short: string) {
  const v = h("p", { class: "lr-card-v mono", id }, "–");
  const s = h("p", { class: "lr-card-s", id: `${id}-s` }, "");
  return { el: h("div", { class: "lr-card" }, h("p", { class: "lr-card-k" }, h("span", { class: "lr-long" }, label), h("span", { class: "lr-short", "aria-hidden": "true" }, short)), v, s), v, s };
}

/** Tulis teks hanya bila berubah (menulis DOM memicu layout; pemutaran memanggil ini 10×/detik). */
export const setText = (el: HTMLElement, t: string) => { if (el.textContent !== t) el.textContent = t; };

/** Isi baris sumber di bawah grafik 2D: sumber, waktu diambil, DATA BASI / dipotong / ILUSTRASI, lalu sumbu. */
export function sourceLine(data: LoadedPrices, axes: string): (Node | string)[] {
  const m = data.meta;
  if (!m) return [h("b", { class: "bad" }, "DATA ILUSTRASI: deret acak buatan, BUKAN harga Bitcoin. "), axes];
  return [`Sumber: ${m.source_label} · diambil ${utc(m.fetched_at)} · `, m.stale ? h("b", { class: "bad", "data-stale": "1" }, `DATA BASI${m.stored_at ? ` (tersimpan ${utc(m.stored_at)})` : ""} · `) : "", m.truncated ? "hanya 365 hari terakhir · " : "", axes];
}
