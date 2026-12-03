// Visual Modul 1 Expert: "jaringan jujur vs penyerang", SIMULASI langkah demi langkah (three/data/attackSim).
//  - Double spend: penyerang membayar toko sambil menambang cabang rahasia berisi tx-balik; dirilis bila lebih panjang
//    setelah toko mengirim barang. Peluangnya dibandingkan dengan rumus whitepaper dan hitungan pasti.
//  - Selfish mining: mesin keadaan Eyal & Sirer (sama dengan widget di Materi), dengan blok rahasia/rilis/yatim.
// Tidak ada kunci, jaringan, atau siaran di sini.
import { statusBadge } from "../../components/ui";
import { attackerSuccess } from "../../core/consensus";
import { selfishRevenue, selfishThreshold } from "../../core/security";
import {
  type DoubleSpend, type Selfish, GIVE_UP, finishRace, newDoubleSpend, newSelfish, nextRace, raceExact, raceMany, selfishShare, stepDouble, stepSelfish,
} from "../../three/data/attackSim";
import { doubleView, selfishView } from "../../three/data/attackView";
import type { AttackView } from "../../three/data/levelViews";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m1-expert";
const STEP_MS = 700;
const SEED = 7;
const MC_TRIALS = 1000;
const fmt = (n: number) => n.toLocaleString("id-ID");
const pct = (x: number, d = 1) => `${(x * 100).toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
/** Peluang kecil ditulis dengan digit bermakna, bukan "0,0%". */
const prob = (x: number) => (x >= 0.001 || x === 0 ? pct(x, x >= 0.1 ? 1 : 2) : `${(x * 100).toLocaleString("id-ID", { maximumSignificantDigits: 2 })}%`);

export function m1xVisual(stage: Stage): LevelVisual {
  let scenario: AttackView["scenario"] = "double";
  let q = 0.3, z = 2, alpha = 0.35, gamma = 0.5;
  let ds: DoubleSpend = newDoubleSpend(q, z, SEED);
  let sm: Selfish = newSelfish(alpha, gamma, SEED);
  let mc: { wins: number; trials: number; runs: number } = { wins: 0, trials: 0, runs: 0 };
  let timer: number | null = null;
  let note: string | null = null;

  const opt = (value: string, text: string, selected: boolean) => h("option", { value, ...(selected ? { selected: true } : {}) }, text);
  const modeSel = h("select", { id: "m1xv-mode" }, opt("double", "Double spend: balapan konfirmasi", true), opt("selfish", "Selfish mining", false)) as HTMLSelectElement;
  const qSel = h("select", { id: "m1xv-q" }) as HTMLSelectElement;
  const zSel = h("select", { id: "m1xv-z" }, ...[0, 1, 2, 3, 4, 5, 6].map((x) => opt(String(x), `${x} konfirmasi`, x === z))) as HTMLSelectElement;
  const gSel = h("select", { id: "m1xv-gamma" }, ...[0, 0.25, 0.5, 0.75, 1].map((x) => opt(String(x), `${x * 100}%`, x === gamma))) as HTMLSelectElement;
  const stepB = h("button", { type: "button", class: "btn", id: "m1xv-step" }, "Satu blok");
  const runB = h("button", { type: "button", class: "btn ghost", id: "m1xv-run", "aria-pressed": "false" }, "Jalankan");
  const resetB = h("button", { type: "button", class: "btn ghost", id: "m1xv-reset" }, "Ulang");
  const finishB = h("button", { type: "button", class: "ghost hud-btn", id: "m1xv-finish" }, "Selesaikan balapan");
  const nextB = h("button", { type: "button", class: "ghost hud-btn", id: "m1xv-next" }, "Balapan baru");
  const manyB = h("button", { type: "button", class: "ghost hud-btn", id: "m1xv-many" }, `${fmt(MC_TRIALS)} balapan cepat`);
  const fastB = h("button", { type: "button", class: "ghost hud-btn", id: "m1xv-fast" }, `+${fmt(MC_TRIALS)} blok cepat`);
  const status = h("p", { class: "note lr-status", "aria-live": "polite", id: "m1xv-status" });

  function fillQ() {
    const opts = scenario === "double" ? [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.55] : [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45];
    const cur = scenario === "double" ? q : alpha;
    fill(qSel, ...opts.map((x) => opt(String(x), `${Math.round(x * 100)}%${x > 0.5 ? " (mayoritas)" : ""}`, Math.abs(x - cur) < 1e-9)));
  }
  const stop = () => { if (timer !== null) { clearInterval(timer); timer = null; } };
  const resetSim = () => { ds = newDoubleSpend(q, z, SEED); sm = newSelfish(alpha, gamma, SEED); mc = { wins: 0, trials: 0, runs: 0 }; };
  const act = (fn: () => void) => { note = null; fn(); render(); };
  const tick = () => {
    if (scenario === "double") { if (ds.outcome) nextRace(ds); else stepDouble(ds); }
    else stepSelfish(sm);
  };
  stepB.addEventListener("click", () => act(() => { if (scenario === "double" && ds.outcome) nextRace(ds); else tick(); }));
  runB.addEventListener("click", () => { if (timer !== null) stop(); else timer = window.setInterval(() => { tick(); render(); }, STEP_MS); render(); });
  resetB.addEventListener("click", () => act(() => { stop(); resetSim(); }));
  finishB.addEventListener("click", () => act(() => { stop(); finishRace(ds); }));
  nextB.addEventListener("click", () => act(() => { if (!ds.outcome) finishRace(ds); nextRace(ds); }));
  manyB.addEventListener("click", () => act(() => {
    const r = raceMany(q, z, MC_TRIALS, SEED * 1000 + mc.runs);
    mc = { wins: mc.wins + r.wins, trials: mc.trials + r.trials, runs: mc.runs + 1 };
  }));
  fastB.addEventListener("click", () => act(() => { stop(); for (let i = 0; i < MC_TRIALS; i++) stepSelfish(sm); }));
  modeSel.addEventListener("change", () => act(() => { stop(); scenario = modeSel.value as AttackView["scenario"]; fillQ(); }));
  qSel.addEventListener("change", () => act(() => { stop(); if (scenario === "double") q = Number(qSel.value); else alpha = Number(qSel.value); resetSim(); }));
  zSel.addEventListener("change", () => act(() => { stop(); z = Number(zSel.value); resetSim(); }));
  gSel.addEventListener("change", () => act(() => { stop(); gamma = Number(gSel.value); resetSim(); }));

  const qLabel = h("span", {}, "Hashrate penyerang");
  const zLab = h("label", { for: "m1xv-z", class: "lr-label" }, "Toko menunggu", zSel);
  const gLab = h("label", { for: "m1xv-gamma", class: "lr-label", title: "Porsi penambang jujur yang menambang di atas blok pool saat dua cabang seri" }, "γ saat seri", gSel);
  const dsCtl = h("div", { class: "row" }, finishB, nextB, manyB);
  const smCtl = h("div", { class: "row" }, fastB);
  const badge = h("div", { class: "row" }, statusBadge("simulasi", "SIMULASI: 1 langkah = 1 blok"));
  const controls = h("div", { class: "lr-controls panel" },
    badge,
    h("div", { class: "row" }, h("label", { for: "m1xv-mode", class: "lr-label" }, "Skenario", modeSel), h("label", { for: "m1xv-q", class: "lr-label" }, qLabel, qSel), zLab, gLab),
    h("div", { class: "row" }, stepB, runB, resetB),
    dsCtl, smCtl, status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  let ver = 0;
  let v: AttackView = doubleView(ds, { wins: 0, total: 0 });
  const observed = () => ({ wins: ds.history.wins + mc.wins, total: ds.history.total + mc.trials });
  function render() {
    ver++;
    v = scenario === "double" ? doubleView(ds, observed()) : selfishView(sm);
    stage.levelView(ROOM, v);
    const isDs = scenario === "double";
    dsCtl.style.display = zLab.style.display = isDs ? "" : "none";
    smCtl.style.display = gLab.style.display = isDs ? "none" : "";
    qLabel.textContent = isDs ? "Hashrate penyerang q" : "Hashrate pool α";
    finishB.toggleAttribute("disabled", !!ds.outcome);
    runB.textContent = timer !== null ? "Hentikan" : "Jalankan";
    runB.setAttribute("aria-pressed", String(timer !== null));
    stepB.textContent = isDs && ds.outcome ? "Balapan berikutnya" : "Satu blok";
    fill(status, note ?? (isDs ? dsStatus() : smStatus()));
    status.classList.toggle("bad", !!note);
    fill(data, ...(isDs ? dsData() : smData()));
    fill(fallback, svg());
  }

  // ---------- Double spend ----------
  function dsStatus(): string {
    const P = ds.pub.length, S = ds.priv.length;
    if (ds.outcome === "menang") return `Balapan ${ds.race}: penyerang MENANG. Barang sudah dikirim setelah ${ds.z} konfirmasi, lalu ${S} blok rahasia dirilis (lebih panjang dari ${P} blok jujur). Semua node pindah rantai; tx-bayar batal karena bentrok dengan tx-balik.`;
    if (ds.outcome === "gagal") return `Balapan ${ds.race}: penyerang menyerah setelah tertinggal lebih dari ${GIVE_UP} blok. tx-bayar tetap sah; blok rahasianya terbuang.`;
    if (ds.step === 0) return `Penyerang (hashrate ${pct(q, 0)}) membayar toko dengan tx-bayar dan diam-diam menambang tx-balik. Tekan Satu blok: setiap langkah satu blok ditemukan, oleh penyerang dengan peluang ${pct(q, 0)}.`;
    const shop = ds.delivered === null ? `tx-bayar ${Math.min(P, ds.z)}/${ds.z} konfirmasi, toko masih menunggu` : "barang sudah dikirim";
    const need = ds.delivered === null ? "Penyerang menunggu toko mengirim barang dulu." : `Penyerang perlu ${P - S + 1} blok lagi lebih banyak dari jaringan jujur untuk menang.`;
    return `Balapan ${ds.race}: jaringan jujur ${P} blok, penyerang ${S} blok rahasia; ${shop}. ${need}`;
  }

  function dsData(): HTMLElement[] {
    const P = ds.pub.length, S = ds.priv.length;
    const shop = ds.outcome === "menang" ? "barang terkirim, pembayaran BATAL" : ds.delivered !== null ? "barang terkirim" : `menunggu (${Math.min(P, ds.z)}/${ds.z})`;
    const obs = observed();
    const exact = raceExact(q, z, true);
    const se = mc.trials ? Math.sqrt((exact * (1 - exact)) / mc.trials) : 0;
    return [
      h("h2", { class: "lr-sub" }, "Balapan ini (SIMULASI)"),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Balapan ke-"), h("td", { class: "mono" }, fmt(ds.race))),
        h("tr", {}, h("th", { scope: "row" }, "Hashrate penyerang (q)"), h("td", { class: "mono" }, pct(q, 0))),
        h("tr", {}, h("th", { scope: "row" }, "Konfirmasi yang ditunggu toko (z)"), h("td", { class: "mono" }, String(z))),
        h("tr", {}, h("th", { scope: "row" }, "Blok jujur sejak tx-bayar"), h("td", { class: "mono", id: "m1xv-pub" }, fmt(P))),
        h("tr", {}, h("th", { scope: "row" }, "Blok rahasia penyerang"), h("td", { class: "mono", id: "m1xv-priv" }, fmt(S))),
        h("tr", {}, h("th", { scope: "row" }, "Toko"), h("td", { id: "m1xv-shop" }, shop)),
        h("tr", { class: ds.outcome === "menang" ? "bad" : "" }, h("th", { scope: "row" }, "Hasil"), h("td", { id: "m1xv-outcome" }, ds.outcome === "menang" ? "penyerang menang (double spend berhasil)" : ds.outcome === "gagal" ? "penyerang menyerah" : "berlangsung")))),
      h("h2", { class: "lr-sub" }, `Peluang berhasil pada q = ${pct(q, 0)}`),
      h("table", { class: "lr-table grid", id: "m1xv-odds" },
        h("thead", {}, h("tr", {}, ...["z", "Whitepaper (Poisson, menyusul)", "Pasti, menyusul", "Pasti, harus lebih panjang"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...[0, 1, 2, 3, 4, 5, 6].map((k) => h("tr", { class: k === z ? "on" : "" },
          h("th", { scope: "row" }, String(k)), h("td", { class: "mono" }, prob(attackerSuccess(q, k))), h("td", { class: "mono" }, prob(raceExact(q, k, false))), h("td", { class: "mono" }, prob(raceExact(q, k, true))))))),
      h("p", { class: "note" }, "Kolom pertama: rumus whitepaper bagian 11 (pendekatan Poisson; berhasil = menyusul sama panjang). Kolom kedua: hitungan pasti model yang sama (binomial negatif + gambler's ruin; Rosenfeld 2012). Untuk q kecil whitepaper meremehkan peluangnya, mis. q = 10%, z = 5: 0,091% vs 0,178%. Kolom ketiga: aturan node sungguhan dan simulasi ini, rantai penyerang harus LEBIH panjang, karena saat seri node tetap di blok yang lebih dulu diterima. Mulai q = 50%, penyerang pasti berhasil, berapa pun z."),
      h("h2", { class: "lr-sub" }, "Teramati vs hitungan pasti"),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Balapan langkah demi langkah"), h("td", { class: "mono", id: "m1xv-hist" }, ds.history.total ? `${fmt(ds.history.wins)} menang dari ${fmt(ds.history.total)}` : "belum ada yang selesai")),
        h("tr", {}, h("th", { scope: "row" }, "Balapan cepat (Monte Carlo)"), h("td", { class: "mono", id: "m1xv-mc" }, mc.trials ? `${fmt(mc.wins)} menang dari ${fmt(mc.trials)} (${pct(mc.wins / mc.trials, 2)}; ±${pct(2 * se, 2)} wajar)` : "belum dijalankan")),
        h("tr", {}, h("th", { scope: "row" }, "Hitungan pasti (aturan ini)"), h("td", { class: "mono", id: "m1xv-exact" }, prob(exact))),
        h("tr", {}, h("th", { scope: "row" }, "Gabungan teramati"), h("td", { class: "mono" }, obs.total ? pct(obs.wins / obs.total, 2) : "—")))),
      h("p", { class: "note" }, `Satu langkah = satu blok; waktu antarblok tidak dimodelkan. Penyerang menyerah bila tertinggal lebih dari ${GIVE_UP} blok setelah barang dikirim (peluang menyusul dari situ ≤ (q/p)^${GIVE_UP + 1}, diabaikan). Balapan dimulai dengan penyerang belum punya blok rahasia; bila ia menambang lebih dulu (serangan Finney), peluangnya lebih besar.`),
      log(ds.log),
    ];
  }

  // ---------- Selfish mining ----------
  function smStatus(): string {
    const last = sm.log.at(-1);
    const share = selfishShare(sm);
    if (!last) return `Pool egois (hashrate ${pct(alpha, 0)}) menyimpan blok temuannya dan hanya merilisnya untuk mengalahkan blok jujur. Tekan Satu blok.`;
    return `${last} Porsi blok pool sejauh ini ${pct(share)} (hashrate ${pct(alpha, 0)}).`;
  }

  function smData(): HTMLElement[] {
    const share = selfishShare(sm);
    const formula = selfishRevenue(alpha, gamma);
    const thr = selfishThreshold(gamma);
    const counted = sm.pool + sm.honest;
    return [
      h("h2", { class: "lr-sub" }, "Jujur vs pool egois (SIMULASI)"),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", { scope: "row" }, "Langkah (blok ditemukan)"), h("td", { class: "mono" }, fmt(sm.step))),
        h("tr", {}, h("th", { scope: "row" }, "Blok pool di rantai utama"), h("td", { class: "mono", id: "m1xv-pool" }, fmt(sm.pool))),
        h("tr", {}, h("th", { scope: "row" }, "Blok jujur di rantai utama"), h("td", { class: "mono", id: "m1xv-honest" }, fmt(sm.honest))),
        h("tr", {}, h("th", { scope: "row" }, "Blok yatim (jujur / pool)"), h("td", { class: "mono", id: "m1xv-orphans" }, `${fmt(sm.orphH)} / ${fmt(sm.orphP)}`)),
        h("tr", {}, h("th", { scope: "row" }, "Porsi blok pool (SIMULASI)"), h("td", { class: "mono", id: "m1xv-share" }, counted ? pct(share, 2) : "—")),
        h("tr", {}, h("th", { scope: "row" }, "Porsi adil (= hashrate α)"), h("td", { class: "mono" }, pct(alpha, 0))),
        h("tr", {}, h("th", { scope: "row" }, "Rumus Eyal & Sirer"), h("td", { class: "mono", id: "m1xv-formula" }, pct(formula, 2))),
        h("tr", {}, h("th", { scope: "row" }, `Ambang untung (γ = ${pct(gamma, 0)})`), h("td", { class: "mono", id: "m1xv-threshold" }, `α > ${pct(thr, 1)}`)),
        h("tr", { class: formula > alpha ? "bad" : "" }, h("th", { scope: "row" }, "Menurut rumus"), h("td", { id: "m1xv-verdict" }, formula > alpha ? "pool egois mendapat LEBIH dari porsi adilnya" : "pool egois mendapat kurang dari porsi adilnya (lebih untung jujur)")))),
      h("p", { class: "note" }, `Hasil pendek sangat acak; tekan "+${fmt(MC_TRIALS)} blok cepat" beberapa kali dan lihat porsinya mendekati rumus. Blok yatim adalah kerja yang terbuang: dengan selfish mining, rantai utama tumbuh lebih lambat daripada jumlah blok yang ditemukan (${counted ? `${fmt(counted)} dari ${fmt(sm.step)}` : "—"}), lalu penyesuaian difficulty (tidak dimodelkan di sini) menurunkannya sehingga pendapatan per waktu pool ikut naik.`),
      h("h2", { class: "lr-sub" }, `Blok di jendela (${v.blocks.length})`),
      h("table", { class: "lr-table grid", id: "m1xv-blocks" },
        h("thead", {}, h("tr", {}, ...["Blok", "Tinggi", "Penemu", "Status"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...[...v.blocks].sort((a, b) => b.height - a.height || a.lane - b.lane).slice(0, 14).map((b) => h("tr", { class: b.status === "yatim" ? "bad" : "" },
          h("th", { scope: "row", class: "mono" }, b.id), h("td", { class: "mono" }, fmt(b.height)), h("td", {}, b.owner === "penyerang" ? "pool" : b.owner === "jujur" ? "jujur" : "awal"), h("td", {}, b.status))))),
      log(sm.log),
    ];
  }

  function log(lines: string[]): HTMLElement {
    const last = lines.slice(-6).reverse();
    return h("div", {}, h("h2", { class: "lr-sub" }, "Catatan terakhir"),
      last.length ? h("ol", { class: "lr-rules", id: "m1xv-log" }, ...last.map((x) => h("li", {}, x))) : h("p", { class: "note", id: "m1xv-log" }, "Belum ada kejadian."));
  }

  // ---------- Ilustrasi 2D ----------
  function svg(): SVGSVGElement {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 480 220");
    s.setAttribute("class", "fallback-svg");
    s.setAttribute("role", "img");
    const secret = v.blocks.filter((b) => b.status === "rahasia").length, orph = v.blocks.filter((b) => b.status === "yatim").length;
    s.setAttribute("aria-label", v.scenario === "double"
      ? `Ilustrasi SIMULASI double spend: jalur atas cabang jujur ${ds.pub.length} blok dengan tx-bayar, jalur bawah cabang penyerang ${ds.priv.length} blok (${secret} rahasia) dengan tx-balik. ${ds.outcome === "menang" ? "Penyerang menang; cabang jujur yatim." : ds.outcome === "gagal" ? "Penyerang menyerah." : "Balapan berlangsung."}`
      : `Ilustrasi SIMULASI selfish mining: rantai utama di tengah, cabang jujur di atas, cabang pool di bawah (${secret} blok rahasia), ${orph} blok yatim di jendela. Porsi blok pool ${pct(selfishShare(sm))}.`);
    const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
      if (text) el.textContent = text;
      s.append(el);
    };
    const minH = Math.min(...v.blocks.map((b) => b.height));
    for (const b of v.blocks) {
      const x = 20 + (b.height - minH) * 36, y = 100 - b.lane * 40;
      add("rect", { x, y, width: 26, height: 26, class: `fb-block${b.owner === "penyerang" ? " fb-bad" : ""}${b.status === "rahasia" ? " fb-dup" : ""}${b.status === "yatim" ? " fb-dim" : ""}` });
      if (b.tx) add("circle", { cx: x + 13, cy: y - 6, r: 4, class: b.tx === "tx-balik" ? "fb-bad" : "fb-path" });
    }
    add("text", { x: 470, y: 60, "text-anchor": "end", class: "fb-text" }, "jujur");
    add("text", { x: 470, y: 180, "text-anchor": "end", class: "fb-text" }, v.scenario === "double" ? "penyerang" : "pool");
    return s;
  }

  // ---------- Label 3D ----------
  const tags = new Map<string, HTMLElement>();
  const tag = (k: string) => { let el = tags.get(k); if (!el) { el = h("span", { class: "lr-tag" }); tags.set(k, el); labels.append(el); } return el; };
  let sig = "";
  stage.onAnchors((a) => {
    let nx = `${ver}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const used = new Set<string>();
    const prio = (k: string) => (k === "toko" ? 0 : k.startsWith("tip:") ? 1 : k.startsWith("grp:") ? 2 : 3);
    const keys = [...a.keys()].sort((x, y) => prio(x) - prio(y));
    const atkName = v.scenario === "double" ? "Penyerang" : "Pool egois";
    // Ponsel (layar < 600 px): label lebih pendek, nilai hashrate cukup di label kelompok.
    const compact = window.innerWidth < 600;
    for (const k of keys) {
      const p = a.get(k)!;
      let text = "", on = false, bad = false, secret = false;
      if (k === "grp:jujur") text = compact ? `Jujur · ${pct(1 - v.share, 0)}` : `Jaringan jujur · ${pct(1 - v.share, 0)} hashrate`;
      else if (k === "grp:penyerang") { text = compact ? `${v.scenario === "double" ? "Penyerang" : "Pool"} · ${pct(v.share, 0)}` : `${atkName} · ${pct(v.share, 0)} hashrate`; bad = true; }
      else if (k.startsWith("tip:")) {
        const lane = Number(k.slice(4));
        const inLane = v.blocks.filter((b) => b.lane === lane);
        const top = inLane.reduce((m, b) => (b.height > m.height ? b : m), inLane[0]);
        if (!top) continue;
        const balik = v.scenario === "double" ? " · tx-balik" : "";
        if (lane === 0) text = v.outcome === "menang" ? "Rantai utama (kini milik penyerang)" : "Rantai utama";
        else if (lane === 1) text = compact ? `Jujur · ${inLane.length} blok` : `Cabang jujur · ${inLane.length} blok`;
        else if (lane === -1) {
          const hidden = inLane.filter((b) => b.status === "rahasia").length;
          text = compact ? (hidden ? `${hidden} rahasia${balik}` : `${inLane.length} dirilis`) : hidden ? `${atkName}: ${inLane.length} blok, ${hidden} rahasia${balik}` : `${atkName}: ${inLane.length} blok dirilis`;
          bad = true; secret = hidden > 0;
        }
        else if (lane === 2) text = `Yatim · ${top.id} (jujur)`;
        else { text = `Yatim · ${top.id} (${v.scenario === "double" ? "penyerang" : "pool"})`; bad = true; }
        if (v.tie && (lane === 1 || lane === -1)) text += " · seri";
      } else if (k === "toko" && v.merchant) {
        const m = v.merchant;
        text = compact ? (m.voided ? "Toko: BATAL" : m.delivered ? "Toko: dikirim" : `Toko: ${Math.min(m.conf, m.z)}/${m.z}`)
          : m.voided ? "Toko: barang terkirim, tx-bayar BATAL" : m.delivered ? "Toko: barang dikirim" : `Toko: tx-bayar ${Math.min(m.conf, m.z)}/${m.z} konfirmasi`;
        bad = m.voided; on = m.delivered && !m.voided;
      }
      else if (k.startsWith("val:")) { const b = v.bars.find((x) => x.key === k.slice(4)); if (!b || (compact && b.key === "hash")) continue; text = v.fairPct !== null && b.key === "hash" ? `hashrate = porsi adil ${prob(b.pct / 100)}` : `${b.short} ${prob(b.pct / 100)}`; on = b.tone === "cyan"; bad = b.tone === "danger"; secret = b.tone === "orange"; }
      else continue;
      const el = tag(k);
      used.add(k);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", on);
      el.classList.toggle("bad", bad);
      el.classList.toggle("secret", secret);
      items.push({ el, x: p.x, y: p.y, visible: p.visible });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => {
    if (key.startsWith("blk:")) {
      const b = v.blocks.find((x) => x.id === key.slice(4));
      if (b) { note = null; fill(status, `Blok ${b.id} di tinggi ${fmt(b.height)}, ditemukan ${b.owner === "penyerang" ? (v.scenario === "double" ? "penyerang" : "pool egois") : b.owner === "jujur" ? "jaringan jujur" : "sebelum skenario"}: ${b.status}${b.tx ? `, memuat ${b.tx}` : ""}.`); }
    } else if (key === "grp:jujur") fill(status, `Jaringan jujur: ${pct(1 - v.share, 0)} hashrate, selalu menambang di atas ujung terpanjang yang ia lihat.`);
    else if (key === "grp:penyerang") fill(status, `${v.scenario === "double" ? "Penyerang" : "Pool egois"}: ${pct(v.share, 0)} hashrate. Blok rahasianya tidak terlihat jaringan sampai dirilis.`);
    else if (key === "toko") fill(status, dsStatus());
  });

  fillQ();
  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D SIMULASI jaringan jujur vs penyerang. Kiri atas: lima node cyan, jaringan jujur. Kiri bawah: satu node merah, penyerang (pada selfish mining: pool egois); ukurannya mengikuti porsi hashrate. Tengah: jalur blok. Jalur tengah adalah rantai utama, jalur atas cabang jujur yang sedang bersaing, jalur bawah cabang penyerang. Blok rahasia hanya bertepi putus-putus merah karena jaringan belum melihatnya. Blok yatim terdorong ke jalur paling luar dan memudar. Pada double spend, titik oranye di blok jujur pertama adalah tx-bayar dan oktahedron di atasnya adalah toko (hijau saat barang dikirim, merah saat pembayaran batal); titik merah di blok penyerang pertama adalah tx-balik. Kanan: batang perbandingan, yaitu hashrate penyerang, peluang berhasil atau porsi blok, dan hasil teramati atau rumus, dengan garis hijau porsi adil.",
    dispose: () => stop(),
  };
}
