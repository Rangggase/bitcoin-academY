// Visual Modul 4 Menengah: DCA vs lump sum. Grafik 2D utama (nilai DCA, nilai lump sum, setoran DCA) + kartu angka +
// lapisan 3D "dua jalur cahaya" sejajar di sepanjang sumbu waktu (three/rooms/raceRoom). Uang yang sama; lump sum dibeli
// pada tanggal dan harga pembelian DCA pertama (core/compare, sama dengan widget di Materi). Hanya USD di sini; Rupiah
// ada di widget Materi. SIMULASI EDUKATIF atas data masa lalu, bukan saran investasi. Tidak ada kunci di sini.
import { statusBadge } from "../../components/ui";
import { type Comparison, compareDcaLump } from "../../core/compare";
import { type Interval, validateDca } from "../../core/dca";
import type { RaceView } from "../../three/data/levelViews";
import { raceAt, raceView, sampleIdx } from "../../three/data/raceView";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { lineChart } from "../../ui/priceChart";
import { type LoadedPrices, eduNote, errorText, fmtBtc, fmtDate, fmtPct, illustrationPrices, loadPrices, sourceNote, usd, usdShort, yearFmt } from "../../ui/priceData";
import { type LevelVisual, placeLabels } from "./levelRoom";
import { type Span, fmt, numCard, setText, sourceLine, spanSelect, spanStart } from "./m4Shared";
import { numFmt } from "../../core/numfmt";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m4-menengah";
const TICK_MS = 100;
const PLAY_S = 8; // lama pemutaran (detik), berapa pun panjang rentangnya
const pct1 = (f: number) => `${numFmt({ maximumFractionDigits: 1 }).format(f * 100)}%`;
const money = (x: number) => usd(x, Math.abs(x) < 1000 ? 2 : 0);
const signed = (x: number) => `${x >= 0 ? "+" : "−"}${money(Math.abs(x))}`;

