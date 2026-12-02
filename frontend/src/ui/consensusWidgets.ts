// Widget Modul 1 Mahir: propagasi dan blok stale, fork/reorg, peluang serangan, retarget, dan halving.
// Semua lokal di browser. Simulasi diberi label SIMULASI; retarget dan subsidi memakai rumus Bitcoin Core.
import {
  attackerSuccess, blockSubsidy, confirmationsFor, eras, formatBtc, HALVING_INTERVAL, issuedThrough, MAX_SUPPLY_SAT, retarget,
  RETARGET_INTERVAL, simulateAttack, simulateStale, TARGET_SPACING, TARGET_TIMESPAN,
} from "../core/consensus";
import {
  type ForkState, type NodeId, broadcastPayment, chainTo, confirmations, converged, mempoolOf, mine, newForkSim, relayAll, relayNext,
  reorgScenario, staleBlocks,
} from "../core/forksim";
import { targetHex } from "../core/pow";
import { behind, h } from "./dom";

const fmt = (n: number, d = 0) => n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const pctTxt = (f: number, d = 2) => `${fmt(f * 100, d)}%`;
const hex = (s: string) => h("code", { class: "hex" }, s);
const simTag = () => h("span", { class: "chip" }, "SIMULASI");
const row = (k: string, ...v: (Node | string)[]) => h("tr", {}, h("th", { scope: "row" }, k), h("td", {}, ...v));
const kv = (...rows: HTMLElement[]) => h("table", { class: "kv" }, h("tbody", {}, ...rows));
const scroll = (label: string, table: HTMLElement) => h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": `${label} (bisa digulir ke samping)` }, table);
const btn = (id: string, text: string, ghost = true) => h("button", { type: "button", id, class: ghost ? "ghost" : undefined }, text);
const num = (id: string, min: number, max: number, v: number, step = 1) =>
  h("input", { type: "number", id, min: String(min), max: String(max), step: String(step), value: String(v), inputmode: "decimal" }) as HTMLInputElement;
const clampNum = (el: HTMLInputElement, min: number, max: number, dflt: number) => {
  const v = Number(el.value);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : dflt;
};

// ---------- 1. Propagasi dan blok stale ----------
export function staleSimWidget(): HTMLElement {
  const delay = num("st-delay", 0, 120, 10, 0.5);
  const share = num("st-share", 5, 95, 50);
  const blocks = h("select", { id: "st-blocks" }, h("option", { value: "2016" }, "2.016 blok (±2 minggu)"), h("option", { value: "52560", selected: true }, "52.560 blok (±1 tahun)"), h("option", { value: "210000" }, "210.000 blok (±4 tahun)")) as HTMLSelectElement;
  const reseed = btn("st-reseed", "Ulangi dengan benih acak lain");
  const out = h("div", { "aria-live": "polite" });
  let seed = 1;

  const run = () => {
    const d = clampNum(delay, 0, 120, 10);
    const s = clampNum(share, 5, 95, 50) / 100;
    const n = Number(blocks.value);
    const r = simulateStale(n, d, s, seed);
    out.replaceChildren(
      h("p", { class: "result" }, simTag(), ` ${fmt(r.forks)} fork dari ${fmt(n)} blok: ${pctTxt(r.staleRate)} blok berakhir stale. Perkiraan rumus: ${pctTxt(r.theory)}.`),
      kv(
        row("Jeda propagasi", `${fmt(d, 1)} detik`),
        row("Porsi hashrate kelompok A / B", `${fmt(s * 100)}% / ${fmt(100 - s * 100)}%`),
        row("Fork per hari (≈144 blok)", fmt(r.staleRate * 144, 2)),
        row("Benih acak", String(seed)),
      ),
      h("p", { class: "note" }, d === 0 ? "Tanpa jeda tidak pernah ada fork: setiap penambang langsung tahu blok terbaru." : "Setiap fork membuang kerja satu penambang. Makin lama jeda, makin besar keuntungan penambang besar, karena ia selalu langsung tahu bloknya sendiri. Itu sebabnya jeda propagasi juga soal keadilan dan desentralisasi."),
    );
  };
  for (const el of [delay, share, blocks]) el.addEventListener("change", run);
  delay.addEventListener("input", run);
  reseed.addEventListener("click", () => { seed = (seed * 1103515245 + 12345) % 2147483647 || 7; run(); });
  run();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Simulasi propagasi dan blok stale" },
    h("div", { class: "grid2" }, h("label", { for: "st-delay" }, "Jeda propagasi (detik)", delay), h("label", { for: "st-share" }, "Hashrate kelompok A (%)", share), h("label", { for: "st-blocks" }, "Jumlah blok", blocks)),
    h("div", { class: "row" }, reseed),
    out,
  );
}

