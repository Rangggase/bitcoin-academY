// Periode analisis Modul 4 Mahir, dipakai bersama oleh widget Materi (riskWidgets) dan visual level (m4aVisual).
import { DAY, type PricePoint } from "../core/dca";
import { dailySince } from "../core/risk";
import { fmtDate, yearFmt } from "./priceData";

export type PeriodId = "1y" | "harian" | "2014";
export interface Period { id: PeriodId; label: string; start: number; end: number; stepDays: number; note: string }
/**
 * Periode analisis. Data BTC lama hanya mingguan, jadi periode panjang memakai grid MINGGUAN yang dijangkarkan ke tanggal
 * data BTC; periode harian hanya di rentang data harian.
 */
export function periods(btc: PricePoint[]): Period[] {
  const end = btc[btc.length - 1].t;
  const ds = dailySince(btc);
  const out: Period[] = [{ id: "1y", label: "1 tahun terakhir (harian)", start: end - 365 * DAY, end, stepDays: 1, note: "Return harian 365 hari terakhir." }];
  if (ds !== null && ds < end - 400 * DAY) out.push({ id: "harian", label: `Sejak ${yearFmt.format(new Date(ds * 1000))} (harian)`, start: ds, end, stepDays: 1, note: `Return harian sejak data harian tersedia (${fmtDate(ds)}).` });
  const anchor = btc.find((p) => p.t >= Date.UTC(2014, 0, 1) / 1000);
  if (anchor && anchor.t < end - 2 * 365 * DAY) out.push({ id: "2014", label: "Sejak 2014 (mingguan)", start: anchor.t, end, stepDays: 7, note: "Return MINGGUAN sejak 2014: data harga BTC sebelum 2022 hanya mingguan." });
  return out;
}
