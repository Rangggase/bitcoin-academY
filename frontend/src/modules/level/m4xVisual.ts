// Visual Modul 4 Expert: Monte Carlo DCA. Grafik kipas 2D utama (persentil 5/25/50/75/95, skala log, impas) + kartu angka +
// lapisan 3D "ratusan jalur tipis yang menyebar dengan pita persentil yang lebih terang" (three/rooms/fanRoom). Pengaturan
// bawaan dan perhitungan sama dengan widget Materi (core/montecarlo). Hasilnya rentang KEMUNGKINAN DI BAWAH ASUMSI MODEL:
// bukan prediksi, bukan sinyal, bukan saran investasi. Tidak ada kunci di sini.
import { statusBadge } from "../../components/ui";
import { simulateAsync } from "../../core/mcAsync";
import { type McDrift, type McResult, quantile, shortSampleWarning, weeklyReturns } from "../../core/montecarlo";
import { DRAWN, type FanView, fanAt, fanView } from "../../three/data/fanView";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { lineChart } from "../../ui/priceChart";
import { type LoadedPrices, eduNote, errorText, fmtDate, illustrationPrices, loadPrices, sourceNote } from "../../ui/priceData";
import { type LevelVisual, placeLabels } from "./levelRoom";
import { fmt, numCard, setText, sourceLine } from "./m4Shared";
import { numFmt } from "../../core/numfmt";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m4-expert";
const PATHS = 5000;
const TICK_MS = 100;
const PLAY_S = 6;
const nf = (v: number, d = 1) => numFmt({ maximumFractionDigits: d, minimumFractionDigits: d }).format(Math.abs(v));
// Sama dengan widget Materi: tanda hanya bila angka yang tampil bukan nol.
const sign = (f: number, d: number, plus: boolean) => (Number(nf(f * 100, d).replace(/\./g, "").replace(",", ".")) === 0 ? "" : f < 0 ? "−" : plus && f > 0 ? "+" : "");
const pct = (f: number, d = 1) => `${sign(f, d, true)}${nf(f * 100, d)}%`;
const pctU = (f: number, d = 1) => `${sign(f, d, false)}${nf(f * 100, d)}%`;
const SAMPLES = [["2014", "Sejak 2014"], ["2018", "Sejak 2018"], ["2022", "Sejak 2022"]] as const;

