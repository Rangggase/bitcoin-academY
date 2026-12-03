// Widget Modul 4 Pemula: grafik harga BTC (USD) dari API publik lewat backend, dan kalkulator DCA.
// SIMULASI EDUKATIF atas data masa lalu. Tidak ada sinyal beli/jual dan tidak ada rekomendasi investasi.
import { DAY, type Interval, dca, dcaSeries, summarize, validateDca } from "../core/dca";
import type { PriceRange } from "../net/api";
import { behind, h } from "./dom";
import { lineChart } from "./priceChart";


export * from "./priceData";
import { type LoadedPrices, btn, errorText, fmtBtc, fmtDate, fmtPct, illustrationPrices, isoDate, kv, loadPrices, parseDate, row, sourceNote, usd, usdAuto, usdShort, yearFmt, eduNote } from "./priceData";

// ---------- Grafik harga ----------
const RANGES: { id: PriceRange; label: string }[] = [{ id: "1y", label: "1 tahun" }, { id: "3y", label: "3 tahun" }, { id: "5y", label: "5 tahun" }, { id: "max", label: "Semua (sejak 2010)" }];

export function priceChartWidget(): HTMLElement {
  let range: PriceRange = "1y";
  let data: LoadedPrices | null = null;
  const rangeBtns = RANGES.map((r) => {
    const b = h("button", { type: "button", class: "ghost", id: `pc-r-${r.id}`, "aria-pressed": r.id === range ? "true" : "false" }, r.label);
    b.addEventListener("click", () => { range = r.id; load(false); });
    return b;
  });
  const log = h("input", { type: "checkbox", id: "pc-log" }) as HTMLInputElement;
  const status = h("p", { id: "pc-status", "aria-live": "polite", class: "note" });
  const src = h("div", { id: "pc-src" });
  const summary = h("div", { id: "pc-summary" });
  const reader = h("input", { type: "range", id: "pc-reader", min: "0", max: "0", value: "0", step: "1" }) as HTMLInputElement;
  const readOut = h("output", { for: "pc-reader", id: "pc-read" }, "–");
  const retry = btn("pc-retry", "Coba lagi");
  const illus = btn("pc-illus", "Pakai data ILUSTRASI (bukan harga nyata)");
  const errBox = h("div", { id: "pc-error", hidden: true }, h("div", { class: "row" }, retry, illus));
  const chart = lineChart({ series: [], yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), label: "Grafik harga belum dimuat" });

  const render = () => {
    if (!data) return;
    const pts = data.points;
    const s = summarize(pts);
    const label = s ? `Grafik harga BTC dalam USD, ${fmtDate(s.first.t)} sampai ${fmtDate(s.last.t)}: dari ${usdAuto(s.first.p)} ke ${usdAuto(s.last.p)} (${fmtPct(s.change)}), terendah ${usdAuto(s.min.p)}, tertinggi ${usdAuto(s.max.p)}.` : "Grafik kosong";
    chart.update({ series: [{ id: "harga", label: "Harga", cls: "ln-price", points: pts.map((p) => ({ t: p.t, v: p.p })) }], log: log.checked, yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), label: (data.meta ? "" : "ILUSTRASI, bukan harga nyata. ") + label });
    reader.max = String(Math.max(0, pts.length - 1));
    reader.value = String(pts.length - 1);
    read();
    src.replaceChildren(sourceNote(data));
    summary.replaceChildren(s ? kv(
      row("Harga pertama dalam rentang", `${usdAuto(s.first.p)} (${fmtDate(s.first.t)})`),
      row("Harga terakhir", `${usdAuto(s.last.p)} (${fmtDate(s.last.t)})`),
      row("Terendah / tertinggi", `${usdAuto(s.min.p)} (${fmtDate(s.min.t)}) / ${usdAuto(s.max.p)} (${fmtDate(s.max.t)})`),
      row("Perubahan pertama → terakhir", fmtPct(s.change)),
      row("Jumlah titik data", `${pts.length.toLocaleString("id-ID")}`),
    ) : "");
  };
  const read = () => {
    if (!data?.points.length) return;
    const i = Number(reader.value);
    const p = data.points[i];
    readOut.textContent = `${fmtDate(p.t)}: ${usdAuto(p.p)}`;
    chart.cursor(i);
  };
  reader.addEventListener("input", read);
  chart.el.addEventListener("pchart-hover", (e) => { reader.value = String((e as CustomEvent<number>).detail); read(); });
  log.addEventListener("change", render);

  const load = (force: boolean) => {
    rangeBtns.forEach((b, i) => b.setAttribute("aria-pressed", RANGES[i].id === range ? "true" : "false"));
    status.textContent = "Memuat data harga…";
    errBox.hidden = true;
    loadPrices(range, force).then((d) => {
      data = d;
      status.textContent = `${d.points.length.toLocaleString("id-ID")} titik harga dimuat (paling rapat satu per hari; lihat catatan sumber di bawah grafik).`;
      render();
    }).catch((e) => {
      status.textContent = `${errorText(e)} Grafik membutuhkan backend lokal (lihat README).`;
      errBox.hidden = false;
    });
  };
  retry.addEventListener("click", () => load(true));
  illus.addEventListener("click", () => { data = illustrationPrices(); status.textContent = "Menampilkan data ILUSTRASI."; errBox.hidden = true; render(); });
  load(false);

  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Grafik harga Bitcoin" },
    h("div", { class: "row pc-ranges", role: "group", "aria-label": "Rentang waktu" }, ...rangeBtns),
    h("label", { class: "check", for: "pc-log" }, log, h("span", {}, "Skala logaritmik (jarak yang sama = persentase perubahan yang sama)")),
    status,
    errBox,
    chart.el,
    h("label", { for: "pc-reader" }, "Baca harga per tanggal (geser, atau arahkan penunjuk ke grafik)", reader),
    h("p", { class: "result" }, readOut),
    summary,
    src,
    eduNote(),
  );
}

