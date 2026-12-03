// Visual Modul 4 Mahir: volatilitas dan drawdown. Grafik 2D utama (volatilitas bergulir satu jendela ATAU drawdown) +
// kartu angka + lapisan 3D "permukaan (terrain) volatilitas dengan sumbu waktu, periode, dan nilai; drawdown sebagai
// lembah" (three/rooms/volRoom). Semua angka = DESKRIPSI DATA MASA LALU: bukan prediksi, bukan sinyal, bukan saran
// investasi. Periode analisis sama dengan widget Materi (ui/riskPeriods). Tidak ada kunci di sini.
import { statusBadge } from "../../components/ui";
import { DAY } from "../../core/dca";
import { regularize, riskSummary } from "../../core/risk";
import { type VolSurface, type VolView, colIdx, niceScale, volAt, volSurface, volView } from "../../three/data/volView";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { lineChart } from "../../ui/priceChart";
import { type LoadedPrices, eduNote, errorText, fmtDate, illustrationPrices, loadPrices, sourceNote, yearFmt } from "../../ui/priceData";
import { type Period, type PeriodId, periods } from "../../ui/riskPeriods";
import { type LevelVisual, placeLabels } from "./levelRoom";
import { fmt, numCard, setText, sourceLine } from "./m4Shared";
import { numFmt } from "../../core/numfmt";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m4-mahir";
const MAX_COLS = 400;
const nf = (v: number, d = 1) => numFmt({ maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
const pct = (f: number, d = 1) => `${f < 0 ? "−" : ""}${nf(Math.abs(f * 100), d)}%`;
const pct0 = (f: number) => pct(f, 0);
const monthFmt = new Intl.DateTimeFormat("id-ID", { month: "short", year: "numeric", timeZone: "UTC" });
const mon = (t: number) => monthFmt.format(new Date(t * 1000));

export function m4aVisual(stage: Stage): LevelVisual {
  let data: LoadedPrices | null = null;
  let pid: PeriodId = "1y";
  let period: Period | null = null;
  let surf: VolSurface | null = null;
  let annual = NaN;
  let cols: number[] = [];
  let sel = 0;
  let cur = 0; // indeks kolom cuplikan
  let scale = { top: 1, step: 0.5 };
  let dataKey = "kosong";
  let note: string | null = null;
  let staleNote = "";
  let alive = true;
  let base: VolView | null = null;
  let baseKey = "";

  // ---------- Kendali ----------
  const perSel = h("select", { id: "m4av-period" }) as HTMLSelectElement;
  const winSel = h("select", { id: "m4av-win" }) as HTMLSelectElement;
  const date = h("input", { type: "range", id: "m4av-date", min: "0", max: "0", step: "1", value: "0" }) as HTMLInputElement;
  const troughB = h("button", { type: "button", class: "ghost hud-btn", id: "m4av-trough" }, "Ke lembah terdalam");
  const peakB = h("button", { type: "button", class: "ghost hud-btn", id: "m4av-peak" }, "Ke puncak volatilitas");
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m4av-status" });
  const retry = h("button", { type: "button", class: "ghost hud-btn", id: "m4av-retry" }, "Coba lagi");
  const illus = h("button", { type: "button", class: "ghost hud-btn", id: "m4av-illus" }, "Pakai data ILUSTRASI");
  const errBox = h("div", { id: "m4av-error", hidden: true }, h("div", { class: "row" }, retry, illus));
  const badge = h("span", { class: "lr-head-badge" });
  const modeVol = h("input", { type: "radio", name: "m4av-mode", id: "m4av-mode-vol", value: "vol", checked: true }) as HTMLInputElement;
  const modeDd = h("input", { type: "radio", name: "m4av-mode", id: "m4av-mode-dd", value: "dd" }) as HTMLInputElement;

  const cAnn = numCard("m4av-ann", "Volatilitas periode", "Vol periode");
  const cVol = numCard("m4av-vol", "Volatilitas jendela", "Vol jendela");
  const cDd = numCard("m4av-dd", "Drawdown", "DD");
  const cMax = numCard("m4av-max", "Max drawdown", "Max DD");
  const cards = h("div", { class: "lr-cards", role: "group", "aria-label": "Volatilitas dan drawdown (data masa lalu)" }, cAnn.el, cVol.el, cDd.el, cMax.el);

  const controls = h("div", { class: "lr-controls panel" },
    cards,
    h("div", { class: "lr-row3" },
      h("label", { for: "m4av-period", class: "lr-label" }, "Periode", perSel),
      h("label", { for: "m4av-win", class: "lr-label" }, "Jendela disorot", winSel),
      h("label", { for: "m4av-date", class: "lr-label" }, h("span", { class: "lr-long" }, "Tanggal dibaca"), h("span", { class: "lr-short" }, "Tanggal"), date)),
    h("div", { class: "row lr-play" }, troughB, peakB),
    errBox,
    status);

  // ---------- Grafik 2D (utama) ----------
  const chartH = innerWidth < 600 || innerHeight < 820 ? 105 : 130;
  const xYear = (t: number) => yearFmt.format(new Date(t * 1000));
  const chart = lineChart({ series: [], yFormat: pct0, xFormat: xYear, label: "Grafik belum dihitung", height: chartH });
  const src = h("span", { id: "m4av-src" }, "Memuat data harga…");
  const legend = h("div", { class: "pchart-legend lr-legend", "aria-hidden": "true" });
  const headEl = h("div", { class: "lr-head panel", id: "m4av-head", role: "group", "aria-label": "Grafik 2D: volatilitas atau drawdown" },
    h("div", { class: "lr-head-top" },
      h("div", { class: "row lr-seg", role: "radiogroup", "aria-label": "Isi grafik 2D" },
        h("label", { class: "check lr-label", for: "m4av-mode-vol" }, modeVol, h("span", {}, "Volatilitas")),
        h("label", { class: "check lr-label", for: "m4av-mode-dd" }, modeDd, h("span", {}, "Drawdown"))),
      legend),
    chart.el, h("p", { class: "note lr-head-src" }, badge, " ", src), h("p", { class: "note lr-edu", id: "m4av-edu" }, "Simulasi edukatif, bukan saran investasi."));

  const dataZ = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  // ---------- Hitung ----------
  function compute() {
    if (!data) return;
    const ps = periods(data.points);
    if (!ps.some((p) => p.id === pid)) pid = ps[0].id;
    fill(perSel, ...ps.map((p) => h("option", { value: p.id, ...(p.id === pid ? { selected: true } : {}) }, p.label)));
    const per = ps.find((p) => p.id === pid)!;
    period = per;
    const g = regularize(data.points, per.start, per.end, per.stepDays);
    staleNote = g.maxStaleDays > 0 ? `Grid ${per.stepDays === 1 ? "harian" : "mingguan"}: tanggal tanpa harga memakai harga terakhir (paling lama ${g.maxStaleDays} hari sebelumnya).` : "";
    note = null;
    const prevLabel = surf?.rows[sel]?.win.label ?? null; // jendela yang disorot sebelum periode diganti
    try {
      surf = volSurface(g.points, per.stepDays);
      annual = riskSummary(g.points, per.stepDays).vol;
    } catch (e) { surf = null; note = (e as Error).message; }
    if (surf) {
      const def = surf.rows.findIndex((r) => r.win.n === (per.stepDays === 1 ? 30 : 13));
      fill(winSel, ...surf.rows.map((r, i) => h("option", { value: String(i) }, r.win.label)));
      const keep = prevLabel === null ? -1 : surf.rows.findIndex((r) => r.win.label === prevLabel);
      sel = keep >= 0 ? keep : Math.max(0, def);
      winSel.value = String(sel);
      cols = colIdx(surf.t.length, MAX_COLS);
      cur = cols.length - 1;
      scale = niceScale(surf.maxVol.v);
      date.max = String(cols.length - 1);
      date.value = String(cur);
      dataKey = `${pid}|${data.meta ? data.meta.fetched_at : "ilustrasi"}|${data.points.length}`;
    } else { cols = []; dataKey = `galat|${note}`; }
    drawChart();
    render(true);
  }

  function drawChart() {
    if (!data) return;
    const dd = modeDd.checked;
    const s = surf;
    fill(src, ...sourceLine(data, dd ? "X: tanggal UTC · Y: harga ÷ puncak sebelumnya − 1 (%), linear." : `X: tanggal UTC · Y: volatilitas tahunan (%), linear${period ? `, return ${period.stepDays === 1 ? "harian × √365" : "mingguan × √(365/7)"}` : ""}.`));
    fill(legend, dd ? h("span", { class: "lg ln-dd" }, "Drawdown") : h("span", { class: "lg ln-value" }, s ? `Volatilitas ${s.rows[sel].win.label}` : "Volatilitas"));
    if (!s) { chart.update({ series: [], yFormat: pct0, xFormat: () => "", label: "Grafik kosong", height: chartH }); return; }
    // Titik cuplikan yang sama dengan permukaan 3D (paling banyak 400, ujung persis); angka di kartu dan tabel dari deret penuh.
    const pts = dd ? cols.map((i) => ({ t: s.t[i], v: s.dd[i] })) : cols.flatMap((i) => (s.rows[sel].vals[i] === null ? [] : [{ t: s.t[i], v: s.rows[sel].vals[i] as number }]));
    const ill = data.meta ? "" : "ILUSTRASI, bukan harga nyata. ";
    chart.update({
      series: [{ id: dd ? "dd" : "vol", label: dd ? "Drawdown" : "Volatilitas", cls: dd ? "ln-dd" : "ln-value", points: pts }],
      yFormat: pct0, xFormat: xYear, height: chartH, yTicks: 3, refLine: 0,
      label: dd
        ? `${ill}Grafik drawdown dari ${fmtDate(s.t[0])} sampai ${fmtDate(s.t[s.t.length - 1])}: lembah terdalam ${pct(s.ddMin.v)} pada ${fmtDate(s.ddMin.t)} (puncak sebelumnya ${fmtDate(s.ddMin.peakT)}).`
        : `${ill}Grafik volatilitas tahunan bergulir jendela ${s.rows[sel].win.label} dari ${fmtDate(s.t[0])} sampai ${fmtDate(s.t[s.t.length - 1])}; tertinggi ${pct(rowMax(s, sel).v)} pada ${fmtDate(rowMax(s, sel).t)}.`,
    });
  }

  const rowMax = (s: VolSurface, r: number) => { let b = { v: -1, t: s.t[0] }; s.rows[r].vals.forEach((v, i) => { if (v !== null && v > b.v) b = { v, t: s.t[i] }; }); return b; };
  const rowMin = (s: VolSurface, r: number) => { let b = { v: Infinity, t: s.t[0] }; s.rows[r].vals.forEach((v, i) => { if (v !== null && v < b.v) b = { v, t: s.t[i] }; }); return b; };
  const rowMean = (s: VolSurface, r: number) => { const xs = s.rows[r].vals.filter((v): v is number => v !== null); return xs.reduce((a, b) => a + b, 0) / xs.length; };

  // ---------- Gambar ----------
  function render(full: boolean) {
    const s = surf;
    // Larik tampilan disusun ulang hanya bila data/jendela berubah; menggeser tanggal hanya mengganti `cursor`.
    if (s) {
      const k = `${dataKey}|${sel}`;
      if (!base || baseKey !== k) { base = volView(s, cols, scale, sel, cur, dataKey, !data?.meta); baseKey = k; }
      stage.levelView(ROOM, { ...base, cursor: cur });
    }
    const a = s ? volAt(s, cols[cur]) : null;
    const v = a ? a.vols[sel] : null;
    setText(cAnn.v, s ? pct(annual) : "–");
    setText(cAnn.s, period ? (period.stepDays === 1 ? "return harian" : "return mingguan") : "");
    setText(cVol.v, a ? (v === null ? "belum penuh" : pct(v)) : "–");
    setText(cVol.s, a && s ? `${s.rows[sel].win.label} · ${fmtDate(a.t)}` : "");
    setText(cDd.v, a ? pct(a.dd) : "–");
    setText(cDd.s, a ? fmtDate(a.t) : "");
    setText(cMax.v, s ? pct(s.ddMin.v) : "–");
    setText(cMax.s, s ? `lembah ${fmtDate(s.ddMin.t)}` : "");
    chart.cursor(s ? (modeDd.checked ? cur : chartIdx(s)) : null);
    for (const b of [troughB, peakB]) (b as HTMLButtonElement).disabled = !s;
    date.disabled = !s;
    if (s && a) date.setAttribute("aria-valuetext", `${fmtDate(a.t)}: volatilitas ${s.rows[sel].win.label} ${v === null ? "belum penuh" : pct(v)}, drawdown ${pct(a.dd)}`);
    setText(status, note ?? statusText(a));
    status.classList.toggle("bad", !!note);
    if (!full) return;
    fill(badge, !data ? statusBadge("info", "Memuat data harga…") : data.meta ? statusBadge("simulasi", "DATA MASA LALU · bukan prediksi") : statusBadge("ilustrasi", "ILUSTRASI: harga buatan"));
    fill(dataZ, ...dataBlocks());
    fill(fallback, fallbackSvg());
  }
  // Grafik volatilitas melewati titik yang jendelanya belum penuh: indeks kursor digeser sebanyak titik yang dilewati.
  const chartIdx = (s: VolSurface) => { let skip = 0; for (let k = 0; k < cur; k++) if (s.rows[sel].vals[cols[k]] === null) skip++; return s.rows[sel].vals[cols[cur]] === null ? null : cur - skip; };

  function statusText(a: ReturnType<typeof volAt> | null): string {
    if (!data) return "Memuat data harga dari backend lokal…";
    if (!surf || !a) return "";
    const s = surf;
    const v = a.vols[sel];
    return `${fmtDate(a.t)}: volatilitas ${s.rows[sel].win.label} ${v === null ? "belum bisa dihitung (jendela belum penuh)" : `${pct(v)} per tahun`}; harga ${a.dd < 0 ? `${pct(-a.dd)} di bawah puncak sebelumnya` : "di puncak tertinggi sejauh ini"}.`;
  }

  function dataBlocks(): HTMLElement[] {
    if (!data) return [h("p", { class: "note" }, "Data harga belum dimuat.")];
    const out: HTMLElement[] = [];
    const s = surf;
    const grid = (id: string, head: string[], body: string[][]) => h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel (bisa digulir)" },
      h("table", { class: "lr-table grid", id }, h("thead", {}, h("tr", {}, ...head.map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...body.map((r) => h("tr", {}, h("th", { scope: "row" }, r[0]), ...r.slice(1).map((x) => h("td", { class: "mono" }, x)))))));
    if (s && period) {
      const last = s.t.length - 1;
      out.push(
        h("h2", { class: "lr-sub" }, `Volatilitas dan drawdown (${period.label}${data.meta ? "" : ", data ILUSTRASI"})`),
        h("p", { class: "note" }, `${fmt(s.t.length)} return ${period.stepDays === 1 ? "harian" : "mingguan"}, ${fmtDate(s.t[0])} – ${fmtDate(s.t[last])}. Volatilitas tahunan seluruh periode ${pct(annual)} (sama dengan widget Materi). ${period.note}${staleNote ? ` ${staleNote}` : ""}`),
        grid("m4av-wins", ["Jendela", "Terakhir", "Tertinggi", "Terendah", "Rata-rata"], s.rows.map((r, i) => {
          const mx = rowMax(s, i), mn = rowMin(s, i), lv = r.vals[last];
          return [r.win.label, lv === null ? "–" : pct(lv), `${pct(mx.v)} (${fmtDate(mx.t)})`, `${pct(mn.v)} (${fmtDate(mn.t)})`, pct(rowMean(s, i))];
        })),
        grid("m4av-dd-table", ["Drawdown", "Nilai"], [
          ["Max drawdown", pct(s.ddMin.v)],
          ["Puncak sebelum lembah", fmtDate(s.ddMin.peakT)],
          ["Lembah terdalam", fmtDate(s.ddMin.t)],
          ["Pemulihan ke puncak itu", s.ddMin.recoveryT ? `${fmtDate(s.ddMin.recoveryT)} (${fmt(Math.round((s.ddMin.recoveryT - s.ddMin.peakT) / DAY))} hari sejak puncak)` : "belum pulih dalam periode ini"],
          [`Drawdown pada ${fmtDate(s.t[last])}`, pct(s.dd[last])],
        ]),
        h("h2", { class: "lr-sub" }, "Permukaan per titik waktu"),
        grid("m4av-rows", ["Tanggal", "Drawdown", ...s.rows.map((r) => r.win.short)], sampleRows(s).map((i) => [fmtDate(s.t[i]), pct(s.dd[i]), ...s.rows.map((r) => (r.vals[i] === null ? "–" : pct(r.vals[i] as number, 0)))])),
        h("p", { class: "note" }, `Permukaan 3D: sumbu waktu mendatar (kiri ke kanan), sumbu periode ke belakang (depan = jendela ${s.rows[s.rows.length - 1].win.label}, belakang = ${s.rows[0].win.label}), tinggi = volatilitas tahunan, linear, satu skala untuk seluruh permukaan (garis putus-putus di dinding belakang tiap ${pct0(scale.step)}, tinggi penuh = ${pct0(scale.top)}). Warna mengikuti tinggi (teal rendah, oranye tinggi). Tirai merah di depan = drawdown: lembah turun di bawah lantai (0%) sampai −100% di dasar. "–" = jendela belum penuh pada tanggal itu.`),
        h("p", { class: "note" }, `Grafik 2D dan permukaan 3D memakai titik cuplikan yang sama (paling banyak ${MAX_COLS}, merata; tanggal awal dan akhir persis); kartu, tabel, dan nilai saat diklik dihitung dari deret penuh pada tanggal itu. Volatilitas bergulir = simpangan baku sampel log return dalam jendela × √(periode per tahun); mengandaikan return antar periode independen. Ini deskripsi masa lalu: volatilitas tinggi di masa lalu tidak memberi tahu arah harga berikutnya.`),
      );
    }
    out.push(h("h2", { class: "lr-sub" }, "Sumber dan waktu pembaruan"), sourceNote(data), eduNote());
    return out;
  }
  const sampleRows = (s: VolSurface) => { const n = s.t.length, k = Math.min(13, n); return [...new Set(Array.from({ length: k }, (_, j) => Math.round((j * (n - 1)) / Math.max(1, k - 1))))]; };

  function fallbackSvg(): SVGSVGElement {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 480 240");
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const s = surf;
    svg.setAttribute("aria-label", s ? `Ilustrasi 2D: peta panas volatilitas (baris = jendela, kolom = waktu, warna = tingkat volatilitas) dan garis drawdown di bawahnya; lembah terdalam ${pct(s.ddMin.v)}. Rincian di tabel zona Data.` : "Belum ada data.");
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      if (text) el.textContent = text;
      svg.append(el);
    };
    if (!s) return svg;
    const nc = Math.min(60, s.t.length), rh = 110 / s.rows.length;
    const ci = colIdx(s.t.length, nc);
    s.rows.forEach((r, ri) => {
      ci.forEach((i, k) => {
        const v = r.vals[i];
        add("rect", { x: 40 + (k * 430) / ci.length, y: 10 + ri * rh, width: 430 / ci.length + 0.5, height: rh - 1, class: v === null ? "fb-hm-x" : `fb-hm${Math.min(4, Math.floor((v / scale.top) * 5))}` });
      });
      add("text", { x: 2, y: 10 + ri * rh + rh * 0.7, class: "fb-text" }, r.win.short);
    });
    add("line", { x1: 40, y1: 140, x2: 470, y2: 140, class: "fb-link" });
    add("polyline", { points: ci.map((i, k) => `${(40 + (k / Math.max(1, ci.length - 1)) * 430).toFixed(1)},${(140 - s.dd[i] * 90).toFixed(1)}`).join(" "), class: "fb-path fb-bad fb-nofill" });
    add("text", { x: 2, y: 150, class: "fb-text" }, "DD");
    return svg;
  }

  // ---------- Interaksi ----------
  const go = (c: number) => { cur = Math.max(0, Math.min(cols.length - 1, c)); date.value = String(cur); render(false); };
  date.addEventListener("input", () => go(Number(date.value)));
  perSel.addEventListener("change", () => { pid = perSel.value as PeriodId; compute(); });
  winSel.addEventListener("change", () => { sel = Number(winSel.value); drawChart(); render(true); });
  for (const r of [modeVol, modeDd]) r.addEventListener("change", () => { drawChart(); render(false); });
  troughB.addEventListener("click", () => { if (surf) go(nearest(surf.ddMin.t)); });
  peakB.addEventListener("click", () => { if (surf) go(nearest(rowMax(surf, sel).t)); });
  const nearest = (t: number) => { let b = 0; cols.forEach((i, k) => { if (Math.abs(surf!.t[i] - t) < Math.abs(surf!.t[cols[b]] - t)) b = k; }); return b; };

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
  // Skala nilai, skala drawdown, dan tanggal sumbu waktu lebih dulu (sumbu wajib terbaca), lalu baris yang disorot,
  // pembacaan, lembah, puncak, dan nama baris lain.
  const rank = (k: string) => (k.startsWith("v:") ? 0 : k.startsWith("d:") ? 1 : k === "t0" || k === "t1" ? 2 : k === `row:${sel}` ? 3 : k === "cur" ? 4 : k === "trough" ? 5 : k === "peak" ? 6 : 7);
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${dataKey}|${sel}|${cur}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const s = surf;
    const items: { el: HTMLElement; x: number; y: number; visible: boolean; fixed?: boolean }[] = [];
    const used = new Set<string>();
    if (s) {
      const keys = [...a.keys()].sort((x, y) => rank(x) - rank(y));
      const at = volAt(s, cols[cur]);
      for (const k of keys) {
        const p = a.get(k)!;
        let text = "", cls = "";
        if (k.startsWith("row:")) { const r = Number(k.slice(4)); if (r !== sel && r !== 0 && r !== s.rows.length - 1) continue; text = s.rows[r]?.win.short ?? ""; cls = r === sel ? "on" : "lr-field"; }
        else if (k.startsWith("v:")) { const n = Number(k.slice(2)); text = `${pct0(n * scale.step)}${(n + 1) * scale.step > scale.top + 1e-9 ? "/thn" : ""}`; cls = "lr-field"; }
        else if (k === "d:0") { text = "DD 0%"; cls = "lr-field"; }
        else if (k === "d:50") { text = "−50%"; cls = "lr-field"; }
        else if (k === "d:100") { text = "−100%"; cls = "lr-field"; }
        else if (k === "t0") { text = fmtDate(s.t[cols[0]]); cls = "lr-field"; }
        else if (k === "t1") { text = fmtDate(s.t[cols[cols.length - 1]]); cls = "lr-field"; }
        else if (k === "peak") { const m = rowMax(s, sel); text = `puncak ${s.rows[sel].win.short}: ${pct0(m.v)} (${mon(m.t)})`; cls = "secret"; }
        else if (k === "trough") { text = `lembah ${pct0(s.ddMin.v)} (${mon(s.ddMin.t)})`; cls = "bad"; }
        else if (k === "cur") { const v = at.vols[sel]; text = `${fmtDate(at.t)} · ${v === null ? "–" : pct0(v)} · DD ${pct0(at.dd)}`; cls = "on"; }
        else continue;
        const el = tag(k);
        used.add(k);
        el.hidden = false;
        if (el.textContent !== text) el.textContent = text;
        el.className = `lr-tag ${cls}`;
        items.push({ el, x: p.x, y: p.y, visible: p.visible, fixed: !(k === "cur" || k === "peak" || k === "trough") });
      }
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (!surf) return;
    if (key.startsWith("cell:")) {
      const [, r, c] = key.split(":").map(Number);
      sel = r;
      winSel.value = String(r);
      drawChart();
      go(c);
      render(true);
    } else if (key.startsWith("dd:")) {
      if (!modeDd.checked) { modeDd.checked = true; drawChart(); }
      go(Number(key.slice(3)));
    }
  });

  render(true);
  load(false);
  return {
    controls, fallback, data: dataZ, labels, head: headEl,
    description: "Di atas: grafik 2D (pilih volatilitas bergulir satu jendela atau drawdown), sumbu X tanggal UTC, sumbu Y persen. Di bawahnya, lapisan 3D: permukaan volatilitas seperti medan. Sumbu waktu mendatar dari kiri ke kanan, sumbu periode ke belakang (depan jendela terpanjang dan paling halus, belakang jendela terpendek), tinggi = volatilitas tahunan dengan satu skala, warna teal untuk rendah dan oranye untuk tinggi. Satu baris jendela disorot cyan. Di tepi depan, tirai merah menunjukkan drawdown: lembah turun di bawah lantai, makin dalam makin jauh harga di bawah puncak sebelumnya. Penggeser Tanggal memindahkan garis baca; kartu angka menampilkan volatilitas periode, volatilitas jendela pada tanggal itu, drawdown pada tanggal itu, dan max drawdown.",
    dispose: () => { alive = false; chart.dispose(); },
  };
}
