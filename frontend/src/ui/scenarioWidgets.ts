// Widget Modul 4 Expert: Monte Carlo DCA, sensitivitas tanggal mulai × interval, demonstrasi overfitting (hari beli "terbaik"),
// dan statistik penambangan publik (hashrate, difficulty, fee). Semuanya SIMULASI EDUKATIF: rentang kemungkinan di bawah asumsi
// model atau deskripsi data masa lalu. Bukan prediksi, bukan sinyal beli/jual, bukan saran investasi.
import { blockSubsidy } from "../core/consensus";
import { DAY, type Interval, priceAt } from "../core/dca";
import { simulateAsync } from "../core/mcAsync";
import { type McDrift, type McMethod, type McResult, quantile, shortSampleWarning, weeklyReturns } from "../core/montecarlo";
import { alignedReturns, dailySince, logReturns, pearson, regularize } from "../core/risk";
import { INTERVALS, WEEKDAYS, randomWeekdayTrials, startSensitivity, weekdayStudy } from "../core/sensitivity";
import { type OnchainMining, fetchOnchainMining } from "../net/api";
import { h } from "./dom";
import { lineChart } from "./priceChart";
import { type LoadedPrices, btn, eduNote, errorText, fmtDate, illustrationPrices, kv, loadPrices, row, sourceNote, yearFmt } from "./priceWidgets";
import { histogramChart } from "./statCharts";

