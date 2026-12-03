// Visual Modul 4 Pemula: grafik harga 2D (utama, akurat) + hasil DCA sebagai kartu angka + lapisan 3D koin yang
// terkumpul per periode (three/rooms/dcaRoom). Harga dari backend lokal (sumber publik, hanya baca); bila backend tidak
// terjangkau, pengguna bisa memilih data ILUSTRASI yang selalu berlabel. SIMULASI EDUKATIF, bukan saran investasi.
// Tidak ada kunci di sini.
import { statusBadge } from "../../components/ui";
import { DAY, type DcaResult, type Interval, type PricePoint, dca, summarize, validateDca } from "../../core/dca";
import { COL_UNIT, cumulativeBtc, dcaColumns, dcaProgress, nextColEnd } from "../../three/data/dcaView";
import type { DcaColView, DcaView } from "../../three/data/levelViews";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { lineChart } from "../../ui/priceChart";
import { type LoadedPrices, eduNote, errorText, fmtBtc, fmtDate, fmtPct, illustrationPrices, kv, loadPrices, row, sourceNote, usd, usdAuto, usdShort, yearFmt } from "../../ui/priceData";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m4-pemula";
/** Titik tanggal beli hanya bila jarang (mis. bulanan); lebih rapat dari ini titik menutupi garis harga. */
const MAX_MARKERS = 60;
const TICK_MS = 100; // 10 detak/detik: koin jatuh mulus di scene, DOM (kartu, status, penanda) cukup 10×/detik
const SPANS = [{ id: "1y", label: "1 tahun terakhir", years: 1 }, { id: "3y", label: "3 tahun terakhir", years: 3 }, { id: "5y", label: "5 tahun terakhir", years: 5 }, { id: "max", label: "Semua data", years: 0 }] as const;
type Span = (typeof SPANS)[number]["id"];
const fmt = (n: number) => n.toLocaleString("id-ID");
const btcShort = (b: number) => (b >= 1 ? b.toLocaleString("id-ID", { maximumFractionDigits: 3 }) : b.toLocaleString("id-ID", { maximumSignificantDigits: 3 }));
const utc = (iso: string) => `${new Date(iso).toLocaleString("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} UTC`;

