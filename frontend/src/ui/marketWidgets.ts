// Widget Modul 4 Menengah: harga terkini dengan penyegaran otomatis, panel pipeline (cache, SQLite, jejak), kurs USD/IDR,
// dan perbandingan DCA vs lump sum (USD atau Rupiah). SIMULASI EDUKATIF: tidak ada sinyal beli/jual, tidak ada rekomendasi.
import { type Comparison, compareDcaLump, convertSeries } from "../core/compare";
import { DAY, type Interval, type PricePoint, priceAt, summarize, validateDca } from "../core/dca";
import { type FxHistory, type LatestPrice, type PipelineState, fetchFxHistory, fetchLatestPrice, fetchPipeline } from "../net/api";
import { behind, h } from "./dom";
import { onDispose } from "./lifecycle";
import { lineChart } from "./priceChart";
import {
  type LoadedPrices, btn, eduNote, errorText, fmtBtc, fmtDate, fmtPct, illustrationPrices, isoDate, kv, loadPrices, parseDate, row,
  sourceNote, usd, usdAuto, usdShort, yearFmt,
} from "./priceWidgets";
import { numFmt } from "../core/numfmt";

export const TICK_EVENT = "academy:price-tick";
const idr = (v: number) => numFmt({ style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);
const idrShort = (v: number) => `Rp${numFmt({ maximumFractionDigits: 1, notation: "compact" }).format(v)}`;
const num = (v: number, d = 0) => numFmt({ maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
const timeFmt = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "UTC" });
const clock = (sec: number) => `${timeFmt.format(new Date(sec * 1000))} UTC`;
const ago = (sec: number) => { const s = Math.max(0, Math.round(Date.now() / 1000 - sec)); return s < 120 ? `${s} dtk lalu` : s < 7200 ? `${Math.round(s / 60)} mnt lalu` : `${Math.round(s / 3600)} jam lalu`; };
const grid = (id: string, head: string[], rows: (Node | string)[][]) =>
  h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel (bisa digulir ke samping)" },
    h("table", { class: "grid", id }, h("thead", {}, h("tr", {}, ...head.map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", {}, ...rows.map((r) => h("tr", {}, ...r.map((c, i) => (i === 0 ? h("th", { scope: "row" }, c) : h("td", {}, c))))))));

// ---------- Data kurs ----------
export interface LoadedFx { points: PricePoint[]; meta: FxHistory }
let fxCache: Promise<LoadedFx> | null = null;
export function loadFx(force = false): Promise<LoadedFx> {
  if (force) fxCache = null;
  if (!fxCache) {
    fxCache = fetchFxHistory("max").then((meta) => ({ meta, points: meta.points.map(([t, p]) => ({ t, p })) }));
    fxCache.catch(() => { fxCache = null; });
  }
  return fxCache;
}

// ---------- Harga terkini + penyegaran otomatis ----------
export const REFRESH_BASE_S = 60; // sama dengan TTL cache backend: lebih sering tidak memberi data baru
export const REFRESH_MAX_S = 600;
/** Jeda backoff eksponensial setelah `failures` kegagalan berturut-turut: 60 → 120 → 240 → 480 → 600 (maks). */
export const backoffSeconds = (failures: number) => Math.min(REFRESH_BASE_S * 2 ** Math.max(0, failures), REFRESH_MAX_S);

export function livePriceWidget(): HTMLElement {
  let failures = 0, timer: number | undefined, nextAt = 0, paused = false, busy = false, last: LatestPrice | null = null;
  const usdEl = h("p", { class: "lp-big", id: "lp-usd" }, "–");
  const idrEl = h("p", { class: "lp-big lp-idr", id: "lp-idr" }, "–");
  const meta = h("div", { id: "lp-meta" });
  const status = h("p", { id: "lp-status", class: "note", "aria-live": "polite" });
  const next = h("p", { id: "lp-next", class: "note mono" });
  const auto = h("input", { type: "checkbox", id: "lp-auto", checked: true }) as HTMLInputElement;
  const now = btn("lp-now", "Segarkan sekarang");
  const ticksNote = h("p", { class: "note", id: "lp-ticks" });
  const chart = lineChart({ series: [], yFormat: usdShort, xFormat: (t) => clock(t).slice(0, 5), label: "Belum ada harga tersimpan", height: 180 });

  const stop = () => { clearTimeout(timer); clearInterval(countdown); document.removeEventListener("visibilitychange", onVis); };
  const schedule = (sec: number) => { clearTimeout(timer); nextAt = Date.now() + sec * 1000; timer = window.setTimeout(run, sec * 1000); };

  let ageSrc: HTMLElement | null = null, ageFetch: HTMLElement | null = null;
  const ages = () => {
    if (!last) return;
    if (ageSrc && last.source_time) ageSrc.textContent = ago(last.source_time);
    if (ageFetch) ageFetch.textContent = ago(Date.parse(last.fetched_at) / 1000);
  };
  const render = (d: LatestPrice) => {
    ageSrc = h("span", { id: "lp-age-src" });
    ageFetch = h("span", { id: "lp-age-fetch" });
    usdEl.textContent = usd(d.usd, 0);
    idrEl.textContent = d.idr ? idr(d.idr) : "Rupiah tidak tersedia";
    meta.replaceChildren(
      kv(
        row("Sumber", h("a", { href: d.source_web || "#", target: "_blank", rel: "noopener noreferrer" }, d.source_label), d.fallback_used ? " (cadangan)" : ""),
        row("Waktu harga menurut sumber", ...(d.source_time ? [`${clock(d.source_time)} (`, ageSrc, ")"] : ["tidak disebutkan sumber"])),
        row("Diambil backend dari sumber", `${clock(Date.parse(d.fetched_at) / 1000)} (`, ageFetch, ")"),
        row("Jawaban backend", d.stale ? "data tersimpan (SQLite), semua sumber gagal" : d.cached ? `dari cache (umur ${num(d.age_s ?? 0)} dtk dari TTL ${num(d.ttl_s)} dtk)` : "baru diambil dari sumber"),
        row("Rupiah", d.idr_note),
      ),
      d.stale ? h("p", { class: "result bad", id: "lp-stale" }, `DATA BASI: ${d.stale_reason ?? ""}`) : "",
    );
    ages();
  };

  const drawTicks = (p: PipelineState) => {
    const pts = p.ticks.map((x) => ({ t: x.at, v: x.usd }));
    const span = pts.length > 1 ? pts[pts.length - 1].t - pts[0].t : 0;
    // Label waktu menyesuaikan rentang: detik (< 10 menit), jam:menit (< 1 hari), atau tanggal.
    const xf = (t: number) => (span < 600 ? clock(t).slice(0, 8) : span < DAY ? clock(t).slice(0, 5) : fmtDate(t).replace(/ \d{4}$/, ""));
    ticksNote.textContent = pts.length < 2
      ? `Tersimpan ${pts.length} harga di SQLite. Grafik muncul setelah minimal 2 pengambilan dari sumber (jawaban dari cache tidak disimpan ulang).`
      : `${pts.length} harga terakhir yang tersimpan di SQLite (satu per pengambilan dari sumber, bukan per klik). Sumbu harga TIDAK mulai dari 0 agar perubahan kecil terlihat; perhatikan angkanya.`;
    chart.update({ series: [{ id: "tick", label: "Harga tersimpan", cls: "ln-price", points: pts }], yZero: false, yFormat: (v) => `$${num(v)}`, xFormat: xf,
      label: pts.length ? `Harga USD tersimpan dari penyegaran sebelumnya: ${pts.length} titik, terakhir ${usd(pts[pts.length - 1].v)}.` : "Belum ada harga tersimpan", height: 180 });
  };

  // Berhenti hanya bila widget PERNAH terpasang lalu dilepas (pindah halaman); sebelum terpasang, tunggu.
  let seen = false;
  const gone = () => { if (root.isConnected) { seen = true; return false; } return seen; };

  async function run(): Promise<void> {
    if (gone()) { stop(); return; }
    if (document.hidden) { paused = true; clearTimeout(timer); return; }
    if (busy) return;
    busy = true;
    now.disabled = true;
    status.textContent = "Mengambil harga terkini…";
    try {
      const d = await fetchLatestPrice();
      last = d;
      failures = 0;
      render(d);
      status.textContent = d.stale ? "Sumber sedang gagal; menampilkan harga terakhir yang tersimpan." : "Harga diperbarui.";
      window.dispatchEvent(new CustomEvent(TICK_EVENT));
      fetchPipeline().then(drawTicks).catch(() => { ticksNote.textContent = "Riwayat tersimpan tidak bisa dimuat."; });
      if (auto.checked) schedule(REFRESH_BASE_S);
    } catch (e) {
      failures++;
      const wait = backoffSeconds(failures);
      status.textContent = `${errorText(e)} ${auto.checked ? `Coba lagi otomatis dalam ${wait} dtk (backoff eksponensial, kegagalan ke-${failures}).` : ""}`;
      if (auto.checked) schedule(wait);
    } finally {
      busy = false;
      now.disabled = false;
      tickClock();
    }
  }

  const tickClock = () => {
    if (gone()) { stop(); return; }
    if (!auto.checked) next.textContent = "Penyegaran otomatis mati.";
    else if (paused) next.textContent = "Dijeda: tab tidak terlihat (tidak ada permintaan sampai tab dibuka lagi).";
    else if (busy) next.textContent = "Sedang mengambil…";
    else next.textContent = `Penyegaran berikutnya dalam ${Math.max(0, Math.ceil((nextAt - Date.now()) / 1000))} dtk${failures ? ` (backoff ${backoffSeconds(failures)} dtk)` : ""}.`;
    ages(); // perbarui "… dtk lalu" tanpa membangun ulang tabel (fokus tautan tidak hilang)
  };
  const countdown = window.setInterval(tickClock, 1000);
  const onVis = () => {
    if (document.hidden) { paused = true; clearTimeout(timer); tickClock(); return; }
    if (!paused) return;
    paused = false;
    if (auto.checked) { if (Date.now() >= nextAt) void run(); else schedule((nextAt - Date.now()) / 1000); }
    tickClock();
  };
  document.addEventListener("visibilitychange", onVis);
  onDispose(stop);
  auto.addEventListener("change", () => { if (auto.checked) void run(); else clearTimeout(timer); tickClock(); });
  now.addEventListener("click", () => { void run(); });

  const root = h(
    "div",
    { class: "widget", role: "group", "aria-label": "Harga Bitcoin terkini" },
    h("div", { class: "grid2" }, h("div", {}, h("p", { class: "note" }, "BTC dalam USD"), usdEl), h("div", {}, h("p", { class: "note" }, "BTC dalam Rupiah"), idrEl)),
    meta,
    h("div", { class: "row" }, h("label", { class: "check", for: "lp-auto" }, auto, h("span", {}, `Segarkan otomatis tiap ${REFRESH_BASE_S} detik`)), now),
    next,
    status,
    ticksNote,
    chart.el,
    behind("jadwal penyegaran",
      h("p", {}, `Interval dasar ${REFRESH_BASE_S} detik, sama dengan TTL cache backend; menyegarkan lebih sering hanya mengembalikan jawaban cache yang sama. Saat gagal, jeda digandakan: ${[1, 2, 3, 4, 5].map(backoffSeconds).join(" → ")} detik (maksimum ${REFRESH_MAX_S}). Saat tab tidak terlihat, penyegaran dijeda (Page Visibility API).`)),
    eduNote(),
  );
  let tries = 0;
  const start = () => { if (root.isConnected) { seen = true; void run(); tickClock(); } else if (++tries < 100) window.setTimeout(start, 50); else stop(); };
  queueMicrotask(start);
  return root;
}

// ---------- Panel pipeline ----------
const OUTCOME: Record<PipelineState["log"][number]["outcome"], string> = {
  cache: "cache (tidak ke sumber)", upstream: "sumber utama", fallback: "sumber cadangan", sqlite: "data tersimpan (basi)", error: "galat",
};
const KIND: Record<string, string> = { btc_usd: "Harga BTC (USD)", usd_idr: "Kurs USD/IDR", xau_usd: "Harga emas (USD/troy ounce)", hashrate: "Hashrate (H/s, estimasi)", difficulty: "Difficulty (per penyesuaian)", fees_sat: "Fee per blok (sat, rata-rata harian)", fees_height: "Tinggi blok rata-rata (fee)" };

export function pipelineWidget(): HTMLElement {
  const out = h("div", { id: "pl-out" });
  const status = h("p", { class: "note", id: "pl-status", "aria-live": "polite" });
  const refresh = btn("pl-refresh", "Muat ulang keadaan pipeline");
  const draw = (p: PipelineState) => {
    out.replaceChildren(
      h("h3", {}, "1. Cache dalam memori backend"),
      p.cache.length
        ? grid("pl-cache", ["Kunci", "Umur", "TTL", "Kedaluwarsa dalam"], p.cache.map((c) => [c.key, `${num(c.age_s)} dtk`, `${num(c.ttl_s)} dtk`, `${num(Math.max(0, c.ttl_s - c.age_s))} dtk`]))
        : h("p", { class: "note", id: "pl-cache" }, "Cache kosong (backend baru dijalankan, atau semua entri kedaluwarsa)."),
      h("h3", {}, "2. Histori di SQLite"),
      h("p", { class: "note" }, `Berkas ${p.db.file}, ${num(p.db.bytes / 1024, 0)} KB. Harga terkini tersimpan: ${num(p.db.ticks.rows)} baris. Jejak pipeline: ${num(p.db.log_rows)} baris.`),
      p.db.series.length
        ? grid("pl-db", ["Deret", "Sumber", "Baris (hari)", "Rentang", "Diperbarui"], p.db.series.map((s) => [KIND[s.kind] ?? s.kind, s.source, num(s.rows), `${fmtDate(s.first_day)} – ${fmtDate(s.last_day)}`, `${fmtDate(s.updated_at)} ${clock(s.updated_at)}`]))
        : h("p", { class: "note", id: "pl-db" }, "Belum ada deret tersimpan. Buka grafik atau kalkulator agar backend mengambil dan menyimpan data."),
      h("h3", {}, "3. Jejak pengambilan (terbaru di atas)"),
      p.log.length
        ? grid("pl-log", ["Waktu", "Endpoint", "Hasil", "Sumber", "Durasi", "Keterangan"], p.log.map((x) => [clock(x.at), x.endpoint, h("span", { class: `outcome oc-${x.outcome}` }, OUTCOME[x.outcome] ?? x.outcome), x.source ?? "–", x.ms === null ? "–" : `${num(x.ms)} ms`, x.detail ?? ""]))
        : h("p", { class: "note", id: "pl-log" }, "Belum ada jejak."),
    );
  };
  const load = () => {
    status.textContent = "Memuat keadaan pipeline…";
    fetchPipeline().then((p) => { draw(p); status.textContent = `Keadaan pipeline pukul ${clock(Date.now() / 1000)}.`; })
      .catch((e) => { status.textContent = `${errorText(e)} Panel ini membaca backend lokal (lihat README).`; });
  };
  const onTick = () => { if (root.isConnected) load(); };
  refresh.addEventListener("click", load);
  window.addEventListener(TICK_EVENT, onTick);
  onDispose(() => window.removeEventListener(TICK_EVENT, onTick));
  const root = h("div", { class: "widget", role: "group", "aria-label": "Keadaan pipeline data harga" },
    h("ol", { class: "pipe-steps" },
      ...["Browser meminta ke backend lokal (bukan ke API pihak ketiga)", "Backend memeriksa cache (TTL)", "Satu pengambilan per kunci; permintaan bersamaan menunggu hasil yang sama", "Sumber utama → bila gagal, sumber cadangan (429/5xx dicoba ulang dengan jeda)", "Hasil dinormalisasi lalu disimpan ke SQLite (UPSERT)", "Bila semua sumber gagal: data tersimpan, ditandai BASI"].map((s) => h("li", {}, s))),
    h("div", { class: "row" }, refresh), status, out, eduNote());
  queueMicrotask(load);
  return root;
}

// ---------- Kurs USD/IDR ----------
const FX_VIEWS: { id: "1y" | "5y" | "max"; label: string; days: number | null }[] = [{ id: "1y", label: "1 tahun", days: 365 }, { id: "5y", label: "5 tahun", days: 5 * 365 }, { id: "max", label: "Sejak 2010", days: null }];

export function fxChartWidget(): HTMLElement {
  let view: (typeof FX_VIEWS)[number]["id"] = "max";
  let fx: LoadedFx | null = null;
  const status = h("p", { class: "note", id: "fx-status", "aria-live": "polite" });
  const summary = h("div", { id: "fx-summary" });
  const calc = h("div", { id: "fx-calc" });
  const src = h("div", { id: "fx-src" });
  const retry = btn("fx-retry", "Coba lagi");
  const errBox = h("div", { hidden: true }, retry);
  const chart = lineChart({ series: [], yFormat: (v) => `Rp${num(v)}`, xFormat: (t) => yearFmt.format(new Date(t * 1000)), label: "Grafik kurs belum dimuat" });
  const btns = FX_VIEWS.map((v) => {
    const b = h("button", { type: "button", class: "ghost", id: `fx-r-${v.id}`, "aria-pressed": v.id === view ? "true" : "false" }, v.label);
    b.addEventListener("click", () => { view = v.id; render(); });
    return b;
  });
  const render = () => {
    btns.forEach((b, i) => b.setAttribute("aria-pressed", FX_VIEWS[i].id === view ? "true" : "false"));
    if (!fx) return;
    const days = FX_VIEWS.find((v) => v.id === view)!.days;
    const lastT = fx.points[fx.points.length - 1].t;
    const pts = days === null ? fx.points : fx.points.filter((p) => p.t >= lastT - days * DAY);
    const s = summarize(pts)!;
    chart.update({ series: [{ id: "kurs", label: "Kurs", cls: "ln-lump", points: pts.map((p) => ({ t: p.t, v: p.p })) }], yFormat: (v) => `Rp${num(v)}`, xFormat: (t) => yearFmt.format(new Date(t * 1000)),
      label: `Kurs Rupiah per 1 USD, ${fmtDate(s.first.t)} sampai ${fmtDate(s.last.t)}: dari Rp${num(s.first.p)} ke Rp${num(s.last.p)} (${fmtPct(s.change)}), terendah Rp${num(s.min.p)}, tertinggi Rp${num(s.max.p)}.` });
    summary.replaceChildren(kv(
      row("Kurs pertama dalam rentang", `Rp${num(s.first.p)} per USD (${fmtDate(s.first.t)})`),
      row("Kurs terakhir", `Rp${num(s.last.p)} per USD (${fmtDate(s.last.t)})`),
      row("Perubahan", `${fmtPct(s.change)}: ${s.change > 0 ? "Rupiah MELEMAH (butuh lebih banyak Rupiah untuk 1 USD)" : s.change < 0 ? "Rupiah MENGUAT" : "tetap"}`),
      row("Jumlah titik", `${num(pts.length)} (hanya hari kerja penerbit kurs)`),
    ));
  };
  const showCalc = (prices: LoadedPrices) => {
    if (!fx || !prices.meta) return;
    const lastP = prices.points[prices.points.length - 1];
    const r = priceAt(fx.points, lastP.t);
    if (!r) return;
    calc.replaceChildren(h("p", { class: "result", id: "fx-calc-result" }, `Harga BTC dalam Rupiah pada ${fmtDate(lastP.t)} ≈ ${usdAuto(lastP.p)} × Rp${num(r.p)} (kurs ${fmtDate(r.t)}) = ${idr(lastP.p * r.p)}`),
      h("p", { class: "note" }, "Kurs referensi berbeda dengan kurs jual/beli bank atau bursa; harga Rupiah di bursa lokal juga dipengaruhi permintaan setempat, jadi angka ini perkiraan."));
  };
  const load = (force: boolean) => {
    status.textContent = "Memuat kurs…";
    errBox.hidden = true;
    loadFx(force).then((d) => {
      fx = d;
      status.textContent = `${num(d.points.length)} titik kurs dimuat.`;
      src.replaceChildren(sourceNote({ meta: d.meta }));
      render();
      loadPrices("max").then(showCalc).catch(() => undefined);
    }).catch((e) => { status.textContent = `${errorText(e)} Grafik kurs membutuhkan backend lokal (lihat README).`; errBox.hidden = false; });
  };
  retry.addEventListener("click", () => load(true));
  load(false);
  return h("div", { class: "widget", role: "group", "aria-label": "Kurs USD ke Rupiah" },
    h("div", { class: "row pc-ranges", role: "group", "aria-label": "Rentang waktu kurs" }, ...btns),
    status, errBox, chart.el, summary, calc, src, eduNote());
}

// ---------- DCA vs lump sum ----------
type Cur = "USD" | "IDR";
const DEFAULT_AMOUNT: Record<Cur, number> = { USD: 100, IDR: 1_500_000 };

export function compareWidget(): HTMLElement {
  let prices: LoadedPrices | null = null;
  let fx: LoadedFx | null = null;
  let idrPts: PricePoint[] | null = null;
  const cur = h("select", { id: "cmp-cur" }, h("option", { value: "USD" }, "USD"), h("option", { value: "IDR", disabled: true }, "Rupiah (memuat kurs…)")) as HTMLSelectElement;
  const amount = h("input", { type: "number", id: "cmp-amount", min: "1", step: "1", value: "100", inputmode: "decimal" }) as HTMLInputElement;
  const interval = h("select", { id: "cmp-interval" }, h("option", { value: "harian" }, "Harian"), h("option", { value: "mingguan", selected: true }, "Mingguan"), h("option", { value: "bulanan" }, "Bulanan")) as HTMLSelectElement;
  const start = h("input", { type: "date", id: "cmp-start" }) as HTMLInputElement;
  const end = h("input", { type: "date", id: "cmp-end" }) as HTMLInputElement;
  const amountLabel = h("span", {}, "Setoran per pembelian DCA (USD)");
  const status = h("p", { class: "note", id: "cmp-status", "aria-live": "polite" });
  const out = h("div", { id: "cmp-out", "aria-live": "polite" });
  const src = h("div");
  const retry = btn("cmp-retry", "Coba lagi");
  const illus = btn("cmp-illus", "Pakai data ILUSTRASI (bukan harga nyata)");
  const errBox = h("div", { hidden: true }, h("div", { class: "row" }, retry, illus));
  const chart = lineChart({ series: [], yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), label: "Grafik perbandingan belum dihitung", height: 280 });

  const money = (v: number) => (cur.value === "IDR" ? idr(v) : usd(v, 2));
  const points = (): PricePoint[] => {
    if (!prices) return [];
    if (cur.value !== "IDR" || !fx) return prices.points;
    idrPts ??= convertSeries(prices.points, fx.points).points;
    return idrPts;
  };

  const resultTable = (c: Comparison) => {
    const worst = (w: { t: number; ratio: number }) => (w.ratio < 0 ? `${fmtPct(w.ratio)} (${fmtDate(w.t)})` : "tidak pernah di bawah setoran");
    return grid("cmp-table", ["Ukuran", "DCA (dicicil)", "Lump sum (sekaligus)"], [
      ["Cara membeli", `${c.dca.purchases.length} × ${money(c.dca.purchases[0].usd)} (${interval.value})`, `1 × ${money(c.lump.invested)} pada ${fmtDate(c.lump.t)}`],
      ["Total setoran", money(c.dca.invested), money(c.lump.invested)],
      ["BTC terkumpul", fmtBtc(c.dca.btc), fmtBtc(c.lump.btc)],
      ["Rata-rata biaya per BTC", money(c.dca.avgCost), money(c.lump.price)],
      [`Nilai pada ${fmtDate(c.dca.endT)}`, money(c.dca.value), money(c.lump.value)],
      ["Perubahan", fmtPct(c.dca.change), fmtPct(c.lump.change)],
      ["Rugi di atas kertas terdalam", worst(c.dcaWorst), worst(c.lumpWorst)],
    ]);
  };

  const calc = () => {
    if (!prices) return;
    const pts = points();
    const inp = { amount: Number(amount.value), interval: interval.value as Interval, start: parseDate(start.value), end: parseDate(end.value) };
    const err = Number.isNaN(inp.start) || Number.isNaN(inp.end) ? "Isi tanggal mulai dan akhir." : validateDca(pts, inp);
    let c: Comparison | null = null;
    let msg = err;
    if (!err) { try { c = compareDcaLump(pts, inp); } catch (e) { msg = (e as Error).message; } }
    if (!c) {
      out.replaceChildren(h("p", { class: "result bad", id: "cmp-result" }, msg ?? "Tidak bisa dihitung."));
      chart.update({ series: [], yFormat: usdShort, xFormat: () => "", label: "Grafik perbandingan kosong", height: 280 });
      return;
    }
    const fxNote = cur.value === "IDR" && fx ? (() => {
      const a = priceAt(fx.points, c.lump.t), b = priceAt(fx.points, c.dca.endT);
      if (!a || !b) return "";
      const ch = b.p / a.p - 1;
      return h("p", { class: "note", id: "cmp-fx" }, `Kurs USD/IDR: Rp${num(a.p)} (${fmtDate(a.t)}) → Rp${num(b.p)} (${fmtDate(b.t)}), ${fmtPct(ch)}: Rupiah ${ch > 0 ? "melemah" : "menguat"}. Sebagian perubahan nilai dalam Rupiah berasal dari kurs, bukan dari harga BTC.`);
    })() : "";
    out.replaceChildren(
      h("p", { class: "result", id: "cmp-result" }, `Uang yang sama (${money(c.dca.invested)}). Pada ${fmtDate(c.dca.endT)}: DCA ${money(c.dca.value)} (${fmtPct(c.dca.change)}), lump sum ${money(c.lump.value)} (${fmtPct(c.lump.change)}). Selisih lump sum − DCA: ${c.diff >= 0 ? "+" : "−"}${money(Math.abs(c.diff))}.`),
      resultTable(c),
      h("p", { class: "note", id: "cmp-ahead" }, `Dalam rentang ini, nilai lump sum lebih tinggi daripada DCA pada ${numFmt({ maximumFractionDigits: 1 }).format(c.lumpAheadShare * 100)}% titik data. Bila tanggal mulai atau akhir digeser, urutan ini bisa berbalik; ini bukan petunjuk untuk masa depan.`),
      fxNote,
      h("p", { class: "note" }, "Penyederhanaan: tanpa biaya, spread, atau pajak. Uang DCA yang belum dibelikan dianggap diam (tanpa bunga). Lump sum mengandaikan seluruh uang sudah ada di awal."),
    );
    const sp = c.series;
    chart.update({
      series: [
        { id: "dca", label: "Nilai DCA", cls: "ln-value", points: sp.map((s) => ({ t: s.t, v: s.dcaValue })) },
        { id: "lump", label: "Nilai lump sum", cls: "ln-lump", points: sp.map((s) => ({ t: s.t, v: s.lumpValue })) },
        { id: "setor", label: "Setoran DCA", cls: "ln-invested", step: true, points: sp.map((s) => ({ t: s.t, v: s.dcaInvested })) },
      ],
      yFormat: cur.value === "IDR" ? idrShort : usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), height: 280,
      label: `${prices.meta ? "" : "ILUSTRASI, bukan harga nyata. "}Nilai DCA, nilai lump sum, dan setoran DCA dalam ${cur.value === "IDR" ? "Rupiah" : "USD"} dari ${fmtDate(c.lump.t)} sampai ${fmtDate(c.dca.endT)}: akhir DCA ${money(c.dca.value)}, lump sum ${money(c.lump.value)}.`,
    });
  };
  for (const el of [amount, interval, start, end]) { el.addEventListener("change", calc); el.addEventListener("input", calc); }
  cur.addEventListener("change", () => { amount.value = String(DEFAULT_AMOUNT[cur.value as Cur]); amountLabel.textContent = `Setoran per pembelian DCA (${cur.value === "IDR" ? "Rupiah" : "USD"})`; calc(); });

  const setPrices = (d: LoadedPrices) => {
    prices = d;
    idrPts = null;
    const first = d.points[0].t, last = d.points[d.points.length - 1].t;
    start.min = end.min = isoDate(first);
    start.max = end.max = isoDate(last);
    if (!start.value || parseDate(start.value) < first || parseDate(start.value) > last) start.value = isoDate(Math.max(first, last - 3 * 365 * DAY));
    if (!end.value || parseDate(end.value) > last || parseDate(end.value) < first) end.value = isoDate(last);
    status.textContent = `Data harga ${fmtDate(first)} sampai ${fmtDate(last)}.`;
    src.replaceChildren(sourceNote(d));
    errBox.hidden = true;
    if (!d.meta) { cur.value = "USD"; (cur.options[1] as HTMLOptionElement).disabled = true; cur.options[1].textContent = "Rupiah (tidak tersedia untuk data ILUSTRASI)"; amount.value = "100"; }
    calc();
  };
  const load = (force: boolean) => {
    status.textContent = "Memuat data harga…";
    loadPrices("max", force).then((d) => {
      setPrices(d);
      loadFx(force).then((f) => {
        if (!prices?.meta) return; // data ILUSTRASI dipilih sementara kurs dimuat
        fx = f; idrPts = null;
        const o = cur.options[1] as HTMLOptionElement;
        o.disabled = false; o.textContent = "Rupiah";
      }).catch((e) => { cur.options[1].textContent = "Rupiah (kurs gagal dimuat)"; status.textContent += ` Kurs gagal dimuat: ${errorText(e)}`; });
    }).catch((e) => { status.textContent = `${errorText(e)} Perbandingan membutuhkan data harga dari backend lokal (lihat README).`; errBox.hidden = false; });
  };
  retry.addEventListener("click", () => load(true));
  illus.addEventListener("click", () => { start.value = ""; end.value = ""; fx = null; setPrices(illustrationPrices()); });
  load(false);

  return h("div", { class: "widget", role: "group", "aria-label": "Perbandingan DCA dan lump sum" },
    h("div", { class: "grid2" },
      h("label", { for: "cmp-cur" }, "Mata uang setoran", cur),
      h("label", { for: "cmp-amount" }, amountLabel, amount),
      h("label", { for: "cmp-interval" }, "Interval DCA", interval),
      h("label", { for: "cmp-start" }, "Tanggal mulai", start),
      h("label", { for: "cmp-end" }, "Tanggal akhir (penilaian)", end)),
    status, errBox, out,
    h("div", { class: "pchart-legend", "aria-hidden": "true" }, h("span", { class: "lg ln-value" }, "Nilai DCA"), h("span", { class: "lg ln-lump" }, "Nilai lump sum"), h("span", { class: "lg ln-invested" }, "Setoran DCA")),
    chart.el,
    behind("rumus perbandingan",
      h("p", {}, "DCA: tiap tanggal jadwal, BTC = setoran ÷ harga. Lump sum: seluruh total setoran DCA dibelikan pada tanggal pembelian DCA pertama, dengan harga yang sama. Nilai = BTC × harga pada tanggal penilaian."),
      h("p", {}, "Rupiah: harga BTC dalam Rupiah = harga USD × kurs USD/IDR terakhir yang diketahui pada hari itu (akhir pekan memakai kurs hari kerja terakhir). Setoran Rupiah tetap, jadi jumlah USD yang dibelikan ikut berubah mengikuti kurs."),
      h("p", {}, "Rugi di atas kertas terdalam: nilai ÷ setoran − 1 yang paling rendah sepanjang rentang. Ini menunjukkan seberapa dalam nilai pernah turun di bawah uang yang sudah disetor.")),
    src, eduNote());
}