// ---------- 2. Fork dan reorganisasi ----------
const NODE_LABEL: Record<NodeId, string> = { A: "Penambang A", B: "Penambang B", anda: "Node Anda" };

export function forkRaceWidget(): HTMLElement {
  let s: ForkState = newForkSim(false);
  const auto = h("input", { type: "checkbox", id: "fk-auto" }) as HTMLInputElement;
  const pay = btn("fk-pay", "Siarkan pembayaran");
  const mineA = btn("fk-mine-a", "Penambang A menemukan blok", false);
  const mineB = btn("fk-mine-b", "Penambang B menemukan blok", false);
  const next = btn("fk-next", "Sebarkan 1 blok berikutnya");
  const all = btn("fk-all", "Sebarkan semua blok tertunda");
  const scen = btn("fk-scenario", "Skenario: reorg 1 blok");
  const reset = btn("fk-reset", "Reset");
  const status = h("p", { id: "fk-status", "aria-live": "polite" });
  const views = h("div", { class: "chain", id: "fk-views" });
  const tree = h("div", { id: "fk-tree" });
  const log = h("ol", { id: "fk-log" });
  let msg = "Mulai: siaran otomatis MATI, jadi blok baru tidak langsung sampai ke node lain. Siarkan pembayaran, lalu tambang dari A dan B.";

  const viewCard = (n: NodeId) => {
    const v = s.views[n];
    const chain = chainTo(s, v.tip);
    const stale = staleBlocks(s, n);
    const mp = mempoolOf(s, n);
    const conf = confirmations(s, n);
    return h("article", { class: "blk forkview", id: `fk-view-${n}` },
      h("h3", {}, NODE_LABEL[n]),
      h("p", { class: "note" }, "Rantai aktif: ", h("code", {}, chain.join(" → "))),
      h("p", { class: "note" }, `Ujung: ${v.tip} · tinggi ${s.blocks[v.tip].height} · kerja ${chain.length}`),
      h("p", { class: "note" }, `Stale menurut node ini: ${stale.length ? stale.join(", ") : "–"}`),
      h("p", { class: "note" }, `Mempool: ${mp.length ? mp.join(", ") : s.paymentAt.includes(n) ? "kosong" : "kosong (pembayaran belum sampai)"}`),
      h("p", { class: conf > 0 ? "result ok" : "note", id: `fk-conf-${n}` }, `Pembayaran: ${conf > 0 ? `${conf} konfirmasi` : s.paymentAt.includes(n) ? "0 konfirmasi (di mempool)" : "belum diketahui"}`),
      h("p", { class: "note" }, `Blok tertunda menuju node ini: ${s.pending[n].length ? s.pending[n].join(", ") : "–"}`),
    );
  };

  const draw = () => {
    auto.checked = s.autoRelay;
    pay.disabled = s.paymentAt.length > 0;
    const pendingAny = (Object.keys(s.pending) as NodeId[]).some((n) => s.pending[n].length > 0);
    next.disabled = all.disabled = !pendingAny;
    status.replaceChildren(simTag(), ` ${msg} `, converged(s) && !pendingAny ? "Semua node sepakat pada ujung yang sama." : "Node belum sepakat.");
    views.replaceChildren(viewCard("A"), viewCard("B"), viewCard("anda"));
    const blocks = Object.values(s.blocks).sort((a, b) => a.height - b.height || a.id.localeCompare(b.id));
    tree.replaceChildren(scroll("Tabel semua blok", h("table", { class: "grid" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Blok"), h("th", { scope: "col" }, "Tinggi"), h("th", { scope: "col" }, "Induk"), h("th", { scope: "col" }, "Isi"), h("th", { scope: "col" }, "Aktif di rantai"))),
      h("tbody", {}, ...blocks.map((b) => {
        const activeAt = (Object.keys(s.views) as NodeId[]).filter((n) => chainTo(s, s.views[n].tip).includes(b.id)).map((n) => NODE_LABEL[n]);
        return h("tr", {}, h("th", { scope: "row" }, b.id), h("td", {}, String(b.height)), h("td", {}, b.parent ?? "–"), h("td", {}, b.txs.join(", ")), h("td", {}, activeAt.join(", ") || "tidak ada (stale)"));
      })),
    )));
    log.replaceChildren(...(s.log.length ? s.log.map((e) => h("li", {},
      `${NODE_LABEL[e.node]}: reorg sedalam ${e.depth} blok. Dilepas ${e.disconnected.join(", ")}; disambung ${e.connected.join(", ")}. `,
      e.returnedToMempool.length ? `Kembali ke mempool: ${e.returnedToMempool.join(", ")}. ` : "Tidak ada transaksi yang kembali ke mempool. ",
      `Coinbase hilang: ${e.lostCoinbase.join(", ")}.`,
    )) : [h("li", {}, "Belum ada reorganisasi.")]));
  };

  const act = (fn: () => string) => () => { msg = fn(); draw(); };
  auto.addEventListener("change", act(() => {
    s.autoRelay = auto.checked;
    if (s.autoRelay) relayAll(s);
    return s.autoRelay ? "Siaran otomatis NYALA: setiap blok langsung sampai ke semua node, jadi fork tidak terjadi." : "Siaran otomatis MATI: blok baru menunggu sampai Anda menyebarkannya.";
  }));
  pay.addEventListener("click", act(() => { broadcastPayment(s); return s.autoRelay ? "Pembayaran disiarkan dan sampai ke semua node." : "Pembayaran disiarkan: sudah sampai ke Penambang A dan Node Anda, tetapi belum ke Penambang B."; }));
  mineA.addEventListener("click", act(() => { const b = mine(s, "A"); return `Penambang A menemukan ${b.id} di atas ${b.parent}.`; }));
  mineB.addEventListener("click", act(() => { const b = mine(s, "B"); return `Penambang B menemukan ${b.id} di atas ${b.parent}.`; }));
  next.addEventListener("click", act(() => { const id = relayNext(s); return id ? `Blok ${id} disebarkan ke node yang belum menerimanya.` : "Tidak ada blok tertunda."; }));
  all.addEventListener("click", act(() => { relayAll(s); return "Semua blok tertunda disebarkan, dalam urutan ditambang."; }));
  scen.addEventListener("click", act(() => { s = reorgScenario(); return "Skenario dimuat: pembayaran masuk A1, sementara B (yang belum menerima pembayaran) menambang B1 dan B2. Sebarkan blok satu per satu."; }));
  reset.addEventListener("click", act(() => { s = newForkSim(false); return "Reset. Siaran otomatis MATI."; }));
  draw();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Simulasi fork dan reorganisasi rantai" },
    h("label", { class: "check", for: "fk-auto" }, auto, h("span", {}, "Siarkan blok otomatis (tanpa jeda)")),
    h("div", { class: "row" }, pay, mineA, mineB),
    h("div", { class: "row" }, next, all, scen, reset),
    status,
    views,
    h("h3", {}, "Peristiwa reorganisasi"),
    log,
    behind("semua blok yang pernah ditambang", tree, h("p", { class: "note" }, "Di demo setiap blok bernilai kerja yang sama. Di Bitcoin asli node membandingkan total kerja (chainwork), bukan jumlah blok.")),
  );
}

