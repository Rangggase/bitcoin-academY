// Widget Modul 4 Mahir: log return dan ekor distribusi, volatilitas/drawdown/Sharpe (BTC vs emas), korelasi, backtest
// aturan contoh dengan penjaga look-ahead, serta skenario fee dan slippage.
// SIMULASI EDUKATIF atas data masa lalu: deskripsi, bukan prediksi; tidak ada sinyal beli/jual, tidak ada rekomendasi.
import { type BacktestResult, type Costs, MA_DAYS, RULES, type RuleId, backtest, costScenarios, validateBacktest } from "../core/backtest";
import { DAY, type Interval, type PricePoint } from "../core/dca";
import {
  alignedReturns, dailySince, excessKurtosis, logReturns, mean, pearson, regularize, riskSummary, rollingCorrelation, simpleReturns, stdev,
} from "../core/risk";
import { type GoldHistory, type PriceHistory, fetchGoldHistory } from "../net/api";
import { behind, h } from "./dom";
import { loadFx } from "./marketWidgets";
import { lineChart } from "./priceChart";
import {
  type LoadedPrices, btn, eduNote, errorText, fmtBtc, fmtDate, fmtPct, illustrationPrices, isoDate, kv, loadPrices, parseDate, row, sourceNote,
  usd, usdAuto, usdShort, yearFmt,
} from "./priceWidgets";
import { histogramChart, scatterChart } from "./statCharts";