export function m4xVisual(stage: Stage): LevelVisual {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let data: LoadedPrices | null = null;
  let res: McResult | null = null;
  let w: ReturnType<typeof weeklyReturns> | null = null;
  let head = 0;
  let acc = 0;
  let timer: number | null = null;
  let dataKey = "kosong";
  let base: FanView | null = null;
  let note: string | null = null;
  let alive = true;
  let seed = 2026;
  let cursorAt: number | null = null;

  // ---------- Kendali ----------
  const sample = h("select", { id: "m4xv-sample" }, ...SAMPLES.map(([v, l]) => h("option", { value: v }, l))) as HTMLSelectElement;
  const drift = h("select", { id: "m4xv-drift" }, h("option", { value: "nol" }, "Dinolkan (netral)"), h("option", { value: "historis" }, "Historis (optimistis)")) as HTMLSelectElement;
  const horizon = h("select", { id: "m4xv-horizon" }, h("option", { value: "52" }, "1 tahun"), h("option", { value: "156", selected: true }, "3 tahun"), h("option", { value: "260" }, "5 tahun")) as HTMLSelectElement;
  const playB = h("button", { type: "button", class: "btn", id: "m4xv-play", "aria-pressed": "false" }, "Putar");
  const endB = h("button", { type: "button", class: "ghost hud-btn", id: "m4xv-end" }, "Ke akhir");
  const reseed = h("button", { type: "button", class: "ghost hud-btn", id: "m4xv-reseed" }, "Benih lain");
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m4xv-status" });
  const retry = h("button", { type: "button", class: "ghost hud-btn", id: "m4xv-retry" }, "Coba lagi");
  const illus = h("button", { type: "button", class: "ghost hud-btn", id: "m4xv-illus" }, "Pakai data ILUSTRASI");
  const errBox = h("div", { id: "m4xv-error", hidden: true }, h("div", { class: "row" }, retry, illus));
  const badge = h("span", { class: "lr-head-badge" });

  const cMed = numCard("m4xv-med", "Median", "Median");
  const cLo = numCard("m4xv-lo", "Persentil 5", "P5");
  const cHi = numCard("m4xv-hi", "Persentil 95", "P95");
  const cLoss = numCard("m4xv-loss", "Peluang rugi", "Rugi");
  const cards = h("div", { class: "lr-cards", role: "group", "aria-label": "Hasil Monte Carlo (SIMULASI, nilai ÷ disetor)" }, cMed.el, cLo.el, cHi.el, cLoss.el);
  const controls = h("div", { class: "lr-controls panel" },
    cards,
    h("div", { class: "lr-row3" },
      h("label", { for: "m4xv-sample", class: "lr-label" }, h("span", { class: "lr-long" }, "Sampel return"), h("span", { class: "lr-short" }, "Sampel"), sample),
      h("label", { for: "m4xv-drift", class: "lr-label" }, h("span", { class: "lr-long" }, "Asumsi tren"), h("span", { class: "lr-short" }, "Tren"), drift),
      h("label", { for: "m4xv-horizon", class: "lr-label" }, "Horizon", horizon)),
    h("div", { class: "row lr-play" }, playB, endB, reseed),
    errBox,
    status);

  // ---------- Grafik kipas 2D (utama) ----------
  const chartH = innerWidth < 600 || innerHeight < 820 ? 105 : 130;
  const yF = (v: number) => pctU(v - 1, 0);
  const chart = lineChart({ series: [], yFormat: yF, xFormat: (t) => `${t}`, label: "Grafik kipas belum dihitung", height: chartH, refLine: 1, yZero: false });
  const src = h("span", { id: "m4xv-src" }, "Memuat data harga…");
  const headEl = h("div", { class: "lr-head panel", id: "m4xv-head", role: "group", "aria-label": "Grafik kipas 2D Monte Carlo" },
    h("div", { class: "lr-head-top" },
      h("div", { class: "pchart-legend lr-legend", "aria-hidden": "true" }, h("span", { class: "lg ln-value" }, "Median"), h("span", { class: "lg ln-q-mid" }, "P25–75"), h("span", { class: "lg ln-q-out" }, "P5–95"), h("span", { class: "lg ln-ref" }, "Impas"))),
    chart.el, h("p", { class: "note lr-head-src" }, badge, " ", src, " ", h("span", { class: "lr-edu", id: "m4xv-edu" }, "Simulasi edukatif, bukan saran investasi.")));

  const dataZ = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  // ---------- Hitung ----------
  // Simulasi berjalan di Web Worker (core/mcAsync): halaman tetap responsif. Hasil lama tetap tampil (ditandai sibuk)
  // sampai hasil baru tiba; hasil dari permintaan yang sudah tergantikan dibuang.
  let job = 0;
  function compute() {
    stop();
    const d = data;
    if (!d) return;
    const my = ++job;
    const y = Number(sample.value);
    const wk = weeklyReturns(d.points, Date.UTC(y, y === 2022 ? 2 : 0, 1) / 1000);
    const H = Number(horizon.value);
    const key = `${sample.value}|${drift.value}|${H}|${seed}|${d.meta ? d.meta.fetched_at : "ilustrasi"}|${d.points.length}`;
    controls.setAttribute("aria-busy", "true");
    headEl.setAttribute("aria-busy", "true");
    status.classList.remove("bad");
    setText(status, `Menghitung ${fmt(PATHS)} jalur × ${H} minggu…`);
    simulateAsync({ returns: wk.rs, horizon: H, paths: PATHS, seed, method: "bootstrap", block: 8, drift: drift.value as McDrift, keep: DRAWN })
      .then((r) => ({ r, err: null as string | null }), (e: Error) => ({ r: null, err: e.message }))
      .then(({ r, err }) => {
        if (!alive || my !== job || data !== d) return;
        stop();
        controls.removeAttribute("aria-busy");
        headEl.removeAttribute("aria-busy");
        w = wk;
        res = r;
        note = err;
        head = res ? res.bands.length : 0;
        dataKey = key;
        base = res ? fanView(res, head, dataKey, !d.meta) : null;
        drawChart();
        render(true);
      });
  }

  function drawChart() {
    if (!data) return;
    const short = w && res ? shortSampleWarning(w.rs.length, res.bands.length) : null;
    fill(src, ...sourceLine(data, `${w ? `${fmt(w.rs.length)} return mingguan sejak ${fmtDate(w.t0)}${short ? " (SAMPEL PENDEK)" : ""}` : "–"} · benih ${seed} · X: minggu · Y: nilai ÷ disetor, log.`));
    const r = res;
    if (!r) { chart.update({ series: [], yFormat: yF, xFormat: () => "", label: "Grafik kipas kosong", height: chartH, refLine: 1, yZero: false }); return; }
    const s = (id: string, label: string, cls: string, f: (b: McResult["bands"][number]) => number) => ({ id, label, cls, points: r.bands.map((b) => ({ t: b.k, v: f(b) })) });
    const H = r.bands.length, last = r.bands[H - 1];
    chart.update({
      series: [s("q50", "Median", "ln-value", (b) => b.q50), s("q05", "Persentil 5", "ln-q-out", (b) => b.q05), s("q95", "Persentil 95", "ln-q-out", (b) => b.q95), s("q25", "Persentil 25", "ln-q-mid", (b) => b.q25), s("q75", "Persentil 75", "ln-q-mid", (b) => b.q75)],
      yFormat: yF, xFormat: (t) => `mg ${t}`, refLine: 1, yZero: false, log: true, height: chartH, yTickValues: base?.ticks,
      label: `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}SIMULASI. Grafik kipas Monte Carlo: nilai DCA dibanding total disetor setelah tiap minggu, persentil 5, 25, 50, 75, 95, skala log. Pada minggu ${H}: median ${pct(last.q50 - 1)}, persentil 5 ${pct(last.q05 - 1)}, persentil 95 ${pct(last.q95 - 1)}.`,
    });
    cursorAt = null;
  }

  // ---------- Gambar ----------
  function render(full: boolean) {
    const r = res;
    if (r && base) stage.levelView(ROOM, { ...base, head });
    const b = r ? fanAt(r, head) : null;
    const H = r ? r.bands.length : 0;
    setText(cMed.v, b ? pct(b.q50 - 1) : "–");
    setText(cMed.s, r ? `minggu ${head} dari ${H}` : "");
    setText(cLo.v, b ? pct(b.q05 - 1) : "–");
    setText(cLo.s, r ? "5% jalur di bawahnya" : "");
    setText(cHi.v, b ? pct(b.q95 - 1) : "–");
    setText(cHi.s, r ? "5% jalur di atasnya" : "");
    setText(cLoss.v, r ? pctU(r.pLossDca) : "–");
    setText(cLoss.s, r ? `akhir minggu ${H}, di model` : "");
    const ci = r && head > 0 && head < H ? head - 1 : null;
    if (ci !== cursorAt || full) { cursorAt = ci; chart.cursor(ci); }
    setText(playB, timer !== null ? "Jeda" : r && head > 0 && head < H ? "Lanjutkan" : "Putar");
    playB.setAttribute("aria-pressed", String(timer !== null));
    for (const x of [playB, endB, reseed]) (x as HTMLButtonElement).disabled = !r;
    setText(status, note ?? statusText(b, H));
    status.classList.toggle("bad", !!note);
    if (!full) return;
    fill(badge, !data ? statusBadge("info", "Memuat data harga…") : data.meta ? statusBadge("simulasi", "SIMULASI: asumsi model") : statusBadge("ilustrasi", "ILUSTRASI: harga buatan"));
    fill(dataZ, ...dataBlocks());
    fill(fallback, fallbackSvg());
  }

  function statusText(b: ReturnType<typeof fanAt> | null, H: number): string {
    if (!data) return "Memuat data harga dari backend lokal…";
    if (!res || !b) return "";
    if (head === 0) return `Minggu 0: semua ${fmt(PATHS)} jalur mulai dari nilai = disetor (0%).`;
    return `${head < H ? `Minggu ${head}` : `Akhir minggu ${H}`}: median ${pct(b.q50 - 1)}; 90% jalur di antara ${pct(b.q05 - 1)} dan ${pct(b.q95 - 1)}. Rentang di bawah asumsi model, bukan perkiraan.`;
  }

  function dataBlocks(): HTMLElement[] {
    if (!data) return [h("p", { class: "note" }, "Data harga belum dimuat.")];
    const out: HTMLElement[] = [];
    const r = res;
    const grid = (id: string, hd: string[], body: string[][]) => h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel (bisa digulir)" },
      h("table", { class: "lr-table grid", id }, h("thead", {}, h("tr", {}, ...hd.map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...body.map((row) => h("tr", {}, h("th", { scope: "row" }, row[0]), ...row.slice(1).map((x) => h("td", { class: "mono" }, x)))))));
    if (r && w) {
      const q = (a: Float64Array, p: number) => quantile(a, p) - 1;
      const H = r.bands.length;
      const weeks = [...new Set(Array.from({ length: 13 }, (_, i) => Math.round((i * H) / 12)))];
      out.push(
        h("h2", { class: "lr-sub" }, `Monte Carlo DCA mingguan (SIMULASI${data.meta ? "" : ", data ILUSTRASI"})`),
        h("p", { class: "note" }, `${fmt(PATHS)} jalur × ${H} minggu dari ${fmt(w.rs.length)} return mingguan (${fmtDate(w.t0)} – ${fmtDate(w.t1)}), bootstrap (minggu historis diambil acak), tren ${drift.value === "nol" ? "dinolkan" : "historis sampel"}, benih ${seed}. Pengaturan bawaan sama dengan widget Materi; metode lain (blok 8 minggu, distribusi normal) dan jumlah jalur bisa dicoba di sana.`),
        grid("m4xv-table", ["Persentil hasil akhir", "DCA mingguan", "Beli sekaligus di awal"], [
          ["5% terburuk", pct(q(r.dca, 0.05)), pct(q(r.lump, 0.05))],
          ["25%", pct(q(r.dca, 0.25)), pct(q(r.lump, 0.25))],
          ["Median (50%)", pct(q(r.dca, 0.5)), pct(q(r.lump, 0.5))],
          ["75%", pct(q(r.dca, 0.75)), pct(q(r.lump, 0.75))],
          ["5% terbaik", pct(q(r.dca, 0.95)), pct(q(r.lump, 0.95))],
          ["Peluang berakhir rugi (di model)", pctU(r.pLossDca), pctU(r.pLossLump)],
        ]),
        h("p", { class: "note" }, `Asumsi rata-rata log return ${pct(r.stepMean * 52, 1)} per tahun (${drift.value === "nol" ? "tren dinolkan" : "dari sampel"}); volatilitas ${pctU(r.stepSd * Math.sqrt(52), 1)} per tahun (dari sampel).`),
        h("h2", { class: "lr-sub" }, "Pita persentil per minggu"),
        grid("m4xv-bands", ["Minggu", "P5", "P25", "Median", "P75", "P95"], weeks.map((k) => { const b = fanAt(r, k); return [String(k), pct(b.q05 - 1), pct(b.q25 - 1), pct(b.q50 - 1), pct(b.q75 - 1), pct(b.q95 - 1)]; })),
        h("p", { class: "note" }, `Lapisan 3D: ${fmt(r.keptN)} dari ${fmt(PATHS)} jalur digambar sebagai garis tipis (cyan = berakhir di atas impas, merah redup = di bawah); pita persentil dan semua angka di sini dihitung dari SEMUA ${fmt(PATHS)} jalur. Bidang menghadap kamera tegak lurus; sumbu nilai log seperti grafik 2D; garis kuning putus-putus = impas (nilai = disetor). Tinggi bidang mencakup persentil 1–99 hasil akhir semua jalur; jalur tipis yang lebih ekstrem terpotong di tepi bidang (tetap dihitung di angka).`),
        ...(() => { const t = w ? shortSampleWarning(w.rs.length, r.bands.length) : null; return t ? [h("p", { class: "note", id: "m4xv-short" }, t)] : []; })(),
        h("p", { class: "note" }, drift.value === "historis"
          ? "PERINGATAN: tren historis memasukkan kenaikan besar masa lalu ke setiap jalur. Hasilnya sangat bergantung pada periode sampel; masa lalu tidak menjamin masa depan."
          : "Tren dinolkan: setiap minggu acak dikurangi rata-rata sampel, sehingga jalur median tidak naik atau turun karena tren masa lalu. Sebaran hasil tetap berasal dari volatilitas sampel."),
        h("p", { class: "note" }, "Batasan model: return dianggap saling bebas antar minggu, struktur pasar dianggap sama dengan sampel, tanpa biaya. Kejadian yang tidak ada di sampel tidak akan pernah muncul di bootstrap. Benih sama → hasil sama persis."),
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
    const r = res;
    svg.setAttribute("aria-label", r ? `Ilustrasi 2D kipas: 40 jalur tipis dan pita persentil 5–95 serta 25–75; median akhir ${pct(r.bands[r.bands.length - 1].q50 - 1)}. Rincian di tabel zona Data.` : "Belum ada simulasi.");
    const add = (tag: string, attrs: Record<string, string | number>) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      svg.append(el);
    };
    if (!r || !base) return svg;
    const v = base, H = v.steps;
    const X = (s: number) => 20 + (s / H) * 450;
    const Y = (ratio: number) => 205 - ((Math.log(ratio) - v.lo) / (v.hi - v.lo)) * 190;
    const at = (arr: number[], s: number) => (s === 0 ? 1 : arr[s - 1]);
    const step = Math.max(1, Math.ceil(H / 80));
    const ss: number[] = [];
    for (let s = 0; s <= H; s += step) ss.push(s);
    if (ss.at(-1) !== H) ss.push(H);
    for (let j = 0; j < Math.min(40, v.keptN); j++) add("polyline", { points: ss.map((s) => `${X(s).toFixed(1)},${Y(s === 0 ? 1 : v.kept[j * H + s - 1]).toFixed(1)}`).join(" "), class: "fb-link fb-dim" });
    const band = (lo: number[], hi: number[], cls: string) => add("polygon", { points: [...ss.map((s) => `${X(s).toFixed(1)},${Y(at(hi, s)).toFixed(1)}`), ...[...ss].reverse().map((s) => `${X(s).toFixed(1)},${Y(at(lo, s)).toFixed(1)}`)].join(" "), class: cls });
    band(v.q05, v.q95, "fb-band-out");
    band(v.q25, v.q75, "fb-band-in");
    add("polyline", { points: ss.map((s) => `${X(s).toFixed(1)},${Y(at(v.q50, s)).toFixed(1)}`).join(" "), class: "fb-path fb-nofill" });
    add("line", { x1: 20, y1: Y(1), x2: 470, y2: Y(1), class: "fb-link fb-secret" });
    return svg;
  }

  // ---------- Pemutaran ----------
  function stop() { if (timer !== null) { clearInterval(timer); timer = null; } }
  function tick() {
    if (!res) { stop(); return; }
    const H = res.bands.length;
    if (reduced) head = Math.min(H, head + Math.max(1, Math.ceil(H / 12)));
    else {
      acc += H / ((PLAY_S * 1000) / TICK_MS);
      const add = Math.floor(acc);
      acc -= add;
      head = Math.min(H, head + add);
    }
    if (head >= H) stop();
    render(false);
  }
  playB.addEventListener("click", () => {
    if (!res) return;
    if (timer !== null) { stop(); render(false); return; }
    if (head >= res.bands.length) head = 0;
    acc = 0;
    timer = window.setInterval(tick, reduced ? 600 : TICK_MS);
    render(false);
  });
  endB.addEventListener("click", () => { stop(); head = res ? res.bands.length : 0; render(false); });
  reseed.addEventListener("click", () => { seed = 1 + ((seed * 48271) % 999_983); compute(); }); // rumus yang sama dengan widget Materi
  for (const el of [sample, drift, horizon]) el.addEventListener("change", compute);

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
  const rank = (k: string) => (k.startsWith("tick:") ? (base && base.ticks[Number(k.slice(5))] === 1 ? -1 : 0) : k === "x0" || k === "x1" ? 1 : k === "q50" ? 2 : k === "q95" || k === "q05" ? 3 : 4);
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${dataKey}|${head}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const r = res, v = base;
    const items: { el: HTMLElement; x: number; y: number; visible: boolean; fixed?: boolean }[] = [];
    const used = new Set<string>();
    if (r && v) {
      const b = fanAt(r, head);
      const hi = a.get("q95"), lo = a.get("q05");
      const tight = !!hi && !!lo && Math.abs(lo.y - hi.y) < 56; // bidang pendek: hanya median yang diberi label

      for (const k of [...a.keys()].sort((x, y) => rank(x) - rank(y))) {
        const p = a.get(k)!;
        let text = "", cls = "";
        if (k.startsWith("tick:")) { const tk = v.ticks[Number(k.slice(5))]; text = tk === 1 ? "impas 0%" : pctU(tk - 1, 0); cls = tk === 1 ? "secret" : "lr-field"; }
        else if (k === "x0") { text = "mg 0"; cls = "lr-field"; }
        else if (k === "x1") { text = `mg ${v.steps}`; cls = "lr-field"; }
        else if (k === "q50") { text = `median ${pct(b.q50 - 1, 0)}`; cls = "on"; }
        else if (k === "q95" && !tight) text = `P95 ${pct(b.q95 - 1, 0)}`;
        else if (k === "q05" && !tight) text = `P5 ${pct(b.q05 - 1, 0)}`;
        else if (k === "paths") { text = `${fmt(r.keptN)} dari ${fmt(PATHS)} jalur`; cls = "lr-field"; }
        else continue;
        const el = tag(k);
        used.add(k);
        el.hidden = false;
        if (el.textContent !== text) el.textContent = text;
        el.className = `lr-tag ${cls}`;
        items.push({ el, x: p.x, y: p.y, visible: p.visible, fixed: k.startsWith("tick:") || k === "x0" || k === "x1" || k === "paths" });
      }
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (!res || !key.startsWith("wk:")) return;
    stop();
    head = Number(key.slice(3));
    render(false);
  });

  render(true);
  load(false);
  return {
    controls, fallback, data: dataZ, labels, head: headEl,
    description: "Di atas: grafik kipas 2D SIMULASI Monte Carlo: nilai DCA dibanding total disetor setelah tiap minggu, garis median dan persentil 5, 25, 75, 95, skala log, garis impas. Di bawahnya, lapisan 3D: ratusan jalur simulasi tipis menyebar dari kiri (minggu 0, semua sama) ke kanan; jalur yang berakhir di atas impas berwarna cyan, di bawah impas merah redup. Pita persentil 5–95 dan 25–75 lebih terang, median paling terang, garis kuning putus-putus = impas. Saat diputar, kipas menyebar minggu demi minggu. Kartu angka menampilkan median, persentil 5 dan 95 pada minggu yang sedang dibaca, dan peluang berakhir rugi di model. Ini rentang di bawah asumsi model, bukan perkiraan.",
    dispose: () => { alive = false; stop(); chart.dispose(); },
  };
}