// ---------- 3. Peluang serangan ----------
export function attackWidget(): HTMLElement {
  const q = num("atk-q", 1, 60, 10);
  const z = num("atk-z", 0, 100, 6);
  const out = h("div", { "aria-live": "polite" });
  const mc = h("div", { "aria-live": "polite", id: "atk-mc" });
  const run = btn("atk-run", "Jalankan Monte Carlo 20.000 kali");
  let seed = 11;

  const draw = () => {
    const qv = clampNum(q, 1, 60, 10) / 100;
    const zv = Math.round(clampNum(z, 0, 100, 6));
    const p = attackerSuccess(qv, zv);
    const need = confirmationsFor(qv);
    const zs = [0, 1, 2, 3, 4, 5, 6, 10, 20, 30];
    mc.replaceChildren();
    run.disabled = qv >= 0.5;
    out.replaceChildren(
      qv >= 0.5
        ? h("p", { class: "result bad", id: "atk-p" }, `q = ${fmt(qv * 100)}%: penyerang PASTI menyusul cepat atau lambat. Tidak ada jumlah konfirmasi yang cukup. Inilah serangan mayoritas (51%).`)
        : h("p", { class: p < 0.001 ? "result ok" : "result", id: "atk-p" }, `Peluang penyerang menyusul setelah ${zv} konfirmasi: ${p < 1e-7 && p > 0 ? p.toExponential(2) : fmt(p, 7)} (≈ ${pctTxt(p, 4)}).`),
      h("p", { class: "note", id: "atk-need" }, need === null ? "Konfirmasi minimum untuk peluang < 0,1%: tidak ada (q ≥ 50%)." : `Konfirmasi minimum untuk peluang < 0,1% pada q = ${fmt(qv * 100)}%: ${need}.`),
      scroll("Tabel peluang per konfirmasi", h("table", { class: "grid" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "z (konfirmasi)"), h("th", { scope: "col" }, "Peluang penyerang menyusul"))),
        h("tbody", {}, ...zs.map((zz) => h("tr", {}, h("th", { scope: "row" }, String(zz)), h("td", {}, fmt(attackerSuccess(qv, zz), 7))))),
      )),
    );
  };
  for (const el of [q, z]) { el.addEventListener("input", draw); el.addEventListener("change", draw); }
  run.addEventListener("click", () => {
    const qv = clampNum(q, 1, 60, 10) / 100;
    const zv = Math.round(clampNum(z, 0, 100, 6));
    run.disabled = true;
    mc.replaceChildren(h("p", { class: "note" }, "Menjalankan…"));
    setTimeout(() => {
      const t0 = performance.now();
      const r = simulateAttack(qv, zv, 20_000, seed);
      seed = (seed * 48271) % 2147483647;
      const ms = performance.now() - t0;
      mc.replaceChildren(
        h("p", { class: "result" }, simTag(), ` ${fmt(r.successes)} dari ${fmt(r.trials)} balapan dimenangkan penyerang: ${pctTxt(r.rate, 3)}. Rumus Nakamoto: ${pctTxt(attackerSuccess(qv, zv), 3)}.`),
        h("p", { class: "note" }, `Selesai dalam ${fmt(ms / 1000, 2)} dtk. Simulasi memakai kemajuan per blok (bukan pendekatan Poisson) dan menyerah bila tertinggal lebih dari 60 blok, jadi angkanya bisa sedikit berbeda dari rumus. Jalankan lagi untuk benih acak lain.`),
      );
      run.disabled = false;
    }, 0);
  });
  draw();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Kalkulator peluang serangan rantai" },
    h("div", { class: "grid2" }, h("label", { for: "atk-q" }, "Hashrate penyerang q (%)", q), h("label", { for: "atk-z" }, "Konfirmasi yang ditunggu z", z)),
    out,
    h("div", { class: "row" }, run),
    mc,
  );
}