// ---------- Kalkulator DCA ----------
export function dcaWidget(): HTMLElement {
  let data: LoadedPrices | null = null;
  const amount = h("input", { type: "number", id: "dca-amount", min: "1", max: "1000000", step: "1", value: "100", inputmode: "decimal" }) as HTMLInputElement;
  const interval = h("select", { id: "dca-interval" }, h("option", { value: "harian" }, "Harian"), h("option", { value: "mingguan", selected: true }, "Mingguan"), h("option", { value: "bulanan" }, "Bulanan")) as HTMLSelectElement;
  const start = h("input", { type: "date", id: "dca-start" }) as HTMLInputElement;
  const end = h("input", { type: "date", id: "dca-end" }) as HTMLInputElement;
  const status = h("p", { id: "dca-status", class: "note", "aria-live": "polite" });
  const out = h("div", { id: "dca-out", "aria-live": "polite" });
  const src = h("div");
  const retry = btn("dca-retry", "Coba lagi");
  const illus = btn("dca-illus", "Pakai data ILUSTRASI (bukan harga nyata)");
  const errBox = h("div", { hidden: true }, h("div", { class: "row" }, retry, illus));
  const chart = lineChart({ series: [], yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), label: "Grafik DCA belum dihitung", height: 260 });
  const table = h("div");

  const calc = () => {
    if (!data) return;
    const pts = data.points;
    const inp = { amount: Number(amount.value), interval: interval.value as Interval, start: parseDate(start.value), end: parseDate(end.value) };
    const err = Number.isNaN(inp.start) || Number.isNaN(inp.end) ? "Isi tanggal mulai dan akhir." : validateDca(pts, inp);
    if (err) { out.replaceChildren(h("p", { class: "result bad", id: "dca-result" }, err)); chart.update({ series: [], yFormat: usdShort, xFormat: () => "", label: "Grafik DCA kosong" }); table.replaceChildren(); return; }
    const r = dca(pts, inp);
    const series = dcaSeries(pts, r, inp.start, inp.end);
    out.replaceChildren(
      h("p", { class: "result", id: "dca-result" }, `${r.purchases.length} pembelian × ${usd(inp.amount, 2)} = ${usd(r.invested, 2)} disetor; nilai portofolio ${usd(r.value, 2)} pada ${fmtDate(r.endT)} (${fmtPct(r.change)}).`),
      kv(
        row("Total investasi", usd(r.invested, 2)),
        row("Jumlah BTC terkumpul", fmtBtc(r.btc)),
        row("Nilai portofolio", `${usd(r.value, 2)} (harga ${usdAuto(r.endPrice)} pada ${fmtDate(r.endT)})`),
        row("Persentase perubahan", fmtPct(r.change)),
        row("Jumlah pembelian", `${r.purchases.length}${r.skipped ? ` (${r.skipped} tanggal sebelum data pertama dilewati)` : ""}`),
      ),
      ...(r.maxGapDays < 2 ? [] : [h("p", { class: "note", id: "dca-gap" }, `Catatan data: sebagian tanggal beli tidak punya harga harian, jadi dipakai harga terakhir yang tercatat (jarak terjauh ${Math.round(r.maxGapDays)} hari). Data lama dari mempool.space hanya mingguan.`)]),
      h("p", { class: "note" }, "Penyederhanaan: tanpa biaya transaksi, spread, atau pajak; pembelian dianggap terjadi tepat pada harga harian yang tercatat (UTC)."),
    );
    chart.update({
      series: [
        { id: "nilai", label: "Nilai portofolio", cls: "ln-value", points: series.map((s) => ({ t: s.t, v: s.value })) },
        { id: "setor", label: "Total disetor", cls: "ln-invested", step: true, points: series.map((s) => ({ t: s.t, v: s.invested })) },
      ],
      yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)),
      label: `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}Grafik total disetor (bertangga) dan nilai portofolio dari ${fmtDate(inp.start)} sampai ${fmtDate(r.endT)}: akhir ${usd(r.invested)} disetor, nilai ${usd(r.value)}.`,
    });
    const shown = r.purchases.length > 400 ? [...r.purchases.slice(0, 200), null, ...r.purchases.slice(-200)] : r.purchases;
    table.replaceChildren(behind("daftar pembelian",
      h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel pembelian DCA (bisa digulir ke samping)" }, h("table", { class: "grid", id: "dca-table" },
        h("thead", {}, h("tr", {}, ...["Tanggal beli", "Harga dipakai (tanggal)", "USD", "BTC didapat"].map((c) => h("th", { scope: "col" }, c)))),
        h("tbody", {}, ...shown.map((p) => p === null
          ? h("tr", {}, h("td", { colspan: "4" }, `… ${r.purchases.length - 400} baris disembunyikan …`))
          : h("tr", {}, h("td", {}, fmtDate(p.t)), h("td", {}, `${usdAuto(p.price)} (${fmtDate(p.priceT)})`), h("td", {}, usd(p.usd, 2)), h("td", {}, fmtBtc(p.btc)))))))),
      h("p", { class: "note" }, "BTC per pembelian = USD ÷ harga. Karena nominal tetap, Anda mendapat lebih banyak BTC saat harga rendah dan lebih sedikit saat harga tinggi."));
  };
  for (const el of [amount, interval, start, end]) { el.addEventListener("change", calc); el.addEventListener("input", calc); }

  const setData = (d: LoadedPrices) => {
    data = d;
    const first = d.points[0].t, last = d.points[d.points.length - 1].t;
    start.min = end.min = isoDate(first);
    start.max = end.max = isoDate(last);
    if (!start.value || parseDate(start.value) < first || parseDate(start.value) > last) start.value = isoDate(Math.max(first, last - 3 * 365 * DAY));
    if (!end.value || parseDate(end.value) > last || parseDate(end.value) < first) end.value = isoDate(last);
    status.textContent = `Data harga tersedia ${fmtDate(first)} sampai ${fmtDate(last)}.`;
    src.replaceChildren(sourceNote(d));
    errBox.hidden = true;
    calc();
  };
  const load = (force: boolean) => {
    status.textContent = "Memuat data harga…";
    loadPrices("max", force).then(setData).catch((e) => { status.textContent = `${errorText(e)} Kalkulator membutuhkan data harga dari backend lokal (lihat README).`; errBox.hidden = false; });
  };
  retry.addEventListener("click", () => load(true));
  illus.addEventListener("click", () => { start.value = ""; end.value = ""; setData(illustrationPrices()); });
  load(false);

  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Kalkulator DCA" },
    h("div", { class: "grid2" },
      h("label", { for: "dca-amount" }, "Nominal per pembelian (USD)", amount),
      h("label", { for: "dca-interval" }, "Interval", interval),
      h("label", { for: "dca-start" }, "Tanggal mulai", start),
      h("label", { for: "dca-end" }, "Tanggal akhir (penilaian)", end)),
    status,
    errBox,
    out,
    h("div", { class: "pchart-legend", "aria-hidden": "true" }, h("span", { class: "lg ln-value" }, "Nilai portofolio"), h("span", { class: "lg ln-invested" }, "Total disetor")),
    chart.el,
    table,
    src,
    eduNote(),
  );
}