export function m4pVisual(stage: Stage): LevelVisual {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let data: LoadedPrices | null = null;
  let span: Span = "3y";
  let res: DcaResult | null = null;
  let cum: number[] = [0];
  let cols: DcaColView[] = [];
  let coins: { col: number; btc: number }[] = [];
  let unit: 1 | 3 | 6 | 12 = 3;
  let maxColBtc = 0;
  let dataKey = "kosong";
  let rangePts: PricePoint[] = [];
  let pIdx: number[] = []; // indeks titik grafik untuk tiap pembelian (penanda pembaca)
  let shown = 0;
  let acc = 0;
  let timer: number | null = null;
  let note: string | null = null;
  let alive = true;

  // ---------- Kendali ----------
  const amount = h("input", { type: "number", id: "m4pv-amount", min: "1", max: "1000000", step: "1", value: "100", inputmode: "decimal" }) as HTMLInputElement;
  const interval = h("select", { id: "m4pv-interval" }, h("option", { value: "harian" }, "Harian"), h("option", { value: "mingguan", selected: true }, "Mingguan"), h("option", { value: "bulanan" }, "Bulanan")) as HTMLSelectElement;
  const spanSel = h("select", { id: "m4pv-span" }, ...SPANS.map((s) => h("option", { value: s.id, ...(s.id === span ? { selected: true } : {}) }, s.label))) as HTMLSelectElement;
  const playB = h("button", { type: "button", class: "btn", id: "m4pv-play", "aria-pressed": "false" }, "Putar");
  const colB = h("button", { type: "button", class: "ghost hud-btn", id: "m4pv-col" }, "Satu kolom");
  const endB = h("button", { type: "button", class: "ghost hud-btn", id: "m4pv-end" }, "Ke akhir");
  const log = h("input", { type: "checkbox", id: "m4pv-log" }) as HTMLInputElement;
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m4pv-status" });
  const retry = h("button", { type: "button", class: "ghost hud-btn", id: "m4pv-retry" }, "Coba lagi");
  const illus = h("button", { type: "button", class: "ghost hud-btn", id: "m4pv-illus" }, "Pakai data ILUSTRASI");
  const errBox = h("div", { id: "m4pv-error", hidden: true }, h("div", { class: "row" }, retry, illus));
  const badge = h("span", { class: "lr-head-badge" });

  const card = (id: string, label: string, short: string) => {
    const v = h("p", { class: "lr-card-v mono", id }, "–");
    const s = h("p", { class: "lr-card-s", id: `${id}-s` }, "");
    return { el: h("div", { class: "lr-card" }, h("p", { class: "lr-card-k" }, h("span", { class: "lr-long" }, label), h("span", { class: "lr-short", "aria-hidden": "true" }, short)), v, s), v, s };
  };
  const cInv = card("m4pv-invested", "Total disetor", "Disetor");
  const cBtc = card("m4pv-btc", "BTC terkumpul", "BTC");
  const cVal = card("m4pv-value", "Nilai portofolio", "Nilai");
  const cChg = card("m4pv-change", "Perubahan", "Ubah");
  const cards = h("div", { class: "lr-cards", role: "group", "aria-label": "Hasil DCA (SIMULASI)", "aria-live": "off" }, cInv.el, cBtc.el, cVal.el, cChg.el);

  const controls = h("div", { class: "lr-controls panel" },
    cards,
    h("div", { class: "lr-row3" },
      h("label", { for: "m4pv-amount", class: "lr-label" }, "USD per beli", amount),
      h("label", { for: "m4pv-interval", class: "lr-label" }, "Interval", interval),
      h("label", { for: "m4pv-span", class: "lr-label" }, "Rentang", spanSel)),
    h("div", { class: "row lr-play" }, playB, colB, endB),
    errBox,
    status);

  // ---------- Grafik 2D (utama) ----------
  const chartH = innerWidth < 600 || innerHeight < 820 ? 105 : 130;
  const chart = lineChart({ series: [], yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), label: "Grafik harga belum dimuat", height: chartH });
  const headTitle = h("p", { class: "hud-label", id: "m4pv-title" }, "Harga BTC · USD per BTC");
  const src = h("span", { id: "m4pv-src" }, "Memuat data harga…");
  const head = h("div", { class: "lr-head panel", id: "m4pv-head", role: "group", "aria-label": "Grafik harga 2D" },
    h("div", { class: "lr-head-top" }, headTitle, h("label", { class: "check lr-label", for: "m4pv-log" }, log, h("span", {}, "Skala log"))),
    chart.el, h("p", { class: "note lr-head-src" }, badge, " ", src), h("p", { class: "note lr-edu", id: "m4pv-edu" }, "Simulasi edukatif, bukan saran investasi."));

  const dataZ = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  // ---------- Hitung ----------
  function compute() {
    stop();
    if (!data) return;
    const pts = data.points;
    const first = pts[0].t, last = pts[pts.length - 1].t;
    const sp = SPANS.find((s) => s.id === span)!;
    const start = sp.years ? Math.max(first, last - sp.years * 365 * DAY) : first;
    const inp = { amount: Number(amount.value), interval: interval.value as Interval, start, end: last };
    const err = validateDca(pts, inp);
    rangePts = pts.filter((p) => p.t >= Math.floor(start / DAY) * DAY && p.t <= last);
    if (err) {
      note = err; res = null; cols = []; coins = []; cum = [0]; maxColBtc = 0; shown = 0; pIdx = [];
      dataKey = `galat|${err}`;
    } else {
      note = null;
      res = dca(pts, inp);
      cum = cumulativeBtc(res);
      const c = dcaColumns(res, start, last);
      cols = c.cols; coins = c.coins; unit = c.m;
      maxColBtc = Math.max(0, ...cols.map((x) => x.btc));
      shown = coins.length;
      dataKey = `${span}|${inp.interval}|${inp.amount}|${data.meta ? data.meta.fetched_at : "ilustrasi"}|${pts.length}`;
      // Penanda pembaca: titik grafik yang harganya dipakai tiap pembelian.
      let j = 0;
      pIdx = res.purchases.map((p) => { while (j + 1 < rangePts.length && rangePts[j + 1].t <= p.priceT) j++; return j; });
    }
    drawChart();
    render(true);
  }

  function drawChart() {
    if (!data) return;
    const s = summarize(rangePts);
    const ill = data.meta ? "" : "ILUSTRASI, bukan harga nyata. ";
    const n = res?.purchases.length ?? 0;
    chart.update({
      series: [{ id: "harga", label: "Harga", cls: "ln-price", area: true, points: rangePts.map((p) => ({ t: p.t, v: p.p })) }],
      log: log.checked, yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), height: chartH, yTicks: 3,
      markers: res && n <= MAX_MARKERS ? res.purchases.map((p) => ({ t: p.priceT, v: p.price })) : [],
      label: s ? `${ill}Grafik harga BTC dalam USD per BTC (skala ${log.checked ? "logaritmik" : "linear"}), ${fmtDate(s.first.t)} sampai ${fmtDate(s.last.t)}: dari ${usdAuto(s.first.p)} ke ${usdAuto(s.last.p)} (${fmtPct(s.change)}), terendah ${usdAuto(s.min.p)}, tertinggi ${usdAuto(s.max.p)}.${n ? ` ${fmt(n)} tanggal beli DCA${n <= MAX_MARKERS ? " ditandai titik oranye" : ""}.` : ""}` : "Grafik kosong",
    });
    const m = data.meta;
    const axes = `X: tanggal UTC · Y: USD/BTC, ${log.checked ? "log" : "linear"}${n && n <= MAX_MARKERS ? " · titik = tanggal beli" : ""}.`;
    if (!m) fill(src, h("b", { class: "bad" }, "DATA ILUSTRASI: deret acak buatan, BUKAN harga Bitcoin. "), axes);
    else fill(src, `Sumber: ${m.source_label} · diambil ${utc(m.fetched_at)} · `, m.stale ? h("b", { class: "bad", "data-stale": "1" }, `DATA BASI${m.stored_at ? ` (tersimpan ${utc(m.stored_at)})` : ""} · `) : "", m.truncated ? "hanya 365 hari terakhir · " : "", axes);
  }

  // ---------- Gambar ----------
  const view = (): DcaView => ({ kind: "dca", dataKey, cols, coins, shown, maxColBtc, illustration: !!data && !data.meta });

  let cursorAt: number | null = null;
  /** Tulis teks hanya bila berubah (menulis DOM memicu layout; pemutaran memanggil ini 10×/detik). */
  const setText = (el: HTMLElement, t: string) => { if (el.textContent !== t) el.textContent = t; };
  function render(full: boolean) {
    stage.levelView(ROOM, view());
    const g = res ? dcaProgress(res, cum, shown) : null;
    const money = (x: number) => usd(x, Math.abs(x) < 1000 ? 2 : 0);
    setText(cInv.v, g ? money(g.invested) : "–");
    setText(cInv.s, g ? `${fmt(g.k)}/${fmt(g.n)} pembelian` : "");
    setText(cBtc.v, g ? btcShort(g.btc) : "–");
    setText(cBtc.s, g ? `BTC · rata-rata ${g.btc > 0 ? usdShort(g.invested / g.btc) : "–"}` : "");
    setText(cVal.v, g ? money(g.value) : "–");
    setText(cVal.s, g ? `${fmtDate(g.valueT)} · ${usdShort(g.price)}/BTC` : "");
    setText(cChg.v, g ? fmtPct(g.change) : "–");
    setText(cChg.s, g ? (g.done ? "nilai ÷ disetor − 1" : "sementara") : "");
    cChg.v.classList.toggle("bad", !!g && g.change < 0);
    const ci = res && shown > 0 && shown < res.purchases.length ? pIdx[shown - 1] : null;
    if (ci !== cursorAt || full) { cursorAt = ci; chart.cursor(ci); }
    setText(playB, timer !== null ? "Jeda" : res && shown < res.purchases.length && shown > 0 ? "Lanjutkan" : "Putar");
    playB.setAttribute("aria-pressed", String(timer !== null));
    for (const b of [playB, colB, endB]) (b as HTMLButtonElement).disabled = !res;
    setText(status, note ?? statusText());
    status.classList.toggle("bad", !!note);
    if (!full) return;
    fill(badge, !data ? statusBadge("info", "Memuat data harga…") : data.meta ? statusBadge("simulasi", "SIMULASI DCA atas harga historis") : statusBadge("ilustrasi", "ILUSTRASI: harga buatan"));
    fill(dataZ, ...dataBlocks());
    fill(fallback, fallbackSvg());
  }

  function statusText(): string {
    if (!data) return "Memuat data harga dari backend lokal…";
    if (!res) return "";
    const n = res.purchases.length;
    if (shown === 0) return `Siap: ${fmt(n)} pembelian, ${cols.length} kolom (satu kolom = satu ${COL_UNIT[unit]}).`;
    if (shown < n) {
      const p = res.purchases[shown - 1];
      return `Pembelian ke-${fmt(shown)} (${fmtDate(p.t)}): ${usd(p.usd, 2)} ÷ ${usdAuto(p.price)} = ${btcShort(p.btc)} BTC masuk ke kolom ${cols[coins[shown - 1].col].label}.`;
    }
    const big = cols.reduce((a, c) => (c.btc > a.btc ? c : a), cols[0]);
    return `Selesai: ${fmt(n)} pembelian. Kolom tertinggi: ${big.label} (harga lebih rendah).`;
  }

  function dataBlocks(): HTMLElement[] {
    if (!data) return [h("p", { class: "note" }, "Data harga belum dimuat.")];
    const s = summarize(rangePts);
    const out: HTMLElement[] = [];
    if (res) {
      out.push(
        h("h2", { class: "lr-sub" }, `Hasil DCA (SIMULASI${data.meta ? "" : ", data ILUSTRASI"})`),
        kv(
          row("Total disetor", usd(res.invested, 2)),
          row("BTC terkumpul", fmtBtc(res.btc)),
          row("Nilai portofolio", `${usd(res.value, 2)} (harga ${usdAuto(res.endPrice)} pada ${fmtDate(res.endT)})`),
          row("Persentase perubahan", fmtPct(res.change)),
          row("Rata-rata biaya per BTC", usdAuto(res.avgCost)),
          row("Jumlah pembelian", `${fmt(res.purchases.length)} × ${usd(Number(amount.value), 2)} (${interval.value})${res.skipped ? `, ${res.skipped} tanggal sebelum data pertama dilewati` : ""}`),
        ),
        h("p", { class: "note" }, "Angka ini sama dengan kalkulator DCA di Materi (fungsi yang sama). Penyederhanaan: tanpa biaya transaksi, spread, atau pajak."),
        h("h2", { class: "lr-sub" }, `Tumpukan koin: satu kolom = satu ${COL_UNIT[unit]}`),
        h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel kolom koin (bisa digulir)" },
          h("table", { class: "lr-table grid", id: "m4pv-cols" },
            h("thead", {}, h("tr", {}, ...["Kolom", "Beli", "USD", "BTC", "Harga terendah – tertinggi"].map((x) => h("th", { scope: "col" }, x)))),
            h("tbody", {}, ...cols.map((c, i) => h("tr", { "data-col": String(i) }, h("th", { scope: "row" }, c.label), h("td", { class: "mono" }, fmt(c.count)), h("td", { class: "mono" }, usd(c.usd)), h("td", { class: "mono" }, c.count ? btcShort(c.btc) : "0"), h("td", { class: "mono" }, c.count ? `${usdShort(c.minPrice)} – ${usdShort(c.maxPrice)}` : "–")))))),
        h("p", { class: "note" }, `Tinggi tumpukan 3D = BTC yang dibeli di kolom itu (linear; garis putus-putus = kolom terbesar, ${btcShort(maxColBtc)} BTC). Setiap koin = satu pembelian; tebalnya sebanding dengan BTC yang didapat. Nominal tetap membeli lebih banyak BTC saat harga rendah.`),
      );
      if (res.maxGapDays >= 2) out.push(h("p", { class: "note", id: "m4pv-gap" }, `Catatan data: sebagian tanggal beli tidak punya harga harian; dipakai harga terakhir yang tercatat (jarak terjauh ${Math.round(res.maxGapDays)} hari).`));
    }
    if (s) out.push(
      h("h2", { class: "lr-sub" }, "Harga dalam rentang (data grafik)"),
      kv(
        row("Pertama", `${usdAuto(s.first.p)} (${fmtDate(s.first.t)})`),
        row("Terakhir", `${usdAuto(s.last.p)} (${fmtDate(s.last.t)})`),
        row("Terendah", `${usdAuto(s.min.p)} (${fmtDate(s.min.t)})`),
        row("Tertinggi", `${usdAuto(s.max.p)} (${fmtDate(s.max.t)})`),
        row("Perubahan", fmtPct(s.change)),
        row("Titik data", fmt(rangePts.length)),
      ));
    out.push(h("h2", { class: "lr-sub" }, "Sumber dan waktu pembaruan"), sourceNote(data), eduNote());
    return out;
  }

  function fallbackSvg(): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 480 220");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", cols.length ? `Ilustrasi 2D: ${cols.length} kolom BTC yang dibeli per ${COL_UNIT[unit]}, tertinggi ${btcShort(maxColBtc)} BTC. Rincian ada di tabel zona Data.` : "Belum ada hasil DCA.");
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
      if (text) el.textContent = text;
      svg.append(el);
    };
    add("line", { x1: 30, y1: 190, x2: 470, y2: 190, class: "fb-link" });
    const w = 440 / Math.max(1, cols.length);
    cols.forEach((c, i) => {
      const hh = maxColBtc > 0 ? (c.btc / maxColBtc) * 160 : 0;
      add("rect", { x: 30 + i * w + w * 0.1, y: 190 - hh, width: w * 0.8, height: Math.max(0.5, hh), class: "fb-block" });
    });
    if (cols.length) {
      add("text", { x: 30, y: 208, class: "fb-text" }, cols[0].short);
      add("text", { x: 470, y: 208, "text-anchor": "end", class: "fb-text" }, cols[cols.length - 1].short);
      add("text", { x: 30, y: 22, class: "fb-text" }, `maks ${btcShort(maxColBtc)} BTC per ${COL_UNIT[unit]}`);
    }
    return svg;
  }

  // ---------- Pemutaran ----------
  function stop() { if (timer !== null) { clearInterval(timer); timer = null; } }
  function tick() {
    if (!res) { stop(); return; }
    const n = res.purchases.length;
    if (reduced) shown = nextColEnd(coins, shown);
    else {
      const dur = Math.min(10, Math.max(3, n * 0.2)); // detik untuk seluruh pemutaran
      acc += (n * TICK_MS) / (dur * 1000);
      const add = Math.floor(acc);
      acc -= add;
      shown = Math.min(n, shown + add);
    }
    if (shown >= n) stop();
    render(false);
  }
  playB.addEventListener("click", () => {
    if (!res) return;
    if (timer !== null) { stop(); render(false); return; }
    if (shown >= res.purchases.length) shown = 0;
    acc = 0;
    timer = window.setInterval(tick, reduced ? 600 : TICK_MS);
    render(false);
  });
  colB.addEventListener("click", () => { stop(); shown = nextColEnd(coins, shown); render(false); });
  endB.addEventListener("click", () => { stop(); if (res) shown = res.purchases.length; render(false); });
  for (const el of [amount, interval, spanSel]) el.addEventListener("change", () => { span = spanSel.value as Span; compute(); });
  amount.addEventListener("input", compute);
  log.addEventListener("change", () => { drawChart(); render(false); });

  // ---------- Data ----------
  const setData = (d: LoadedPrices) => { if (!alive) return; data = d; errBox.hidden = true; compute(); };
  const load = (force: boolean) => {
    note = null;
    fill(status, "Memuat data harga dari backend lokal…");
    loadPrices("max", force).then(setData).catch((e) => {
      if (!alive) return;
      note = `${errorText(e)} Visual membutuhkan backend lokal (lihat README), atau pakai data ILUSTRASI yang berlabel jelas.`;
      fill(status, note);
      status.classList.add("bad");
      fill(src, "Data harga belum tersedia.");
      errBox.hidden = false;
    });
  };
  retry.addEventListener("click", () => load(true));
  illus.addEventListener("click", () => setData(illustrationPrices()));

  // ---------- Label 3D ----------
  const tags = new Map<string, HTMLElement>();
  const tag = (k: string) => { let el = tags.get(k); if (!el) { el = h("span", { class: "lr-tag" }); tags.set(k, el); labels.append(el); } return el; };
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${dataKey}|${shown}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const cur = shown > 0 && shown < coins.length ? coins[shown - 1].col : -1;
    const rank = (k: string) => (k === "drop" ? 0 : k === "max" ? 1 : k === `col:${cur}` ? 2 : k === "col:0" ? 3 : k === `col:${cols.length - 1}` ? 4 : 5);
    // Label kolom: pertama, terakhir, yang sedang diisi, dan tiap kolom ke-`stride` (sisanya di tabel zona Data).
    const stride = Math.max(1, Math.ceil(cols.length / 4));
    const showCol = (i: number) => i === cur || i === cols.length - 1 || (i % stride === 0 && cols.length - 1 - i >= stride / 2);
    const keys = [...a.keys()].sort((x, y) => rank(x) - rank(y));
    const items: { el: HTMLElement; x: number; y: number; visible: boolean; fixed?: boolean }[] = [];
    const used = new Set<string>();
    for (const k of keys) {
      const p = a.get(k)!;
      let text = "", on = false, secret = false, field = false;
      if (k === "max") { text = `${btcShort(maxColBtc)} BTC per ${COL_UNIT[unit]} (kolom terbesar)`; field = true; }
      else if (k.startsWith("col:")) { const i = Number(k.slice(4)); const c = cols[i]; if (!c || !showCol(i)) continue; text = c.short; on = i === cur; field = !on; }
      else if (k === "drop" && res && shown > 0 && shown < coins.length) { const pu = res.purchases[shown - 1]; text = `Beli ke-${fmt(shown)}: +${btcShort(pu.btc)} BTC @ ${usdShort(pu.price)}`; secret = true; }
      else continue;
      const el = tag(k);
      used.add(k);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", on);
      el.classList.toggle("secret", secret);
      el.classList.toggle("lr-field", field);
      items.push({ el, x: p.x, y: p.y, visible: p.visible, fixed: k.startsWith("col:") });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (!key.startsWith("col:")) return;
    const c = cols[Number(key.slice(4))];
    if (!c) return;
    note = null;
    fill(status, c.count ? `${c.label}: ${fmt(c.count)} pembelian, ${usd(c.usd)} disetor, ${btcShort(c.btc)} BTC, harga ${usdShort(c.minPrice)} – ${usdShort(c.maxPrice)}.` : `${c.label}: tidak ada pembelian di rentang ini.`);
    status.classList.remove("bad");
  });

  render(true);
  load(false);
  return {
    controls, fallback, data: dataZ, labels, head,
    description: "Di atas: grafik harga 2D (garis cyan dengan gradasi), sumbu X tanggal UTC dan sumbu Y USD per BTC; titik oranye menandai tanggal beli DCA bila jumlahnya sedikit. Di bawahnya, lapisan 3D SIMULASI: deretan kolom koin, satu kolom per bulan, kuartal, semester, atau tahun. Setiap pembelian adalah satu koin oranye; tebalnya sebanding dengan BTC yang didapat, sehingga tinggi tumpukan sama dengan BTC yang dibeli di kolom itu. Kolom di periode harga rendah lebih tinggi. Sumbu kiri dari 0 sampai kolom terbesar (garis putus-putus). Saat diputar, koin jatuh ke kolomnya satu per satu dan alas kolom yang sedang diisi menyala. Kartu angka di panel menampilkan total disetor, BTC terkumpul, nilai portofolio, dan persentase perubahan.",
    dispose: () => { alive = false; stop(); chart.dispose(); },
  };
}