// ---------- 4. Penyesuaian kesulitan ----------
interface RetargetPreset { id: string; label: string; bits: number; first: number; last: number; note: string }
const PRESETS: RetargetPreset[] = [
  { id: "rt-p-32256", label: "Blok #32256 (normal)", bits: 0x1d00ffff, first: 1261130161, last: 1262152739, note: "Periode #30240–#32255 di mainnet. Hasil Bitcoin Core: 0x1d00d86a." },
  { id: "rt-p-2016", label: "Blok #2016 (batas powLimit)", bits: 0x1d00ffff, first: 1231006505, last: 1233061996, note: "Periode pertama lebih lambat dari 14 hari, tetapi target tidak boleh lebih mudah dari powLimit. Hasil: 0x1d00ffff." },
  { id: "rt-p-68544", label: "Blok #68544 (batas ×4)", bits: 0x1c05a3f4, first: 1279008237, last: 1279297671, note: "Periode sangat cepat, dibatasi ¼ × 14 hari. Hasil: 0x1c0168fd." },
  { id: "rt-p-46368", label: "Batas ÷4 (waktu awal rekaan)", bits: 0x1c387f6f, first: 1263163443, last: 1269211443, note: "Vektor uji dengan waktu awal rekaan (bukan waktu blok asli). Periode terlalu lambat, dibatasi 4 × 14 hari. Hasil: 0x1d00e1fd." },
];