const nf = (v: number, d = 1) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: d, minimumFractionDigits: d }).format(Math.abs(v));
// Tanda hanya bila angka yang TAMPIL bukan nol (hindari "−0,0%" dari galat pembulatan).
const sign = (f: number, d: number, plus: boolean) => (Number(nf(f * 100, d).replace(/\./g, "").replace(",", ".")) === 0 ? "" : f < 0 ? "−" : plus && f > 0 ? "+" : "");
const pct = (f: number, d = 1) => `${sign(f, d, true)}${nf(f * 100, d)}%`;
const pctU = (f: number, d = 1) => `${sign(f, d, false)}${nf(f * 100, d)}%`;
const xYear = (t: number) => yearFmt.format(new Date(t * 1000));
const axisNote = (text: string) => h("p", { class: "note axis-note" }, text);
const grid = (id: string, head: string[], rows: (Node | string)[][], hi?: (i: number) => boolean) =>
  h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel (bisa digulir ke samping)" },
    h("table", { class: "grid", id }, h("thead", {}, h("tr", {}, ...head.map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", {}, ...rows.map((r, i) => h("tr", { class: hi?.(i) ? "best" : undefined }, ...r.map((c, j) => (j === 0 ? h("th", { scope: "row" }, c) : h("td", {}, c))))))));
const IV_LABEL: Record<Interval, string> = { harian: "Harian", mingguan: "Mingguan", bulanan: "Bulanan" };

/** Pemuat BTC bersama: galat + pilihan data ILUSTRASI. */
function btcLoader(prefix: string, onData: (d: LoadedPrices) => void, allowIllus = true) {
  const status = h("p", { id: `${prefix}-status`, class: "note", "aria-live": "polite" }, "Memuat data harga…");
  const retry = btn(`${prefix}-retry`, "Coba lagi");
  const illus = btn(`${prefix}-illus`, "Pakai data ILUSTRASI (bukan harga nyata)");
  const errBox = h("div", { hidden: true }, h("div", { class: "row" }, retry, ...(allowIllus ? [illus] : [])));
  const load = (force: boolean) => {
    status.textContent = "Memuat data harga…";
    errBox.hidden = true;
    loadPrices("max", force).then((d) => { status.textContent = ""; onData(d); })
      .catch((e) => { status.textContent = `${errorText(e)} Widget ini membutuhkan backend lokal (lihat README).`; errBox.hidden = false; });
  };
  retry.addEventListener("click", () => load(true));
  illus.addEventListener("click", () => { errBox.hidden = true; status.textContent = "Menampilkan data ILUSTRASI (deret acak buatan)."; onData(illustrationPrices()); });
  load(false);
  return { status, errBox };
}

export { weeklyReturns } from "../core/montecarlo";

// ---------- 1. Monte Carlo ----------
export function monteCarloWidget(): HTMLElement {
  let data: LoadedPrices | null = null;
  const sample = h("select", { id: "mc-sample" }, h("option", { value: "2014" }, "Sejak 2014"), h("option", { value: "2018" }, "Sejak 2018"), h("option", { value: "2022" }, "Sejak 2022")) as HTMLSelectElement;
  const method = h("select", { id: "mc-method" }, h("option", { value: "bootstrap" }, "Bootstrap (ambil acak minggu historis)"), h("option", { value: "blok" }, "Bootstrap blok 8 minggu"), h("option", { value: "normal" }, "Distribusi normal (rata-rata dan σ sama)")) as HTMLSelectElement;
  const drift = h("select", { id: "mc-drift" }, h("option", { value: "nol" }, "Tren dinolkan (netral)"), h("option", { value: "historis" }, "Tren historis sampel (asumsi optimistis)")) as HTMLSelectElement;
  const horizon = h("select", { id: "mc-horizon" }, h("option", { value: "52" }, "1 tahun"), h("option", { value: "156", selected: true }, "3 tahun"), h("option", { value: "260" }, "5 tahun")) as HTMLSelectElement;
  const paths = h("select", { id: "mc-paths" }, h("option", { value: "1000" }, "1.000 jalur"), h("option", { value: "5000", selected: true }, "5.000 jalur")) as HTMLSelectElement;
  const seed = h("input", { type: "number", id: "mc-seed", min: "1", max: "999999", step: "1", value: "2026", inputmode: "numeric" }) as HTMLInputElement;
  const reseed = btn("mc-reseed", "Benih lain");
  const out = h("div", { id: "mc-out", "aria-live": "polite" });
  const src = h("div");
  const fan = lineChart({ series: [], yFormat: (v) => pctU(v - 1, 0), xFormat: (t) => `${t}`, label: "Grafik Monte Carlo belum dihitung", refLine: 1, yZero: false });
  const hist = histogramChart({ values: [], xFormat: (v) => pct(Math.expm1(v), 0), xTitle: "Hasil akhir DCA (skala log)", label: "Histogram belum dihitung" });

  const run = () => {
    if (!data) return;
    const from = Date.UTC(Number(sample.value), sample.value === "2022" ? 2 : 0, 1) / 1000;
    const w = weeklyReturns(data.points, from);
    const H = Number(horizon.value), sd = Number(seed.value);
    if (!(sd >= 1 && sd <= 999_999 && Number.isInteger(sd))) { out.replaceChildren(h("p", { class: "result bad", id: "mc-result" }, "Benih harus bilangan bulat 1–999.999.")); return; }
    // Simulasi di Web Worker (core/mcAsync): halaman tidak membeku. Hasil dari permintaan yang sudah tergantikan dibuang.
    const my = ++job;
    const d = data;
    out.setAttribute("aria-busy", "true");
    setBusy(`Menghitung ${Number(paths.value).toLocaleString("id-ID")} jalur × ${H} minggu…`);
    simulateAsync({ returns: w.rs, horizon: H, paths: Number(paths.value), seed: sd, method: method.value as McMethod, block: 8, drift: drift.value as McDrift })
      .then((r) => { if (my === job && data === d) { out.removeAttribute("aria-busy"); setBusy(""); show(d, w, H, sd, r); } },
        (e: Error) => { if (my === job) { out.removeAttribute("aria-busy"); setBusy(""); out.replaceChildren(h("p", { class: "result bad", id: "mc-result" }, e.message)); } });
  };
  let job = 0;
  const busy = h("p", { class: "note", id: "mc-busy", "aria-live": "polite" });
  const setBusy = (t: string) => { busy.textContent = t; busy.hidden = !t; };
  setBusy("");
  const show = (data: LoadedPrices, w: ReturnType<typeof weeklyReturns>, H: number, sd: number, r: McResult) => {
    const q = (a: Float64Array, p: number) => quantile(a, p) - 1;
    const years = H / 52;
    out.replaceChildren(
      h("p", { class: "result", id: "mc-result" }, `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}${Number(paths.value).toLocaleString("id-ID")} jalur × ${H} minggu dari ${w.rs.length} return mingguan (${fmtDate(w.t0)} – ${fmtDate(w.t1)}). Median hasil DCA ${pct(q(r.dca, 0.5))}; 90% jalur di antara ${pct(q(r.dca, 0.05))} dan ${pct(q(r.dca, 0.95))}. Ini rentang di bawah asumsi model, bukan perkiraan.`),
      grid("mc-table", ["Persentil hasil akhir", "DCA mingguan", "Beli sekaligus di awal"], [
        ["5% terburuk", pct(q(r.dca, 0.05)), pct(q(r.lump, 0.05))],
        ["25%", pct(q(r.dca, 0.25)), pct(q(r.lump, 0.25))],
        ["Median (50%)", pct(q(r.dca, 0.5)), pct(q(r.lump, 0.5))],
        ["75%", pct(q(r.dca, 0.75)), pct(q(r.lump, 0.75))],
        ["5% terbaik", pct(q(r.dca, 0.95)), pct(q(r.lump, 0.95))],
        ["Peluang berakhir rugi (di model)", pctU(r.pLossDca), pctU(r.pLossLump)],
      ]),
      kv(
        row("Asumsi rata-rata log return", `${pct(r.stepMean * 52, 1)} per tahun (${drift.value === "nol" ? "tren dinolkan" : "dari sampel"})`),
        row("Asumsi volatilitas", `${pctU(r.stepSd * Math.sqrt(52), 1)} per tahun (dari sampel)`),
        row("Benih acak", `${sd} (benih sama → hasil sama persis)`),
      ),
      ...(() => { const t = shortSampleWarning(w.rs.length, H); return t ? [h("p", { class: "note", id: "mc-short" }, t)] : []; })(),
      h("p", { class: "note" }, drift.value === "historis"
        ? "PERINGATAN: tren historis memasukkan kenaikan besar masa lalu ke setiap jalur. Hasilnya sangat bergantung pada periode sampel; ganti “Sejak 2014” ke “Sejak 2022” dan lihat berapa besar median berubah. Masa lalu tidak menjamin masa depan."
        : "Tren dinolkan: setiap minggu acak dikurangi rata-rata sampel, sehingga jalur median tidak naik atau turun karena tren masa lalu. Sebaran hasil tetap berasal dari volatilitas sampel."),
      h("p", { class: "note" }, `Batasan model: return dianggap saling bebas antar minggu (kecuali blok 8 minggu), struktur pasar dianggap sama dengan sampel, tanpa biaya, horizon ${nf(years, 0)} tahun. Kejadian yang tidak ada di sampel tidak akan pernah muncul di bootstrap.`),
    );
    const s = (id: string, label: string, cls: string, f: (b: (typeof r.bands)[number]) => number) => ({ id, label, cls, points: r.bands.map((b) => ({ t: b.k, v: f(b) })) });
    fan.update({
      series: [s("q50", "Median", "ln-value", (b) => b.q50), s("q05", "Persentil 5", "ln-q-out", (b) => b.q05), s("q95", "Persentil 95", "ln-q-out", (b) => b.q95), s("q25", "Persentil 25", "ln-q-mid", (b) => b.q25), s("q75", "Persentil 75", "ln-q-mid", (b) => b.q75)],
      yFormat: (v) => pctU(v - 1, 0), xFormat: (t) => `mg ${t}`, refLine: 1, yZero: false, log: true,
      label: `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}Grafik kipas Monte Carlo: nilai DCA dibanding total disetor setelah tiap minggu, persentil 5, 25, 50, 75, 95. Pada minggu ${H}: median ${pct(q(r.dca, 0.5))}, persentil 5 ${pct(q(r.dca, 0.05))}, persentil 95 ${pct(q(r.dca, 0.95))}.`,
    });
    hist.update({ values: Array.from(r.dca, (x) => Math.log(x)), xFormat: (v) => pct(Math.expm1(v), 0), xTitle: "Hasil akhir DCA (sumbu log, label dalam %)",
      label: `Histogram ${r.dca.length} hasil akhir DCA: median ${pct(q(r.dca, 0.5))}.` });
    src.replaceChildren(sourceNote(data));
  };
  for (const el of [sample, method, drift, horizon, paths, seed]) el.addEventListener("change", run);
  reseed.addEventListener("click", () => { seed.value = String(1 + ((Number(seed.value) * 48271) % 999_983)); run(); });
  const ld = btcLoader("mc", (d) => { data = d; run(); });
  return h("div", { class: "widget", role: "group", "aria-label": "Simulasi Monte Carlo DCA" },
    h("div", { class: "grid2" },
      h("label", { for: "mc-sample" }, "Periode sampel return", sample),
      h("label", { for: "mc-method" }, "Metode", method),
      h("label", { for: "mc-drift" }, "Asumsi tren", drift),
      h("label", { for: "mc-horizon" }, "Horizon", horizon),
      h("label", { for: "mc-paths" }, "Jumlah jalur", paths),
      h("label", { for: "mc-seed" }, "Benih acak", seed)),
    h("div", { class: "row" }, reseed),
    ld.status, ld.errBox, busy, out,
    h("h3", {}, "Grafik kipas: rentang nilai DCA ÷ total disetor"),
    h("div", { class: "pchart-legend", "aria-hidden": "true" }, h("span", { class: "lg ln-value" }, "Median"), h("span", { class: "lg ln-q-mid" }, "Persentil 25–75"), h("span", { class: "lg ln-q-out" }, "Persentil 5–95"), h("span", { class: "lg ln-ref" }, "Impas")),
    fan.el,
    axisNote("Sumbu X: minggu ke-n sejak mulai. Sumbu Y: nilai portofolio ÷ total disetor, ditulis sebagai persen untung/rugi, skala log; garis putus-putus = impas (0%)."),
    h("h3", {}, "Sebaran hasil akhir"),
    hist.el,
    axisNote("Sumbu X: hasil akhir DCA (nilai ÷ disetor), sumbu log dengan label persen. Sumbu Y: jumlah jalur. Kurva tidak digambar: sebaran ini tidak diharapkan normal."),
    src, eduNote());
}

// ---------- 2. Sensitivitas tanggal mulai × interval ----------
export function sensitivityWidget(): HTMLElement {
  let data: LoadedPrices | null = null;
  const horizon = h("select", { id: "sens-horizon" }, h("option", { value: "365" }, "1 tahun"), h("option", { value: "1096", selected: true }, "3 tahun"), h("option", { value: "1826" }, "5 tahun")) as HTMLSelectElement;
  const from = h("select", { id: "sens-from" }, h("option", { value: "2014" }, "Mulai paling awal 2014"), h("option", { value: "2018" }, "Mulai paling awal 2018")) as HTMLSelectElement;
  const out = h("div", { id: "sens-out", "aria-live": "polite" });
  const src = h("div");
  const chart = lineChart({ series: [], yFormat: (v) => pctU(v - 1, 0), xFormat: xYear, label: "Grafik sensitivitas belum dihitung", refLine: 1, log: true });
  const run = () => {
    if (!data) return;
    let r: ReturnType<typeof startSensitivity>;
    try { r = startSensitivity(data.points, Date.UTC(Number(from.value), 0, 1) / 1000, Number(horizon.value), 300); } catch (e) {
      out.replaceChildren(h("p", { class: "result bad", id: "sens-result" }, (e as Error).message)); return;
    }
    const st = r.stats;
    out.replaceChildren(
      h("p", { class: "result", id: "sens-result" }, `${r.rows.length} tanggal mulai (${fmtDate(r.rows[0].start)} – ${fmtDate(r.rows[r.rows.length - 1].start)}). Selisih hasil karena TANGGAL MULAI: median ${nf(r.startSpread * 100, 0)} poin persentase; karena INTERVAL pada tanggal mulai yang sama: median ${nf(r.intervalSpread * 100, 1)} poin persentase.`),
      grid("sens-table", ["Interval (anggaran sama)", "Terburuk", "Kuartil 1", "Median", "Kuartil 3", "Terbaik", "Berakhir rugi"],
        INTERVALS.map((iv) => [IV_LABEL[iv], pct(st[iv].min, 0), pct(st[iv].q25, 0), pct(st[iv].median, 0), pct(st[iv].q75, 0), pct(st[iv].max, 0), pctU(st[iv].lossShare, 0)])),
      ...(r.maxGapDays >= 2 ? [h("p", { class: "note", id: "sens-gap" }, `Sebelum 2022 data harga hanya mingguan: pembelian harian memakai harga mingguan terakhir (basi sampai ${Math.round(r.maxGapDays)} hari), sehingga pada periode itu harian dan mingguan hampir identik.`)] : []),
      h("p", { class: "note" }, "Anggaran sama US$300 per bulan, tanpa biaya. Tanggal mulai: tanggal 1 tiap bulan; penilaian tepat pada akhir horizon. Hasil berbeda tiap tanggal mulai menunjukkan peran keberuntungan waktu, bukan kualitas metode."),
    );
    const ser = (iv: Interval, cls: string) => ({ id: iv, label: IV_LABEL[iv], cls, points: r.rows.map((x) => ({ t: x.start, v: 1 + x.change[iv] })) });
    chart.update({ series: [ser("bulanan", "ln-value"), ser("mingguan", "ln-gold"), ser("harian", "ln-lump")], yFormat: (v) => pctU(v - 1, 0), xFormat: xYear, refLine: 1, log: true,
      label: `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}Grafik hasil DCA ${nf(Number(horizon.value) / 365.25, 0)} tahun menurut tanggal mulai, tiga interval hampir bertumpuk. Median bulanan ${pct(st.bulanan.median, 0)}, terburuk ${pct(st.bulanan.min, 0)}, terbaik ${pct(st.bulanan.max, 0)}.` });
    src.replaceChildren(sourceNote(data));
  };
  horizon.addEventListener("change", run);
  from.addEventListener("change", run);
  const ld = btcLoader("sens", (d) => { data = d; run(); });
  return h("div", { class: "widget", role: "group", "aria-label": "Sensitivitas DCA terhadap tanggal mulai dan interval" },
    h("div", { class: "grid2" }, h("label", { for: "sens-horizon" }, "Horizon", horizon), h("label", { for: "sens-from" }, "Rentang tanggal mulai", from)),
    ld.status, ld.errBox, out,
    h("div", { class: "pchart-legend", "aria-hidden": "true" }, h("span", { class: "lg ln-value" }, "Bulanan"), h("span", { class: "lg ln-gold" }, "Mingguan"), h("span", { class: "lg ln-lump" }, "Harian"), h("span", { class: "lg ln-ref" }, "Impas")),
    chart.el,
    axisNote("Sumbu X: tanggal mulai DCA. Sumbu Y: hasil di akhir horizon (nilai ÷ disetor), label persen, skala log; garis putus-putus = impas."),
    src, eduNote());
}

// ---------- 3. Overfitting: hari beli "terbaik" ----------
export function overfitWidget(): HTMLElement {
  let data: LoadedPrices | null = null;
  const out = h("div", { id: "of-out", "aria-live": "polite" });
  const trialsBtn = btn("of-trials", "Jalankan 200 uji acak");
  const trialsOut = h("div", { id: "of-trials-out", "aria-live": "polite" });
  const src = h("div");
  let range: { start: number; end: number; rs: number[] } | null = null;
  const run = () => {
    if (!data) return;
    const ds = dailySince(data.points);
    const end = data.points[data.points.length - 1].t;
    if (ds === null || end - ds < 2 * 365 * DAY) { out.replaceChildren(h("p", { class: "result bad", id: "of-result" }, "Butuh minimal 2 tahun data harian.")); return; }
    const start = ds;
    let r: ReturnType<typeof weekdayStudy>;
    try { r = weekdayStudy(data.points, start, end); } catch (e) { out.replaceChildren(h("p", { class: "result bad", id: "of-result" }, (e as Error).message)); return; }
    const g = regularize(data.points, start, end, 1).points;
    range = { start, end, rs: logReturns(g).map((x) => x.r) };
    const best = r.rows[r.bestIn];
    out.replaceChildren(
      h("p", { class: "result", id: "of-result" }, `Paruh pertama (${fmtDate(start)} – ${fmtDate(r.split)}): hari termurah ${WEEKDAYS[r.bestIn]}, rata-rata biaya ${pct(best.inRel, 2)} dibanding rata-rata 7 hari. Paruh kedua (${fmtDate(r.split)} – ${fmtDate(end)}): ${WEEKDAYS[r.bestIn]} ${pct(best.outRel, 2)}, peringkat ${r.bestInOutRank} dari 7.`),
      grid("of-table", ["Hari beli", "Paruh pertama (dipakai memilih)", "Paruh kedua (uji)"], r.rows.map((x) => [WEEKDAYS[x.wd], pct(x.inRel, 2), pct(x.outRel, 2)]), (i) => i === r.bestIn),
      h("p", { class: "note" }, "Angka = rata-rata biaya DCA mingguan pada hari itu dibanding rata-rata ketujuh hari (negatif = lebih murah). Baris yang disorot dipilih dari paruh pertama saja."),
    );
    src.replaceChildren(sourceNote(data));
  };
  trialsBtn.addEventListener("click", () => {
    if (!range) return;
    trialsOut.replaceChildren(h("p", { class: "note" }, "Menghitung…"));
    window.setTimeout(() => {
      const days = Math.floor((range!.end - range!.start) / DAY);
      const t = randomWeekdayTrials(range!.rs, days, 200, 2026);
      trialsOut.replaceChildren(h("p", { class: "result", id: "of-trials-result" },
        `200 data acak (return harian diacak, jadi tidak ada hari yang benar-benar lebih murah): hari terbaik paruh pertama tetap terbaik di paruh kedua pada ${pctU(t.keptBest, 0)} percobaan (kebetulan murni ≈ 14%). Keunggulan rata-ratanya ${pct(t.meanInAdv, 2)} saat dipilih, menjadi ${pct(t.meanOutAdv, 2)} saat diuji.`));
    }, 0);
  });
  const ld = btcLoader("of", (d) => { data = d; run(); }, false);
  return h("div", { class: "widget", role: "group", "aria-label": "Demonstrasi overfitting: hari beli terbaik" },
    ld.status, ld.errBox, out, h("div", { class: "row" }, trialsBtn), trialsOut, src, eduNote());
}

// ---------- 4. Data on-chain: hashrate, difficulty, fee ----------
let ocCache: Promise<OnchainMining> | null = null;
export function loadOnchain(force = false): Promise<OnchainMining> {
  if (force) ocCache = null;
  if (!ocCache) { ocCache = fetchOnchainMining(); ocCache.catch(() => { ocCache = null; }); }
  return ocCache;
}
const UNITS = ["H/s", "kH/s", "MH/s", "GH/s", "TH/s", "PH/s", "EH/s", "ZH/s"];
export function hashFmt(v: number, d = 0): string {
  let i = 0;
  while (v >= 1000 && i < UNITS.length - 1) { v /= 1000; i++; }
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: d }).format(v)} ${UNITS[i]}`;
}
const btcFmt = (v: number, d = 3) => `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: d, minimumFractionDigits: d }).format(v)} BTC`;

export function onchainWidget(): HTMLElement {
  let oc: OnchainMining | null = null;
  let btc: LoadedPrices | null = null;
  const view = h("select", { id: "oc-view" }, h("option", { value: "2014" }, "Sejak 2014"), h("option", { value: "all" }, "Sejak 2009 (semua)")) as HTMLSelectElement;
  const feeView = h("select", { id: "oc-fee-view" }, h("option", { value: "share" }, "Porsi fee dari imbalan blok (%)"), h("option", { value: "btc" }, "Rata-rata fee per blok (BTC)")) as HTMLSelectElement;
  const status = h("p", { id: "oc-status", class: "note", "aria-live": "polite" }, "Memuat data on-chain…");
  const retry = btn("oc-retry", "Coba lagi");
  const errBox = h("div", { hidden: true }, retry);
  const out = h("div", { id: "oc-out" });
  const adjBox = h("div", { id: "oc-adj" });
  const corrBox = h("div", { id: "oc-corr" });
  const src = h("div");
  const hashChart = lineChart({ series: [], log: true, yFormat: (v) => hashFmt(v), xFormat: xYear, label: "Grafik hashrate belum dimuat" });
  const feeChart = lineChart({ series: [], yFormat: (v) => pctU(v, 0), xFormat: xYear, label: "Grafik fee belum dimuat", height: 240 });
  const render = () => {
    if (!oc) return;
    const from = view.value === "all" ? 0 : Date.UTC(2014, 0, 1) / 1000;
    const hr = oc.hashrate.filter(([t]) => t >= from).map(([t, v]) => ({ t, v }));
    if (hr.length < 2 || !oc.difficulty.length) { out.replaceChildren(h("p", { class: "result bad", id: "oc-result" }, "Data hashrate untuk rentang ini tidak cukup.")); return; }
    const last = oc.hashrate[oc.hashrate.length - 1];
    const lastAdj = oc.difficulty[oc.difficulty.length - 1];
    const implied = (lastAdj[2] * 2 ** 32) / 600;
    out.replaceChildren(
      h("p", { class: "result", id: "oc-result" }, `Estimasi hashrate ${fmtDate(last[0])}: ${hashFmt(last[1], 2)}. Difficulty sejak penyesuaian ${fmtDate(lastAdj[0])}: ${nf(lastAdj[2] / 1e12, 2)} T.`),
      kv(
        row("Hashrate tersirat dari difficulty", `difficulty × 2³² ÷ 600 dtk = ${hashFmt(implied, 2)} (bila blok tepat 10 menit)`),
        ...(oc.current ? [row("Estimasi hashrate terkini (sumber)", `${hashFmt(oc.current.hashrate, 2)}, selisih ${pct(oc.current.hashrate / implied - 1, 1)} dari angka tersirat`)] : []),
        row("Data jaringan", `${oc.network}; ${oc.hashrate.length.toLocaleString("id-ID")} titik hashrate harian, ${oc.difficulty.length} penyesuaian difficulty`),
      ),
    );
    hashChart.update({ series: [{ id: "hashrate", label: "Hashrate", cls: "ln-value", points: hr }], log: true, yFormat: (v) => hashFmt(v), xFormat: xYear,
      label: `Grafik estimasi hashrate harian jaringan utama, skala log, ${fmtDate(hr[0].t)} sampai ${fmtDate(hr[hr.length - 1].t)}: dari ${hashFmt(hr[0].v, 2)} ke ${hashFmt(hr[hr.length - 1].v, 2)}.` });
    const fees = oc.fees.filter(([t, ht]) => t >= from && ht !== null).map(([t, ht, sat]) => {
      const sub = Number(blockSubsidy(Math.round(ht!))) / 1e8;
      return { t, btc: sat / 1e8, share: sat / 1e8 / (sub + sat / 1e8) };
    });
    const share = feeView.value === "share";
    const fl = fees[fees.length - 1];
    if (fl) feeChart.update({ series: [{ id: share ? "porsi" : "fee", label: share ? "Porsi fee" : "Fee per blok", cls: "ln-gold", points: fees.map((f) => ({ t: f.t, v: share ? f.share : f.btc })) }],
      yFormat: share ? (v) => pctU(v, 0) : (v) => btcFmt(v, 2), xFormat: xYear, height: 240,
      label: `Grafik ${share ? "porsi fee dari imbalan blok (fee ÷ (subsidi + fee))" : "rata-rata fee per blok dalam BTC"} per hari. Terakhir ${fmtDate(fl.t)}: ${share ? pctU(fl.share, 1) : btcFmt(fl.btc)}.` });
    const recent = oc.difficulty.slice(-6).reverse();
    adjBox.replaceChildren(grid("oc-adj-table", ["Tanggal", "Tinggi blok", "Difficulty (T)", "Perubahan"],
      recent.map(([t, ht, d, a]) => [fmtDate(t), ht === null ? "–" : ht.toLocaleString("id-ID"), nf(d / 1e12, 2), a ? pct(a - 1, 2) : "–"])));
    if (btc) {
      const hp = oc.hashrate.map(([t, v]) => ({ t, p: v }));
      const start = Date.UTC(2014, 0, 1) / 1000, end = Math.min(btc.points[btc.points.length - 1].t, last[0]);
      const rs = alignedReturns(btc.points, hp, btc.points.find((p) => p.t >= start)!.t, end, 7, 3);
      // Level pada tanggal yang sama dengan return: ln(harga) dan ln(hashrate).
      const lv = rs.map((x) => ({ a: Math.log(priceAt(btc!.points, x.t)!.p), b: Math.log(priceAt(hp, x.t)!.p) }));
      const rLevel = pearson(lv.map((x) => x.a), lv.map((x) => x.b)), rChange = pearson(rs.map((x) => x.ra), rs.map((x) => x.rb));
      corrBox.replaceChildren(kv(
        row("Korelasi LEVEL: ln(harga) vs ln(hashrate)", `${rLevel < 0 ? "−" : "+"}${nf(rLevel, 2)}`),
        row("Korelasi PERUBAHAN mingguan (log return)", `${rChange < 0 ? "−" : "+"}${nf(rChange, 2)}`),
        row("Minggu yang dipakai", `${rs.length} (${fmtDate(rs[0].t)} – ${fmtDate(rs[rs.length - 1].t)})`),
      ), h("p", { class: "note", id: "oc-corr-note" }, "Dua deret yang sama-sama naik bertahun-tahun hampir pasti berkorelasi tinggi pada LEVEL-nya, walau gerak mingguannya hampir tidak berhubungan. Korelasi level seperti ini sering disalahartikan sebagai “hashrate menggerakkan harga” atau sebaliknya; data ini tidak membuktikan arah sebab-akibat."));
    }
    src.replaceChildren(sourceNote({ meta: oc }, { what: "statistik jaringan utama", truncated: "Data dipotong: sumber cadangan hanya 3 tahun terakhir." }), ...(btc ? [sourceNote(btc)] : []));
  };
  const load = (force: boolean) => {
    status.textContent = "Memuat data on-chain…";
    errBox.hidden = true;
    loadOnchain(force).then((d) => { oc = d; status.textContent = ""; render(); loadPrices("max").then((b) => { btc = b; render(); }).catch(() => {}); })
      .catch((e) => { status.textContent = `${errorText(e)} Data on-chain membutuhkan backend lokal (tidak ada versi ilustrasi).`; errBox.hidden = false; });
  };
  retry.addEventListener("click", () => load(true));
  view.addEventListener("change", render);
  feeView.addEventListener("change", render);
  load(false);
  return h("div", { class: "widget", role: "group", "aria-label": "Data on-chain: hashrate, difficulty, fee" },
    h("p", { class: "note" }, "Data jaringan UTAMA Bitcoin, hanya dibaca sebagai statistik publik lewat backend lokal. Tidak ada alamat, transaksi, atau dompet yang terlibat."),
    h("div", { class: "grid2" }, h("label", { for: "oc-view" }, "Rentang", view), h("label", { for: "oc-fee-view" }, "Ukuran fee", feeView)),
    status, errBox, out,
    h("h3", {}, "Estimasi hashrate harian"),
    hashChart.el,
    axisNote("Sumbu X: tanggal (UTC). Sumbu Y: estimasi hashrate (hash per detik; EH/s = 10¹⁸ H/s), skala log."),
    h("h3", {}, "Fee dan imbalan blok"),
    feeChart.el,
    axisNote("Sumbu X: tanggal (UTC). Sumbu Y: rata-rata fee per blok per hari, dalam BTC, atau porsinya dari imbalan blok (subsidi menurut tinggi blok + fee)."),
    h("h3", {}, "Penyesuaian difficulty terakhir"),
    adjBox,
    h("h3", {}, "Korelasi level vs korelasi perubahan (BTC dan hashrate, mingguan sejak 2014)"),
    corrBox,
    src, eduNote());
}