const nf = (v: number, d = 2) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
const pct = (f: number, d = 1) => `${f < 0 ? "−" : ""}${nf(Math.abs(f * 100), d)}%`;
const signed = (v: number, d = 3) => `${v < 0 ? "−" : v > 0 ? "+" : ""}${nf(Math.abs(v), d)}`;
const xYear = (t: number) => yearFmt.format(new Date(t * 1000));
const grid = (id: string, head: string[], rows: (Node | string)[][]) =>
  h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel (bisa digulir ke samping)" },
    h("table", { class: "grid", id }, h("thead", {}, h("tr", {}, ...head.map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", {}, ...rows.map((r) => h("tr", {}, ...r.map((c, i) => (i === 0 ? h("th", { scope: "row" }, c) : h("td", {}, c))))))));
const zScores = (xs: number[]) => { const m = mean(xs), s = stdev(xs); return xs.map((x) => (x - m) / s); };
const num2 = (v: number) => `${v < 0 ? "−" : ""}${nf(Math.abs(v), 2)}`;
const pnlShort = (v: number) => (v < 0 ? `−${usdShort(-v)}` : usdShort(v));
const axisNote = (text: string) => h("p", { class: "note axis-note" }, text);

// ---------- Data ----------
interface LoadedGold { points: PricePoint[]; meta: GoldHistory }
let goldCache: Promise<LoadedGold> | null = null;
export function loadGold(force = false): Promise<LoadedGold> {
  if (force) goldCache = null;
  if (!goldCache) {
    goldCache = fetchGoldHistory("max").then((meta) => ({ meta, points: meta.points.map(([t, p]) => ({ t, p })) }));
    goldCache.catch(() => { goldCache = null; });
  }
  return goldCache;
}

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

function periodButtons(prefix: string, onPick: (id: PeriodId) => void) {
  const box = h("div", { class: "row pc-ranges", role: "group", "aria-label": "Periode data" });
  let current: PeriodId = "1y";
  const set = (ps: Period[], id: PeriodId) => {
    current = ps.some((p) => p.id === id) ? id : ps[0].id;
    box.replaceChildren(...ps.map((p) => {
      const b = h("button", { type: "button", class: "ghost", id: `${prefix}-p-${p.id}`, "aria-pressed": p.id === current ? "true" : "false" }, p.label);
      b.addEventListener("click", () => { current = p.id; set(ps, p.id); onPick(p.id); });
      return b;
    }));
  };
  return { box, set, get: () => current };
}

/** Pemuat BTC dengan galat dan pilihan data ILUSTRASI yang sama untuk semua widget di level ini. */
function btcLoader(prefix: string, onData: (d: LoadedPrices) => void) {
  const status = h("p", { id: `${prefix}-status`, class: "note", "aria-live": "polite" }, "Memuat data harga…");
  const retry = btn(`${prefix}-retry`, "Coba lagi");
  const illus = btn(`${prefix}-illus`, "Pakai data ILUSTRASI (bukan harga nyata)");
  const errBox = h("div", { hidden: true }, h("div", { class: "row" }, retry, illus));
  const load = (force: boolean) => {
    status.textContent = "Memuat data harga…";
    errBox.hidden = true;
    loadPrices("max", force).then((d) => { status.textContent = ""; onData(d); }).catch((e) => { status.textContent = `${errorText(e)} Widget ini membutuhkan backend lokal (lihat README).`; errBox.hidden = false; });
  };
  retry.addEventListener("click", () => load(true));
  illus.addEventListener("click", () => { errBox.hidden = true; status.textContent = "Menampilkan data ILUSTRASI (deret acak buatan)."; onData(illustrationPrices()); });
  load(false);
  return { status, errBox };
}

// ---------- 1. Log return dan ekor distribusi ----------
export function returnsWidget(): HTMLElement {
  let data: LoadedPrices | null = null;
  const pb = periodButtons("ret", () => render());
  const out = h("div", { id: "ret-out" });
  const src = h("div");
  const hist = histogramChart({ values: [], xFormat: (v) => pct(v, 0), xTitle: "Log return per periode (%)", label: "Histogram belum dimuat" });
  const render = () => {
    if (!data) return;
    const ps = periods(data.points);
    pb.set(ps, pb.get());
    const p = ps.find((x) => x.id === pb.get())!;
    const g = regularize(data.points, p.start, p.end, p.stepDays).points;
    const lr = logReturns(g), rs = lr.map((x) => x.r), sr = simpleReturns(g).map((x) => x.r);
    const s = riskSummary(g, p.stepDays);
    const sd = stdev(rs), m = mean(rs);
    const tail = rs.filter((r) => Math.abs(r - m) > 3 * sd).length;
    const unit = p.stepDays === 1 ? "hari" : "minggu";
    out.replaceChildren(
      h("p", { class: "result", id: "ret-result" }, `${s.n.toLocaleString("id-ID")} return per ${unit} (${fmtDate(g[0].t)} – ${fmtDate(g[g.length - 1].t)}). ${p.note}`),
      kv(
        row("Jumlah log return", `${signed(s.totalLog, 4)} → e^(jumlah) − 1 = ${fmtPct(Math.expm1(s.totalLog))}`),
        row("Perubahan harga sebenarnya", `${usdAuto(g[0].p)} → ${usdAuto(g[g.length - 1].p)} = ${fmtPct(g[g.length - 1].p / g[0].p - 1)}`),
        row("Jumlah return SEDERHANA (keliru bila dipakai sebagai total)", fmtPct(sr.reduce((a, b) => a + b, 0))),
        row(`Rata-rata log return per ${unit}`, `${signed(m * 100, 3)}%`),
        row(`Simpangan baku per ${unit}`, `${nf(sd * 100, 2)}%`),
        row(`Terbesar / terkecil per ${unit}`, `${signed(s.best.r * 100, 1)}% (${fmtDate(s.best.t)}) / ${signed(s.worst.r * 100, 1)}% (${fmtDate(s.worst.t)})`),
        row("Kurtosis berlebih (normal ≈ 0)", nf(excessKurtosis(rs), 2)),
        row("Periode lebih dari 3σ dari rata-rata", `${tail} kali (distribusi normal: sekitar ${nf(rs.length * 0.0027, 1)} kali)`),
      ),
    );
    hist.update({
      values: rs, normal: { mean: m, sd }, xFormat: (v) => pct(v, 0), xTitle: `Log return per ${unit} (%)`,
      label: `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}Histogram ${s.n} log return per ${unit}: kurtosis berlebih ${nf(excessKurtosis(rs), 2)}; ${tail} periode di luar 3 simpangan baku, padahal distribusi normal memperkirakan sekitar ${nf(rs.length * 0.0027, 1)}.`,
    });
    src.replaceChildren(sourceNote(data));
  };
  const ld = btcLoader("ret", (d) => { data = d; render(); });
  return h("div", { class: "widget", role: "group", "aria-label": "Log return dan distribusinya" },
    pb.box, ld.status, ld.errBox, out,
    h("div", { class: "pchart-legend", "aria-hidden": "true" }, h("span", { class: "lg hist-bar-lg" }, "Frekuensi nyata"), h("span", { class: "lg hist-normal-lg" }, "Kurva normal (rata-rata dan σ sama)")),
    hist.el,
    axisNote("Sumbu X: log return per periode, dalam persen (ln(P_t / P_t−1) × 100). Sumbu Y: jumlah periode di tiap kelas. Kurva: distribusi normal dengan rata-rata dan simpangan baku yang sama, untuk pembanding."),
    src, eduNote());
}

// ---------- 2. Volatilitas, drawdown, Sharpe: BTC vs emas ----------
export function riskWidget(): HTMLElement {
  let data: LoadedPrices | null = null;
  let gold: LoadedGold | null = null;
  let goldErr = "";
  const pb = periodButtons("risk", () => render());
  const rf = h("input", { type: "number", id: "risk-rf", min: "0", max: "20", step: "0.5", value: "0", inputmode: "decimal" }) as HTMLInputElement;
  const out = h("div", { id: "risk-out" });
  const src = h("div");
  const chart = lineChart({ series: [], yFormat: (v) => pct(v, 0), xFormat: xYear, label: "Grafik drawdown belum dimuat", refLine: 0 });
  const render = () => {
    if (!data) return;
    const ps = periods(data.points);
    pb.set(ps, pb.get());
    const p = ps.find((x) => x.id === pb.get())!;
    const rfv = Number(rf.value);
    if (!(rfv >= 0 && rfv <= 20)) { out.replaceChildren(h("p", { class: "result bad", id: "risk-result" }, "Suku bunga bebas risiko harus 0–20% per tahun.")); return; }
    const gb = regularize(data.points, p.start, p.end, p.stepDays).points;
    const b = riskSummary(gb, p.stepDays, rfv / 100);
    const gg = gold && data.meta ? regularize(gold.points, p.start, p.end, p.stepDays) : null;
    const g = gg && gg.points.length >= 4 ? riskSummary(gg.points, p.stepDays, rfv / 100) : null;
    const ddText = (s: typeof b) => `${pct(s.dd.dd)} (puncak ${fmtDate(s.dd.peakT)} → lembah ${fmtDate(s.dd.troughT)})`;
    const rec = (s: typeof b) => (s.dd.dd === 0 ? "tidak ada penurunan" : s.dd.recoveryT ? `pulih ${fmtDate(s.dd.recoveryT)} (${Math.round((s.dd.recoveryT - s.dd.peakT) / DAY)} hari sejak puncak)` : "belum kembali ke puncak dalam rentang ini");
    const cols = (f: (s: typeof b) => string) => [f(b), g ? f(g) : "–"];
    out.replaceChildren(
      h("p", { class: "result", id: "risk-result" }, `Volatilitas tahunan BTC ${pct(b.vol)}${g ? `, emas ${pct(g.vol)}` : ""}. Max drawdown BTC ${pct(b.dd.dd)}${g ? `, emas ${pct(g.dd.dd)}` : ""}.`),
      grid("risk-table", ["Ukuran", "BTC (USD)", "Emas (USD/troy ounce)"], [
        ["Return dipakai", ...cols((s) => `${s.n.toLocaleString("id-ID")} per ${p.stepDays === 1 ? "hari" : "minggu"}`)],
        ["Perubahan total", ...cols((s) => fmtPct(Math.expm1(s.totalLog)))],
        ["Volatilitas tahunan", ...cols((s) => pct(s.vol))],
        ["Max drawdown", ...cols(ddText)],
        ["Pemulihan", ...cols(rec)],
        [`Rasio Sharpe (bebas risiko ${nf(rfv, 1)}%/tahun)`, ...cols((s) => num2(s.sharpe))],
      ]),
      ...(gg && gg.maxStaleDays > 0 ? [h("p", { class: "note" }, `Emas hanya diperdagangkan pada hari kerja. Tanggal tanpa harga memakai harga terakhir (paling lama ${gg.maxStaleDays} hari sebelumnya), sehingga return-nya 0 pada hari itu.`)] : []),
      ...(!data.meta ? [h("p", { class: "note" }, "Kolom emas tidak ditampilkan untuk data ILUSTRASI.")] : goldErr ? [h("p", { class: "result bad" }, `Data emas tidak tersedia: ${goldErr}`)] : []),
      h("p", { class: "note" }, `Volatilitas = simpangan baku log return × √(${p.stepDays === 1 ? "365" : "365/7"}). Sharpe = rata-rata (return sederhana − bebas risiko) ÷ simpangan bakunya × √periode per tahun. Keduanya mengukur masa lalu pada periode ini saja.`),
    );
    const series = [{ id: "btc", label: "BTC", cls: "ln-value", points: b.dd.underwater }];
    if (g) series.push({ id: "emas", label: "Emas", cls: "ln-gold", points: g.dd.underwater });
    chart.update({ series, yFormat: (v) => pct(v, 0), xFormat: xYear, refLine: 0,
      label: `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}Grafik drawdown: jarak harga dari puncak tertinggi sebelumnya. Lembah terdalam BTC ${pct(b.dd.dd)} pada ${fmtDate(b.dd.troughT)}${g ? `; emas ${pct(g.dd.dd)} pada ${fmtDate(g.dd.troughT)}` : ""}.` });
    src.replaceChildren(sourceNote(data), ...(gold && data.meta ? [sourceNote({ meta: gold.meta })] : []));
  };
  rf.addEventListener("change", render);
  rf.addEventListener("input", render);
  const ld = btcLoader("risk", (d) => {
    data = d;
    render();
    if (d.meta && !gold) loadGold().then((x) => { gold = x; goldErr = ""; render(); }).catch((e) => { goldErr = errorText(e); render(); });
  });
  return h("div", { class: "widget", role: "group", "aria-label": "Volatilitas, drawdown, dan rasio Sharpe" },
    pb.box,
    h("label", { for: "risk-rf" }, "Suku bunga bebas risiko untuk Sharpe (% per tahun, contoh)", rf),
    ld.status, ld.errBox, out,
    h("h3", {}, "Drawdown: seberapa jauh di bawah puncak sebelumnya"),
    h("div", { class: "pchart-legend", "aria-hidden": "true" }, h("span", { class: "lg ln-value" }, "BTC"), h("span", { class: "lg ln-gold" }, "Emas")),
    chart.el,
    axisNote("Sumbu X: tanggal (UTC). Sumbu Y: harga ÷ puncak tertinggi sejauh ini − 1, dalam persen. 0% = sedang di puncak; lembah = drawdown."),
    src, eduNote());
}

// ---------- 3. Korelasi ----------
export function correlationWidget(): HTMLElement {
  let btc: LoadedPrices | null = null;
  type Other = { points: PricePoint[]; meta: Omit<PriceHistory, "currency"> };
  const other: { gold: Other | null; fx: Other | null } = { gold: null, fx: null };
  const pair = h("select", { id: "cor-pair" }, h("option", { value: "gold" }, "BTC vs emas (XAU/USD)"), h("option", { value: "fx" }, "BTC vs kurs USD/IDR")) as HTMLSelectElement;
  const since = h("select", { id: "cor-since" }, h("option", { value: "2014" }, "Sejak 2014"), h("option", { value: "2022" }, "Sejak data harian BTC (2022)")) as HTMLSelectElement;
  const win = h("select", { id: "cor-win" }, h("option", { value: "26" }, "26 minggu"), h("option", { value: "52", selected: true }, "52 minggu")) as HTMLSelectElement;
  const status = h("p", { id: "cor-status", class: "note", "aria-live": "polite" }, "Memuat data…");
  const retry = btn("cor-retry", "Coba lagi");
  const errBox = h("div", { hidden: true }, retry);
  const out = h("div", { id: "cor-out" });
  const src = h("div");
  const roll = lineChart({ series: [], yFormat: (v) => nf(v, 1), xFormat: xYear, label: "Grafik korelasi belum dimuat", yDomain: [-1, 1], refLine: 0, height: 220 });
  const sc = scatterChart({ points: [], fmt: (v) => nf(v, 0), xTitle: "", yTitle: "", label: "Diagram pencar belum dimuat" });
  const strength = (r: number) => { const a = Math.abs(r); return a < 0.2 ? "sangat lemah" : a < 0.4 ? "lemah" : a < 0.6 ? "sedang" : a < 0.8 ? "kuat" : "sangat kuat"; };
  const render = () => {
    const o = pair.value === "gold" ? other.gold : other.fx;
    if (!btc || !o) return;
    const end = Math.min(btc.points[btc.points.length - 1].t, o.points[o.points.length - 1].t);
    const ds = dailySince(btc.points) ?? btc.points[0].t;
    const want = since.value === "2014" ? Date.UTC(2014, 0, 1) / 1000 : ds;
    const anchor = btc.points.find((p) => p.t >= Math.max(want, o.points[0].t))?.t ?? want;
    const rs = alignedReturns(btc.points, o.points, anchor, end, 7, 3);
    const w = Number(win.value);
    const r = rs.length >= w + 2 ? pearson(rs.map((x) => x.ra), rs.map((x) => x.rb)) : NaN;
    const rr = Number.isFinite(r) ? rollingCorrelation(rs, w) : [];
    if (!rr.length) { out.replaceChildren(h("p", { class: "result bad", id: "cor-result" }, "Korelasi tidak bisa dihitung: data sejajar terlalu sedikit, atau salah satu deret tidak bergerak pada periode ini.")); return; }
    const lo = rr.reduce((a, b) => (b.v < a.v ? b : a)), hi = rr.reduce((a, b) => (b.v > a.v ? b : a));
    const name = pair.value === "gold" ? "emas" : "kurs USD/IDR";
    out.replaceChildren(
      h("p", { class: "result", id: "cor-result" }, `Korelasi log return mingguan BTC dan ${name}: r = ${signed(r, 2)} (${strength(r)}), dari ${rs.length} minggu (${fmtDate(rs[0].t)} – ${fmtDate(rs[rs.length - 1].t)}).`),
      kv(
        row(`Korelasi bergulir ${w} minggu: terendah`, `${signed(lo.v, 2)} (minggu berakhir ${fmtDate(lo.t)})`),
        row(`Korelasi bergulir ${w} minggu: tertinggi`, `${signed(hi.v, 2)} (minggu berakhir ${fmtDate(hi.t)})`),
        row("r² (bagian variasi yang “sejalan”)", pct(r * r, 1)),
      ),
      h("p", { class: "note" }, pair.value === "fx"
        ? "Kurs USD/IDR naik berarti Rupiah melemah. Korelasi negatif di sini berarti minggu ketika BTC (dalam USD) naik cenderung bersamaan dengan Rupiah menguat, dan sebaliknya; ini deskripsi data, bukan sebab-akibat."
        : "Korelasi mendekati 0 berarti arah gerak mingguan keduanya hampir tidak berhubungan secara linear pada periode ini. Korelasi tidak menunjukkan sebab-akibat dan berubah dari waktu ke waktu (lihat grafik bergulir)."),
      h("p", { class: "note" }, "Mengapa mingguan: emas dan kurs tidak punya harga di akhir pekan, sedangkan data BTC sebelum 2022 hanya mingguan. Return dihitung hanya antar tanggal yang punya harga segar (paling lama 3 hari) di KEDUA deret, sehingga periodenya selalu sejajar."),
    );
    roll.update({ series: [{ id: "korelasi", label: "Korelasi bergulir", cls: "ln-value", points: rr }], yFormat: (v) => nf(v, 1), xFormat: xYear, yDomain: [-1, 1], refLine: 0, height: 220,
      label: `Grafik korelasi bergulir ${w} minggu antara BTC dan ${name}, skala tetap −1 sampai +1: berkisar ${signed(lo.v, 2)} sampai ${signed(hi.v, 2)}.` });
    const za = zScores(rs.map((x) => x.ra)), zb = zScores(rs.map((x) => x.rb));
    sc.update({ points: za.map((y, i) => ({ x: zb[i], y })), fmt: (v) => nf(v, 0), xTitle: `Return mingguan ${name} (z)`, yTitle: "Return mingguan BTC (z)",
      label: `Diagram pencar ${rs.length} pasangan log return mingguan dalam satuan simpangan baku (z): sumbu X ${name}, sumbu Y BTC, skala sama. Korelasi ${signed(r, 2)}.` });
    src.replaceChildren(sourceNote(btc), sourceNote({ meta: o.meta }));
  };
  const load = (force: boolean) => {
    status.textContent = "Memuat data…";
    errBox.hidden = true;
    Promise.all([loadPrices("max", force), pair.value === "gold" ? loadGold(force) : loadFx(force)]).then(([b, o]) => {
      btc = b;
      if (pair.value === "gold") other.gold = o; else other.fx = o;
      status.textContent = "";
      render();
    }).catch((e) => { status.textContent = `${errorText(e)} Korelasi membutuhkan data nyata dari backend lokal (tidak ada versi ilustrasi).`; errBox.hidden = false; });
  };
  retry.addEventListener("click", () => load(true));
  pair.addEventListener("change", () => load(false));
  since.addEventListener("change", render);
  win.addEventListener("change", render);
  load(false);
  return h("div", { class: "widget", role: "group", "aria-label": "Korelasi BTC dengan aset lain" },
    h("div", { class: "grid2" }, h("label", { for: "cor-pair" }, "Pasangan", pair), h("label", { for: "cor-since" }, "Mulai", since), h("label", { for: "cor-win" }, "Jendela bergulir", win)),
    status, errBox, out,
    h("h3", {}, "Korelasi bergulir"),
    roll.el,
    axisNote("Sumbu X: tanggal akhir jendela (UTC). Sumbu Y: koefisien korelasi Pearson, skala tetap −1 sampai +1; garis tengah = 0 (tidak berkorelasi)."),
    h("h3", {}, "Diagram pencar return mingguan"),
    sc.el,
    axisNote("Tiap titik = satu minggu. Kedua sumbu dalam satuan simpangan baku (z = (return − rata-rata) ÷ σ), skala sama dan simetris di sekitar 0, agar bentuk hubungannya terlihat. Besarnya fluktuasi tiap aset dibandingkan di bagian 2."),
    src, eduNote());
}

// ---------- 4. Backtest aturan contoh dengan penjaga look-ahead ----------
const RULE_CHOICES: RuleId[] = ["ma", "ma-bocor", "terendah"];
function costInputs(prefix: string) {
  const feePct = h("input", { type: "number", id: `${prefix}-fee`, min: "0", max: "10", step: "0.1", value: "0.5", inputmode: "decimal" }) as HTMLInputElement;
  const feeFixed = h("input", { type: "number", id: `${prefix}-fixed`, min: "0", max: "100", step: "0.5", value: "1", inputmode: "decimal" }) as HTMLInputElement;
  const slip = h("input", { type: "number", id: `${prefix}-slip`, min: "0", max: "500", step: "5", value: "20", inputmode: "decimal" }) as HTMLInputElement;
  return {
    els: [feePct, feeFixed, slip],
    view: [
      h("label", { for: `${prefix}-fee` }, "Fee persentase per order (%)", feePct),
      h("label", { for: `${prefix}-fixed` }, "Fee tetap per order (USD)", feeFixed),
      h("label", { for: `${prefix}-slip` }, "Slippage (basis poin; 100 bp = 1%)", slip),
    ],
    get: (): Costs => ({ feePct: Number(feePct.value) / 100, feeFixed: Number(feeFixed.value), slipBps: Number(slip.value) }),
  };
}
/** Data harian tanpa celah: tiap hari memakai harga terakhir yang tercatat (sebelum 2022 bisa basi sampai 6 hari). */
function dailyGrid(d: LoadedPrices): { pts: PricePoint[]; ds: number | null } {
  const p = d.points;
  return { pts: regularize(p, p[0].t, p[p.length - 1].t, 1).points, ds: dailySince(p) };
}

export function backtestWidget(): HTMLElement {
  let data: { pts: PricePoint[]; ds: number | null; meta: LoadedPrices["meta"] } | null = null;
  const start = h("input", { type: "date", id: "bt-start" }) as HTMLInputElement;
  const end = h("input", { type: "date", id: "bt-end" }) as HTMLInputElement;
  const interval = h("select", { id: "bt-interval" }, h("option", { value: "harian" }, "Harian"), h("option", { value: "mingguan", selected: true }, "Mingguan"), h("option", { value: "bulanan" }, "Bulanan")) as HTMLSelectElement;
  const base = h("input", { type: "number", id: "bt-base", min: "1", max: "100000", step: "1", value: "100", inputmode: "decimal" }) as HTMLInputElement;
  const rule = h("select", { id: "bt-rule" }, ...RULE_CHOICES.map((id) => h("option", { value: id }, RULES[id].label))) as HTMLSelectElement;
  const guard = h("input", { type: "checkbox", id: "bt-guard", checked: true }) as HTMLInputElement;
  const costs = costInputs("bt");
  const explain = h("p", { class: "note", id: "bt-explain" });
  const out = h("div", { id: "bt-out", "aria-live": "polite" });
  const src = h("div");
  const chart = lineChart({ series: [], yFormat: pnlShort, xFormat: xYear, label: "Grafik backtest belum dihitung", refLine: 0, yZero: false, height: 260 });

  const calc = () => {
    if (!data) return;
    const id = rule.value as RuleId;
    explain.textContent = RULES[id].explain;
    const inp = { start: parseDate(start.value), end: parseDate(end.value), interval: interval.value as Interval, base: Number(base.value), costs: costs.get(), allowFuture: !guard.checked };
    const err = Number.isNaN(inp.start) || Number.isNaN(inp.end) ? "Isi tanggal mulai dan akhir." : validateBacktest(data.pts, inp);
    if (err) { out.replaceChildren(h("p", { class: "result bad", id: "bt-result" }, err)); chart.update({ series: [], yFormat: pnlShort, xFormat: xYear, label: "Grafik backtest kosong" }); return; }
    const a = backtest(data.pts, "dca", inp);
    const b = backtest(data.pts, id, inp);
    const cheat = !RULES[id].honest && !b.error;
    const col = (r: BacktestResult, f: (r: BacktestResult) => string) => (r.error ? "–" : f(r));
    const pnl = (r: BacktestResult) => r.value - r.invested;
    out.replaceChildren(
      b.error
        ? h("div", { class: "result bad", id: "bt-result", "data-lookahead": "1" }, h("p", {}, "Backtest DIHENTIKAN oleh penjaga look-ahead."), h("p", {}, h("code", {}, b.error)), h("p", {}, "Aturan ini membaca data yang belum ada pada saat keputusan. Matikan penjaga hanya untuk melihat betapa menyesatkannya hasil yang “bocor”."))
        : cheat
          ? h("p", { class: "result bad", id: "bt-result", "data-impossible": "1" }, `MUSTAHIL: aturan ini membaca ${b.peeks.toLocaleString("id-ID")} kali data masa depan. Angka di kolomnya tidak mungkin dicapai di dunia nyata.`)
          : h("p", { class: "result", id: "bt-result" }, `Backtest ${fmtDate(inp.start)} – ${fmtDate(a.endT)}: DCA tetap menyetor ${usd(a.invested)}, aturan contoh ${usd(b.invested)}. Modal berbeda, jadi bandingkan juga laba/rugi dalam USD, bukan hanya persentase.`),
      grid("bt-table", ["Ukuran", "DCA tetap", cheat ? `${RULES[id].label} — MUSTAHIL` : RULES[id].label], [
        ["Jumlah order dieksekusi", String(a.buys), col(b, (r) => String(r.buys))],
        ["Total disetor (termasuk biaya)", usd(a.invested), col(b, (r) => usd(r.invested))],
        ["Fee dibayar", usd(a.fees, 2), col(b, (r) => usd(r.fees, 2))],
        ["Hilang karena slippage", usd(a.slippage, 2), col(b, (r) => usd(r.slippage, 2))],
        ["BTC terkumpul", fmtBtc(a.btc), col(b, (r) => fmtBtc(r.btc))],
        ["Rata-rata biaya per BTC (termasuk biaya)", usdAuto(a.avgCost), col(b, (r) => usdAuto(r.avgCost))],
        [`Nilai pada ${fmtDate(a.endT)}`, usd(a.value), col(b, (r) => usd(r.value))],
        ["Laba/rugi (USD)", usd(pnl(a)), col(b, (r) => usd(pnl(r)))],
        ["Perubahan (%)", fmtPct(a.change), col(b, (r) => fmtPct(r.change))],
        ["Membaca data masa depan", "0 kali", b.error ? "dihentikan" : `${b.peeks.toLocaleString("id-ID")} kali`],
      ]),
      ...(a.skipped ? [h("p", { class: "note" }, `${a.skipped} order DCA tidak dieksekusi karena nominalnya tidak lebih besar dari fee tetap.`)] : []),
      ...(b.shortHistory ? [h("p", { class: "note" }, `${b.shortHistory} keputusan pertama belum punya ${MA_DAYS} hari riwayat, jadi aturan memakai setoran dasar.`)] : []),
      ...(data.ds !== null && inp.start < data.ds + MA_DAYS * DAY ? [h("p", { class: "note", id: "bt-stale" }, `Sebagian rentang (atau riwayat ${MA_DAYS} hari sebelum tanggal mulai) jatuh sebelum ${fmtDate(data.ds)}, saat data hanya mingguan: hari tanpa harga memakai harga terakhir yang tercatat (bisa basi sampai 6 hari). Ini mengurangi realisme harga eksekusi.`)] : []),
      h("p", { class: "note" }, "Keputusan untuk suatu hari hanya boleh memakai harga sampai KEMARIN; eksekusi memakai harga hari itu (ditambah slippage). Parameter aturan contoh (200 hari, 2× dan 0,5×) dipilih bebas untuk latihan, bukan hasil optimasi dan bukan saran."),
    );
    const series = [{ id: "dca", label: "DCA tetap", cls: "ln-value", points: a.series.map((s) => ({ t: s.t, v: s.value - s.invested })) }];
    if (!b.error) series.push({ id: "aturan", label: RULES[id].label, cls: cheat ? "ln-bad" : "ln-lump", points: b.series.map((s) => ({ t: s.t, v: s.value - s.invested })) });
    chart.update({ series, yFormat: pnlShort, xFormat: xYear, refLine: 0, yZero: false, height: 260,
      label: `${data.meta ? "" : "ILUSTRASI, bukan harga nyata. "}Grafik laba/rugi (nilai − total disetor) dalam USD dari ${fmtDate(inp.start)} sampai ${fmtDate(a.endT)}. Akhir: DCA tetap ${usd(pnl(a))}${b.error ? "; aturan dihentikan penjaga look-ahead" : `; ${RULES[id].label} ${usd(pnl(b))}${cheat ? " (MUSTAHIL)" : ""}`}.` });
  };
  for (const el of [start, end, interval, base, rule, guard, ...costs.els]) { el.addEventListener("change", calc); if (el.tagName === "INPUT") el.addEventListener("input", calc); }

  const setData = (d: LoadedPrices) => {
    data = { ...dailyGrid(d), meta: d.meta };
    const first = data.pts[0].t, last = data.pts[data.pts.length - 1].t;
    start.min = end.min = isoDate(first);
    start.max = end.max = isoDate(last);
    start.value = isoDate(Math.max(first + MA_DAYS * DAY, last - 3 * 365 * DAY));
    end.value = isoDate(last);
    src.replaceChildren(sourceNote(d));
    calc();
  };
  const ld = btcLoader("bt", setData);
  return h("div", { class: "widget", role: "group", "aria-label": "Backtest aturan contoh dengan penjaga look-ahead" },
    h("div", { class: "grid2" },
      h("label", { for: "bt-start" }, "Tanggal mulai", start),
      h("label", { for: "bt-end" }, "Tanggal akhir (penilaian)", end),
      h("label", { for: "bt-interval" }, "Jadwal keputusan", interval),
      h("label", { for: "bt-base" }, "Setoran dasar per jadwal (USD)", base),
      h("label", { for: "bt-rule" }, "Aturan pembanding (contoh, bukan strategi)", rule),
      ...costs.view),
    explain,
    h("label", { class: "check", for: "bt-guard" }, guard, h("span", {}, "Penjaga look-ahead aktif (hanya data sampai kemarin yang boleh dibaca)")),
    ld.status, ld.errBox, out,
    h("div", { class: "pchart-legend", "aria-hidden": "true" }, h("span", { class: "lg ln-value" }, "DCA tetap"), h("span", { class: "lg ln-lump" }, "Aturan contoh"), h("span", { class: "lg ln-bad" }, "Aturan MUSTAHIL (penjaga mati)")),
    chart.el,
    axisNote("Sumbu X: tanggal (UTC). Sumbu Y: laba/rugi di atas kertas = nilai portofolio − total disetor, dalam USD. Garis 0 = impas."),
    behind("cara penjaga bekerja", h("pre", {}, h("code", {}, `class PastView {
  at(i) {
    if (i > this.decisionIdx - 1) {          // data hari ini atau sesudahnya
      if (!this.allowFuture) throw new LookAheadError(...);
      this.peeks++;                          // mode "curang": dihitung
    }
    return this.pts[i];
  }
}
// aturan jujur:  v.at(v.cutoff)       → harga kemarin
// aturan bocor:  v.at(v.decisionIdx)  → harga hari ini (belum diketahui saat keputusan)`))),
    src, eduNote());
}

// ---------- 5. Skenario fee dan slippage ----------
export function costsWidget(): HTMLElement {
  let data: { pts: PricePoint[]; meta: LoadedPrices["meta"] } | null = null;
  const monthly = h("input", { type: "number", id: "cost-monthly", min: "10", max: "100000", step: "10", value: "300", inputmode: "decimal" }) as HTMLInputElement;
  const start = h("input", { type: "date", id: "cost-start" }) as HTMLInputElement;
  const end = h("input", { type: "date", id: "cost-end" }) as HTMLInputElement;
  const costs = costInputs("cost");
  const out = h("div", { id: "cost-out", "aria-live": "polite" });
  const src = h("div");
  const calc = () => {
    if (!data) return;
    const s = parseDate(start.value), e = parseDate(end.value), m = Number(monthly.value), c = costs.get();
    const probe = { start: s, end: e, interval: "bulanan" as Interval, base: m, costs: c };
    const err = Number.isNaN(s) || Number.isNaN(e) ? "Isi tanggal mulai dan akhir." : !(m >= 10) ? "Anggaran bulanan minimal 10 USD." : validateBacktest(data.pts, probe);
    if (err) { out.replaceChildren(h("p", { class: "result bad", id: "cost-result" }, err)); return; }
    const rows = costScenarios(data.pts, s, e, m, c);
    const label: Record<Interval, string> = { harian: "Harian", mingguan: "Mingguan", bulanan: "Bulanan" };
    const worst = rows.reduce((a, b) => (b.lostPct > a.lostPct ? b : a)), best = rows.reduce((a, b) => (b.lostPct < a.lostPct ? b : a));
    out.replaceChildren(
      h("p", { class: "result", id: "cost-result" }, `Anggaran sama ${usd(m)} per bulan. Bagian yang hilang ke fee dan slippage: ${rows.map((r) => `${label[r.interval].toLowerCase()} ${pct(r.lostPct, 2)}`).join(", ")}.`),
      grid("cost-table", ["Jadwal", "Per order", "Jumlah order", "Total disetor", "Fee + slippage", "Bagian hilang", "Nilai akhir", "Nilai tanpa biaya"],
        rows.map((r) => [label[r.interval], usd(r.perBuy, 2), r.buys.toLocaleString("id-ID"), usd(r.invested), usd(r.lost, 2), pct(r.lostPct, 2), usd(r.value), usd(r.valueNoCost)])),
      h("p", { class: "note" }, `Selisih bagian hilang antara ${label[worst.interval].toLowerCase()} dan ${label[best.interval].toLowerCase()}: ${nf((worst.lostPct - best.lostPct) * 100, 2)} poin persentase. Fee tetap per order paling terasa pada order kecil yang sering; fee persentase dan slippage kira-kira sama untuk semua jadwal.`),
      h("p", { class: "note" }, "Angka fee dan slippage di sini adalah CONTOH yang bisa diubah, bukan tarif penyedia mana pun. Tarif nyata berbeda per layanan, metode bayar, dan ukuran order; pajak tidak dihitung."),
    );
  };
  for (const el of [monthly, start, end, ...costs.els]) { el.addEventListener("change", calc); el.addEventListener("input", calc); }
  const ld = btcLoader("cost", (d) => {
    const g = dailyGrid(d);
    data = { pts: g.pts, meta: d.meta };
    const first = g.pts[0].t, last = g.pts[g.pts.length - 1].t;
    start.min = end.min = isoDate(first);
    start.max = end.max = isoDate(last);
    start.value = isoDate(Math.max(first, last - 3 * 365 * DAY));
    end.value = isoDate(last);
    src.replaceChildren(sourceNote(d));
    calc();
  });
  return h("div", { class: "widget", role: "group", "aria-label": "Skenario fee dan slippage" },
    h("div", { class: "grid2" },
      h("label", { for: "cost-monthly" }, "Anggaran per bulan (USD)", monthly),
      h("label", { for: "cost-start" }, "Tanggal mulai", start),
      h("label", { for: "cost-end" }, "Tanggal akhir", end),
      ...costs.view),
    ld.status, ld.errBox, out, src, eduNote());
}