export function retargetWidget(): HTMLElement {
  const bits = h("input", { type: "text", id: "rt-bits", value: "1d00ffff", autocomplete: "off", spellcheck: false, inputmode: "text" }) as HTMLInputElement;
  const days = num("rt-days", -30, 120, 14, 0.01);
  const hr = h("input", { type: "range", id: "rt-hash", min: "-80", max: "500", step: "5", value: "0" }) as HTMLInputElement;
  const hrOut = h("output", { for: "rt-hash", id: "rt-hash-out" }, "0%");
  const out = h("div", { "aria-live": "polite" });
  const note = h("p", { class: "note", id: "rt-note" });
  let span: { first: number; last: number } | null = null;

  const draw = () => {
    const raw = bits.value.trim().replace(/^0x/i, "");
    const b = /^[0-9a-f]{1,8}$/i.test(raw) ? parseInt(raw, 16) >>> 0 : NaN;
    const d = clampNum(days, -30, 120, 14);
    const first = span?.first ?? 0;
    const last = span?.last ?? Math.round(d * 86400);
    let r;
    try {
      if (Number.isNaN(b)) throw new Error("bits harus 1–8 digit heksadesimal, mis. 1d00ffff");
      r = retarget({ oldBits: b, firstTime: first, lastTime: last });
    } catch (e) {
      out.replaceChildren(h("p", { class: "result bad", id: "rt-result" }, `Tidak bisa dihitung: ${(e as Error).message}`));
      return;
    }
    const up = r.difficultyRatio >= 1;
    out.replaceChildren(
      h("p", { class: "result", id: "rt-result" }, `Bits baru: 0x${r.newBits.toString(16).padStart(8, "0")} · ${Math.abs(r.difficultyRatio - 1) < 5e-5 ? "kesulitan tidak berubah" : `kesulitan ${up ? "naik" : "turun"} ${fmt(Math.abs(r.difficultyRatio - 1) * 100, 2)}%`} (×${fmt(r.difficultyRatio, 4)}).`),
      kv(
        row("Waktu aktual 2016 blok", `${fmt(r.actualTimespan)} dtk (${fmt(r.actualTimespan / 86400, 2)} hari)`),
        row("Waktu yang dipakai", `${fmt(r.usedTimespan)} dtk (${fmt(r.usedTimespan / 86400, 2)} hari)`, r.clamped ? h("b", {}, ` · dibatasi ${r.clamped === "bawah" ? "¼ × 14 hari (kesulitan maks. ×4)" : "4 × 14 hari (kesulitan min. ÷4)"}`) : ""),
        row("Rata-rata per blok", `${fmt(r.actualTimespan / (RETARGET_INTERVAL - 1) / 60, 2)} menit (target ${TARGET_SPACING / 60} menit)`),
        row("Target lama", hex(targetHex(r.oldTarget))),
        row("Target baru", hex(targetHex(r.newTarget))),
        row("Batas powLimit tercapai", r.hitPowLimit ? "ya: target dipotong ke batas termudah" : "tidak"),
      ),
      behind("perhitungan langkah demi langkah",
        h("p", { class: "note" }, `target_baru = target_lama × ${fmt(r.usedTimespan)} / ${fmt(TARGET_TIMESPAN)}, lalu dibulatkan ke bentuk compact (bits). Pembulatan ini membuat target yang tertulis di header sedikit berbeda dari hasil kali persis.`),
        h("p", { class: "note" }, "Rata-rata per blok dibagi 2015, bukan 2016: waktu diukur dari blok pertama sampai blok terakhir periode (galat off-by-one bersejarah)."),
      ),
    );
  };
  const fromHash = () => {
    const x = Number(hr.value);
    hrOut.textContent = `${x > 0 ? "+" : ""}${x}%`;
    span = null;
    days.value = (14 / (1 + x / 100)).toFixed(2);
    note.textContent = `Hashrate ${x >= 0 ? "naik" : "turun"} ${Math.abs(x)}% sepanjang periode, sehingga 2016 blok selesai dalam ±${fmt(14 / (1 + x / 100), 2)} hari (ILUSTRASI).`;
    draw();
  };
  hr.addEventListener("input", fromHash);
  days.addEventListener("input", () => { span = null; note.textContent = "Durasi periode diatur manual."; draw(); });
  bits.addEventListener("input", () => { span = null; draw(); });
  const presetBtns = PRESETS.map((p) => {
    const b = btn(p.id, p.label);
    b.addEventListener("click", () => {
      bits.value = p.bits.toString(16).padStart(8, "0");
      span = { first: p.first, last: p.last };
      days.value = ((p.last - p.first) / 86400).toFixed(2);
      hr.value = "0"; hrOut.textContent = "0%";
      note.textContent = p.note;
      draw();
    });
    return b;
  });
  draw();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Kalkulator penyesuaian kesulitan" },
    h("p", { class: "note" }, "Contoh dari vektor uji resmi Bitcoin Core (pow_tests.cpp):"),
    h("div", { class: "row" }, ...presetBtns),
    h("div", { class: "grid2" },
      h("label", { for: "rt-bits" }, "Bits periode lama (heks)", bits),
      h("label", { for: "rt-days" }, "Durasi 2016 blok (hari)", days),
      h("label", { for: "rt-hash" }, "Perubahan hashrate", hr, hrOut)),
    note,
    out,
  );
}