export function m4mVisual(stage: Stage): LevelVisual {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let data: LoadedPrices | null = null;
  let span: Span = "3y";
  let comp: Comparison | null = null;
  let idx: number[] = [];
  let head = 0;
  let acc = 0;
  let dataKey = "kosong";
  let base: RaceView | null = null;
  let timer: number | null = null;
  let note: string | null = null;
  let alive = true;
  let cursorAt: number | null = null;

  // ---------- Kendali ----------
  const amount = h("input", { type: "number", id: "m4mv-amount", min: "1", max: "1000000", step: "1", value: "100", inputmode: "decimal" }) as HTMLInputElement;
  const interval = h("select", { id: "m4mv-interval" }, h("option", { value: "harian" }, "Harian"), h("option", { value: "mingguan", selected: true }, "Mingguan"), h("option", { value: "bulanan" }, "Bulanan")) as HTMLSelectElement;
  const spanSel = spanSelect("m4mv-span", span);
  const playB = h("button", { type: "button", class: "btn", id: "m4mv-play", "aria-pressed": "false" }, "Putar");
  const endB = h("button", { type: "button", class: "ghost hud-btn", id: "m4mv-end" }, "Ke akhir");
  const log = h("input", { type: "checkbox", id: "m4mv-log" }) as HTMLInputElement;
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m4mv-status" });
  const retry = h("button", { type: "button", class: "ghost hud-btn", id: "m4mv-retry" }, "Coba lagi");
  const illus = h("button", { type: "button", class: "ghost hud-btn", id: "m4mv-illus" }, "Pakai data ILUSTRASI");
  const errBox = h("div", { id: "m4mv-error", hidden: true }, h("div", { class: "row" }, retry, illus));
  const badge = h("span", { class: "lr-head-badge" });

  const cDca = numCard("m4mv-dca", "Nilai DCA", "DCA");
  const cLump = numCard("m4mv-lump", "Nilai lump sum", "Lump");
  const cDiff = numCard("m4mv-diff", "Lump sum − DCA", "Selisih");
  const cInv = numCard("m4mv-inv", "Setoran DCA", "Setor");
  const cards = h("div", { class: "lr-cards", role: "group", "aria-label": "DCA vs lump sum (SIMULASI)" }, cDca.el, cLump.el, cDiff.el, cInv.el);

  const controls = h("div", { class: "lr-controls panel" },
    cards,
    h("div", { class: "lr-row3" },
      h("label", { for: "m4mv-amount", class: "lr-label" }, "USD per beli DCA", amount),
      h("label", { for: "m4mv-interval", class: "lr-label" }, "Interval", interval),
      h("label", { for: "m4mv-span", class: "lr-label" }, "Rentang", spanSel)),
    h("div", { class: "row lr-play" }, playB, endB),
    errBox,
    status);

  // ---------- Grafik 2D (utama) ----------
  const chartH = innerWidth < 600 || innerHeight < 820 ? 105 : 130;
  const chart = lineChart({ series: [], yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), label: "Grafik perbandingan belum dihitung", height: chartH });
  const src = h("span", { id: "m4mv-src" }, "Memuat data harga…");
  const headEl = h("div", { class: "lr-head panel", id: "m4mv-head", role: "group", "aria-label": "Grafik 2D: DCA vs lump sum" },
    h("div", { class: "lr-head-top" },
      h("div", { class: "pchart-legend lr-legend", "aria-hidden": "true" }, h("span", { class: "lg ln-value" }, h("span", { class: "lr-long" }, "Nilai "), "DCA"), h("span", { class: "lg ln-lump" }, h("span", { class: "lr-long" }, "Nilai lump sum"), h("span", { class: "lr-short" }, "Lump sum")), h("span", { class: "lg ln-invested" }, "Setoran", h("span", { class: "lr-long" }, " DCA"))),
      h("label", { class: "check lr-label", for: "m4mv-log" }, log, h("span", {}, "Skala log"))),
    chart.el, h("p", { class: "note lr-head-src" }, badge, " ", src), h("p", { class: "note lr-edu", id: "m4mv-edu" }, "Simulasi edukatif, bukan saran investasi."));

  const dataZ = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  // ---------- Hitung ----------
  function compute() {
    stop();
    if (!data) return;
    const pts = data.points;
    const last = pts[pts.length - 1].t;
    const inp = { amount: Number(amount.value), interval: interval.value as Interval, start: spanStart(pts, span), end: last };
    const err = validateDca(pts, inp);
    comp = null;
    note = err;
    if (!err) { try { comp = compareDcaLump(pts, inp); } catch (e) { note = (e as Error).message; } }
    if (comp) {
      idx = sampleIdx(comp.series.length);
      head = idx.length - 1;
      dataKey = `${span}|${inp.interval}|${inp.amount}|${data.meta ? data.meta.fetched_at : "ilustrasi"}|${pts.length}`;
      base = raceView(comp, idx, head, dataKey, !data.meta);
    } else { idx = []; head = 0; base = null; dataKey = `galat|${note}`; }
    drawChart();
    render(true);
  }

  function drawChart() {
    if (!data) return;
    const c = comp;
    const axes = `X: tanggal UTC · Y: USD, ${log.checked ? "log" : "linear"}.`;
    fill(src, ...sourceLine(data, axes));
    if (!c) { chart.update({ series: [], yFormat: usdShort, xFormat: () => "", label: "Grafik perbandingan kosong", height: chartH }); return; }
    // Titik cuplikan yang sama dengan jalur 3D (paling banyak 600, merata, awal dan akhir persis): grafik selebar
    // ±450 px tidak butuh lebih, dan kursor pemutaran tidak memaksa menggambar ulang ribuan titik.
    const sp = idx.map((i) => c.series[i]);
    chart.update({
      series: [
        { id: "dca", label: "Nilai DCA", cls: "ln-value", points: sp.map((s) => ({ t: s.t, v: s.dcaValue })) },
        { id: "lump", label: "Nilai lump sum", cls: "ln-lump", points: sp.map((s) => ({ t: s.t, v: s.lumpValue })) },
        { id: "setor", label: "Setoran DCA", cls: "ln-invested", step: true, points: sp.map((s) => ({ t: s.t, v: s.dcaInvested })) },
      ],
      log: log.checked, yFormat: usdShort, xFormat: (t) => yearFmt.format(new Date(t * 1000)), height: chartH, yTicks: 3,
      label: `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}Nilai DCA (cyan), nilai lump sum (oranye), dan setoran DCA (putus-putus) dalam USD, skala ${log.checked ? "logaritmik" : "linear"}, dari ${fmtDate(c.lump.t)} sampai ${fmtDate(c.dca.endT)}: akhir DCA ${money(c.dca.value)}, lump sum ${money(c.lump.value)}, total setoran ${money(c.dca.invested)}.`,
    });
    cursorAt = null;
  }

  // ---------- Gambar ----------
  function render(full: boolean) {
    if (base) stage.levelView(ROOM, { ...base, head });
    const a = comp ? raceAt(comp, idx[head] ?? 0) : null;
    setText(cDca.v, a ? money(a.dca) : "–");
    setText(cDca.s, a && a.invested > 0 ? `${fmtPct(a.dca / a.invested - 1)} dari setoran` : "");
    setText(cLump.v, a ? money(a.lump) : "–");
    setText(cLump.s, a ? `${fmtPct(a.lump / a.total - 1)} dari setoran` : "");
    setText(cDiff.v, a ? signed(a.diff) : "–");
    setText(cDiff.s, a ? (a.done && comp ? `lump sum di depan ${pct1(comp.lumpAheadShare)} titik` : fmtDate(a.t)) : "");
    setText(cInv.v, a ? money(a.invested) : "–");
    setText(cInv.s, a ? `dari ${money(a.total)}` : "");
    const ci = comp && head < idx.length - 1 ? head : null;
    if (ci !== cursorAt || full) { cursorAt = ci; chart.cursor(ci); }
    setText(playB, timer !== null ? "Jeda" : comp && head < idx.length - 1 && head > 0 ? "Lanjutkan" : "Putar");
    playB.setAttribute("aria-pressed", String(timer !== null));
    for (const b of [playB, endB]) (b as HTMLButtonElement).disabled = !comp;
    setText(status, note ?? statusText(a));
    status.classList.toggle("bad", !!note);
    if (!full) return;
    fill(badge, !data ? statusBadge("info", "Memuat data harga…") : data.meta ? statusBadge("simulasi", "SIMULASI atas harga historis") : statusBadge("ilustrasi", "ILUSTRASI: harga buatan"));
    fill(dataZ, ...dataBlocks());
    fill(fallback, fallbackSvg());
  }

  function statusText(a: ReturnType<typeof raceAt> | null): string {
    if (!data) return "Memuat data harga dari backend lokal…";
    if (!comp || !a) return "";
    if (!a.done) return `${fmtDate(a.t)}: ${a.diff >= 0 ? "lump sum" : "DCA"} di depan ${money(Math.abs(a.diff))} (DCA baru disetor ${money(a.invested)}).`;
    return `Akhir ${fmtDate(a.t)}: lump sum − DCA ${signed(a.diff)}; lump sum di depan pada ${pct1(comp.lumpAheadShare)} titik.`;
  }

  function dataBlocks(): HTMLElement[] {
    if (!data) return [h("p", { class: "note" }, "Data harga belum dimuat.")];
    const out: HTMLElement[] = [];
    const c = comp;
    if (c) {
      const worst = (w: { t: number; ratio: number }) => (w.ratio < 0 ? `${fmtPct(w.ratio)} (${fmtDate(w.t)})` : "tidak pernah di bawah setoran");
      // Sama persis dengan tabel widget Materi (dua desimal), agar keduanya bisa dicocokkan.
      const m2 = (x: number) => usd(x, 2);
      const rows: [string, string, string][] = [
        ["Cara membeli", `${fmt(c.dca.purchases.length)} × ${m2(c.dca.purchases[0].usd)} (${interval.value})`, `1 × ${m2(c.lump.invested)} pada ${fmtDate(c.lump.t)}`],
        ["Total setoran", m2(c.dca.invested), m2(c.lump.invested)],
        ["BTC terkumpul", fmtBtc(c.dca.btc), fmtBtc(c.lump.btc)],
        ["Rata-rata biaya per BTC", m2(c.dca.avgCost), m2(c.lump.price)],
        [`Nilai pada ${fmtDate(c.dca.endT)}`, m2(c.dca.value), m2(c.lump.value)],
        ["Perubahan", fmtPct(c.dca.change), fmtPct(c.lump.change)],
        ["Rugi di atas kertas terdalam", worst(c.dcaWorst), worst(c.lumpWorst)],
      ];
      const grid = (id: string, head: string[], body: string[][]) => h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel (bisa digulir)" },
        h("table", { class: "lr-table grid", id }, h("thead", {}, h("tr", {}, ...head.map((x) => h("th", { scope: "col" }, x)))),
          h("tbody", {}, ...body.map((r) => h("tr", {}, h("th", { scope: "row" }, r[0]), ...r.slice(1).map((x) => h("td", { class: "mono" }, x)))))));
      // Padanan tabel untuk kedua jalur: 13 titik merata dari awal sampai akhir.
      const n = c.series.length;
      const pick = [...new Set(Array.from({ length: Math.min(13, n) }, (_, k) => Math.round((k * (n - 1)) / Math.max(1, Math.min(13, n) - 1))))];
      out.push(
        h("h2", { class: "lr-sub" }, `DCA vs lump sum (SIMULASI${data.meta ? "" : ", data ILUSTRASI"})`),
        grid("m4mv-table", ["Ukuran", "DCA (dicicil)", "Lump sum (sekaligus)"], rows),
        h("p", { class: "note", id: "m4mv-ahead" }, `Nilai lump sum lebih tinggi daripada DCA pada ${pct1(c.lumpAheadShare)} titik data dalam rentang ini. Bila tanggal mulai atau akhir digeser, urutan ini bisa berbalik; ini bukan petunjuk untuk masa depan.`),
        h("h2", { class: "lr-sub" }, "Kedua jalur per titik waktu"),
        grid("m4mv-rows", ["Tanggal", "Setoran DCA", "Nilai DCA", "Nilai lump sum", "Lump − DCA"], pick.map((i) => {
          const a = raceAt(c, i);
          return [fmtDate(a.t), money(a.invested), money(a.dca), money(a.lump), signed(a.diff)];
        })),
        h("p", { class: "note" }, `Jalur 3D: atas = DCA (cyan), bawah = lump sum (oranye). Tinggi cahaya = nilai portofolio, linear, skala sama untuk kedua lajur (tinggi penuh = ${money(base?.maxV ?? 0)}). Garis putus-putus kuning = uang yang sudah disetor. Grafik 2D dan jalur 3D memakai titik cuplikan yang sama (paling banyak 600, merata; tanggal awal dan akhir persis); angka akhir, porsi "lump sum di depan", rugi terdalam, dan tabel ini dihitung dari deret harian penuh.`),
        h("p", { class: "note" }, "Penyederhanaan: tanpa biaya, spread, atau pajak. Uang DCA yang belum dibelikan dianggap diam (tanpa bunga). Lump sum mengandaikan seluruh uang sudah ada di awal. Perbandingan dalam Rupiah ada di widget Materi."),
      );
    }
    out.push(h("h2", { class: "lr-sub" }, "Sumber dan waktu pembaruan"), sourceNote(data), eduNote());
    return out;
  }

  function fallbackSvg(): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 480 220");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const c = comp;
    svg.setAttribute("aria-label", c ? `Ilustrasi 2D: dua lajur sejajar. Atas DCA, akhir ${money(c.dca.value)}; bawah lump sum, akhir ${money(c.lump.value)}; skala sama. Rincian di tabel zona Data.` : "Belum ada perbandingan.");
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
      if (text) el.textContent = text;
      svg.append(el);
    };
    if (!c || !base) return svg;
    const v = base;
    const step = Math.max(1, Math.ceil(v.t.length / 120));
    const lane = (vals: number[], y0: number, cls: string, label: string) => {
      add("line", { x1: 30, y1: y0, x2: 470, y2: y0, class: "fb-link" });
      const pts: string[] = [];
      for (let i = 0; i < v.t.length; i += step) pts.push(`${(30 + (i / (v.t.length - 1)) * 440).toFixed(1)},${(y0 - (vals[i] / v.maxV) * 80).toFixed(1)}`);
      pts.push(`470,${(y0 - (vals[v.t.length - 1] / v.maxV) * 80).toFixed(1)}`);
      add("polyline", { points: pts.join(" "), class: `fb-path ${cls}` });
      add("text", { x: 30, y: y0 - 84, class: "fb-text" }, label);
    };
    lane(v.dca, 100, "", "DCA");
    lane(v.lump, 205, "fb-secret", "Lump sum");
    return svg;
  }

  // ---------- Pemutaran ----------
  function stop() { if (timer !== null) { clearInterval(timer); timer = null; } }
  function tick() {
    if (!comp) { stop(); return; }
    const last = idx.length - 1;
    if (reduced) head = Math.min(last, head + Math.max(1, Math.ceil(last / 12)));
    else {
      acc += last / ((PLAY_S * 1000) / TICK_MS);
      const add = Math.floor(acc);
      acc -= add;
      head = Math.min(last, head + add);
    }
    if (head >= last) stop();
    render(false);
  }
  playB.addEventListener("click", () => {
    if (!comp) return;
    if (timer !== null) { stop(); render(false); return; }
    if (head >= idx.length - 1) head = 0;
    acc = 0;
    timer = window.setInterval(tick, reduced ? 600 : TICK_MS);
    render(false);
  });
  endB.addEventListener("click", () => { stop(); head = Math.max(0, idx.length - 1); render(false); });
  for (const el of [interval, spanSel]) el.addEventListener("change", () => { span = spanSel.value as Span; compute(); });
  amount.addEventListener("input", compute);
  log.addEventListener("change", () => { drawChart(); render(false); });

  // ---------- Data ----------
  const setData = (d: LoadedPrices) => { if (!alive) return; data = d; errBox.hidden = true; compute(); };
  const load = (force: boolean) => {
    note = null;
    setText(status, "Memuat data harga dari backend lokal…");
    loadPrices("max", force).then(setData).catch((e) => {
      if (!alive) return;
      note = `${errorText(e)} Visual membutuhkan backend lokal (lihat README), atau pakai data ILUSTRASI yang berlabel jelas.`;
      setText(status, note);
      status.classList.add("bad");
      setText(src, "Data harga belum tersedia.");
      errBox.hidden = false;
    });
  };
  retry.addEventListener("click", () => load(true));
  illus.addEventListener("click", () => setData(illustrationPrices()));

  // ---------- Label 3D ----------
  const tags = new Map<string, HTMLElement>();
  const tag = (k: string) => { let el = tags.get(k); if (!el) { el = h("span", { class: "lr-tag" }); tags.set(k, el); labels.append(el); } return el; };
  const RANK: Record<string, number> = { "val:dca": 0, "val:lump": 1, "lane:dca": 2, "lane:lump": 3, scale: 4, t0: 5, t1: 6 };
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${dataKey}|${head}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const r = comp ? raceAt(comp, idx[head] ?? 0) : null;
    const keys = [...a.keys()].sort((x, y) => (RANK[x] ?? 9) - (RANK[y] ?? 9));
    const items: { el: HTMLElement; x: number; y: number; visible: boolean; fixed?: boolean }[] = [];
    const used = new Set<string>();
    for (const k of keys) {
      const p = a.get(k)!;
      let text = "", on = false, secret = false, field = false;
      if (!r || !base) continue;
      if (k === "lane:dca") { text = "DCA (dicicil)"; on = true; }
      else if (k === "lane:lump") { text = "Lump sum (sekaligus)"; secret = true; }
      else if (k === "scale") { text = `skala sama · penuh = ${usdShort(base.maxV)}`; field = true; }
      else if (k === "val:dca") text = `${usdShort(r.dca)} · setor ${usdShort(r.invested)}`;
      else if (k === "val:lump") text = `${usdShort(r.lump)} · setor ${usdShort(r.total)}`;
      else if (k === "t0") { text = fmtDate(base.t[0]); field = true; }
      else if (k === "t1") { text = fmtDate(base.t[base.t.length - 1]); field = true; }
      else continue;
      const el = tag(k);
      used.add(k);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", on);
      el.classList.toggle("secret", secret);
      el.classList.toggle("lr-field", field);
      items.push({ el, x: p.x, y: p.y, visible: p.visible, fixed: k === "t0" || k === "t1" || k === "scale" });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (!comp || !key.startsWith("lane:")) return;
    const c = comp;
    note = null;
    setText(status, key === "lane:dca"
      ? `Lajur DCA: ${fmt(c.dca.purchases.length)} pembelian ${interval.value}, rata-rata biaya ${money(c.dca.avgCost)}/BTC, rugi di atas kertas terdalam ${c.dcaWorst.ratio < 0 ? fmtPct(c.dcaWorst.ratio) : "tidak pernah"}.`
      : `Lajur lump sum: satu pembelian ${money(c.lump.invested)} pada ${fmtDate(c.lump.t)} (harga ${money(c.lump.price)}), rugi di atas kertas terdalam ${c.lumpWorst.ratio < 0 ? fmtPct(c.lumpWorst.ratio) : "tidak pernah"}.`);
    status.classList.remove("bad");
  });

  render(true);
  load(false);
  return {
    controls, fallback, data: dataZ, labels, head: headEl,
    description: "Di atas: grafik 2D nilai portofolio dalam USD: garis cyan = DCA, garis oranye = lump sum, garis putus-putus = uang yang sudah disetor DCA; sumbu X tanggal UTC. Di bawahnya, lapisan 3D SIMULASI: dua lajur cahaya sejajar di sepanjang sumbu waktu yang sama. Lajur atas DCA (cyan), lajur bawah lump sum (oranye). Tinggi cahaya di atas alas lajur = nilai portofolio, dengan skala sama untuk kedua lajur. Garis putus-putus kuning di tiap lajur = uang yang sudah disetor: bertangga untuk DCA, penuh sejak awal untuk lump sum. Saat diputar, cahaya merambat dari kiri ke kanan dan garis tegak menandai tanggal yang sedang dibaca. Kartu angka menampilkan nilai DCA, nilai lump sum, selisihnya, dan setoran.",
    dispose: () => { alive = false; stop(); chart.dispose(); },
  };
}