// ---------- 5. Halving ----------
const HALVING_DATES: Record<number, string> = { 1: "28 Nov 2012", 2: "9 Jul 2016", 3: "11 Mei 2020", 4: "20 Apr 2024" };
// Perkiraan tahun era mendatang dihitung dari halving terakhir yang sudah terjadi (blok 840.000, April 2024).
const LAST_HALVING = { height: 840_000, year: 2024.3 };

export function halvingWidget(): HTMLElement {
  const height = num("hv-height", 0, 7_000_000, 840_000);
  const out = h("div", { "aria-live": "polite" });
  const presets = [0, 210_000, 420_000, 630_000, 840_000, 1_050_000, 6_929_999, 6_930_000].map((x) => {
    const b = btn(`hv-p-${x}`, fmt(x));
    b.addEventListener("click", () => { height.value = String(x); draw(); });
    return b;
  });
  const all = eras();

  const draw = () => {
    const ht = Math.round(clampNum(height, 0, 7_000_000, 840_000));
    const sub = blockSubsidy(ht);
    const era = Math.floor(ht / HALVING_INTERVAL);
    const issued = issuedThrough(ht);
    const share = Number((issued * 1_000_000n) / MAX_SUPPLY_SAT) / 10_000;
    const nextH = (era + 1) * HALVING_INTERVAL;
    out.replaceChildren(
      h("p", { class: "result", id: "hv-result" }, `Tinggi ${fmt(ht)}: era ${era}, subsidi ${formatBtc(sub)} per blok.`),
      kv(
        row("Total dicetak subsidi s.d. blok ini", `${formatBtc(issued)} (${fmt(share, 4)}% dari maksimum)`),
        row("Pasokan maksimum", formatBtc(MAX_SUPPLY_SAT)),
        row("Halving berikutnya", sub === 0n ? "tidak ada lagi: subsidi sudah 0, penambang hanya menerima fee" : `blok ${fmt(nextH)} (${fmt(nextH - ht)} blok lagi ≈ ${fmt(((nextH - ht) * TARGET_SPACING) / 86400 / 365.25, 2)} tahun pada 10 menit/blok)`),
      ),
      h("p", { class: "note" }, "Angka “dicetak” adalah batas atas menurut aturan. Pasokan nyata sedikit lebih kecil, misalnya coinbase genesis tidak bisa dibelanjakan dan ada penambang yang mengklaim kurang. Perkiraan tahun di tabel hanya ILUSTRASI: dihitung dari halving April 2024 dengan asumsi tepat 10 menit per blok."),
      scroll("Tabel era subsidi", h("table", { class: "grid" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Era"), h("th", { scope: "col" }, "Mulai blok"), h("th", { scope: "col" }, "Subsidi"), h("th", { scope: "col" }, "Kumulatif"), h("th", { scope: "col" }, "Tanggal"))),
        h("tbody", {}, ...all.filter((e) => e.era <= 8 || e.era >= 31).map((e) => h("tr", { class: e.era === era ? "current" : undefined, "aria-current": e.era === era ? "true" : undefined },
          h("th", { scope: "row" }, String(e.era)), h("td", {}, fmt(e.startHeight)), h("td", {}, formatBtc(e.subsidy)), h("td", {}, formatBtc(e.cumulative)),
          h("td", {}, e.era === 0 ? "3 Jan 2009 (genesis)" : HALVING_DATES[e.era] ?? `±${Math.floor(LAST_HALVING.year + ((e.startHeight - LAST_HALVING.height) * TARGET_SPACING) / 86400 / 365.25)} (perkiraan)`))),
        ),
      )),
    );
  };
  height.addEventListener("input", draw);
  draw();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Kalkulator subsidi dan halving" },
    h("label", { for: "hv-height" }, "Tinggi blok", height),
    h("div", { class: "row" }, ...presets),
    out,
  );
}
