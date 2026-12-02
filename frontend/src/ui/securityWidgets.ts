// Widget Modul 1 Expert: selfish mining, batas dust, kapasitas on-chain, dan kanal pembayaran (Lightning).
// Semua lokal di browser; tidak ada transaksi nyata. Simulasi diberi label SIMULASI.
import { type Channel, closeCooperative, current, deltaVsLatest, forceClose, openChannel, pay } from "../core/channel";
import {
  type OutputType, dustThreshold, DUST_RELAY_FEE, MAX_BLOCK_WEIGHT, netValue, selfishRevenue, selfishThreshold, simulateSelfish, throughput,
  TYPICAL_INPUT_VSIZE,
} from "../core/security";
import { behind, h } from "./dom";

const fmt = (n: number, d = 0) => n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const pctTxt = (f: number, d = 2) => `${fmt(f * 100, d)}%`;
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
const thead = (...cols: string[]) => h("thead", {}, h("tr", {}, ...cols.map((c) => h("th", { scope: "col" }, c))));

// ---------- Selfish mining ----------
export function selfishWidget(): HTMLElement {
  const alpha = num("sm-alpha", 1, 49, 35);
  const gamma = num("sm-gamma", 0, 100, 0);
  const out = h("div", { "aria-live": "polite" });
  const sim = h("div", { "aria-live": "polite", id: "sm-sim" });
  const run = btn("sm-run", "Jalankan SIMULASI 200.000 blok");
  let seed = 5;

  const read = () => ({ a: clampNum(alpha, 1, 49, 35) / 100, g: clampNum(gamma, 0, 100, 0) / 100 });
  const draw = () => {
    const { a, g } = read();
    const r = selfishRevenue(a, g);
    const th = selfishThreshold(g);
    const gain = r - a;
    sim.replaceChildren();
    out.replaceChildren(
      h("p", { class: gain > 0 ? "result bad" : "result ok", id: "sm-result" },
        `α = ${pctTxt(a, 0)}, γ = ${pctTxt(g, 0)}: pool egois memperoleh ${pctTxt(r)} blok di rantai utama, `,
        gain > 0 ? `LEBIH dari porsi hashrate-nya (+${fmt(gain * 100, 2)} poin). Strategi ini menguntungkan.` : `KURANG dari porsi hashrate-nya (${fmt(gain * 100, 2)} poin). Lebih untung menambang jujur.`),
      h("p", { class: "note", id: "sm-threshold" }, `Ambang untuk γ = ${pctTxt(g, 0)}: α > ${pctTxt(th)} (rumus (1−γ)/(3−2γ)).`),
      scroll("Tabel pendapatan menurut α", h("table", { class: "grid" }, thead("α (hashrate pool)", "Pendapatan (rumus)", "Selisih"),
        h("tbody", {}, ...[0.1, 0.2, 0.25, 0.3, 1 / 3, 0.35, 0.4, 0.45].map((x) => {
          const rv = selfishRevenue(x, g);
          return h("tr", {}, h("th", { scope: "row" }, pctTxt(x, 1)), h("td", {}, pctTxt(rv)), h("td", {}, `${rv - x >= 0 ? "+" : ""}${fmt((rv - x) * 100, 2)} poin`));
        })))),
    );
  };
  for (const el of [alpha, gamma]) { el.addEventListener("input", draw); el.addEventListener("change", draw); }
  run.addEventListener("click", () => {
    const { a, g } = read();
    run.disabled = true;
    sim.replaceChildren(h("p", { class: "note" }, "Menjalankan…"));
    setTimeout(() => {
      const s = simulateSelfish(a, g, 200_000, seed);
      seed = (seed * 48271) % 2147483647;
      sim.replaceChildren(
        h("p", { class: "result" }, simTag(), ` Porsi pool di rantai utama: ${pctTxt(s.share)} (rumus ${pctTxt(selfishRevenue(a, g))}).`),
        kv(
          row("Blok pool di rantai utama", fmt(s.poolBlocks)),
          row("Blok jujur di rantai utama", fmt(s.honestBlocks)),
          row("Blok jujur yang terbuang (stale)", fmt(s.orphanedHonest)),
          row("Blok pool yang terbuang", fmt(s.orphanedPool)),
        ),
        h("p", { class: "note" }, "Total blok di rantai utama lebih sedikit dari jumlah blok yang ditemukan: kerja yang terbuang membuat jaringan seolah-olah lebih lambat sampai kesulitan disesuaikan. Jalankan lagi untuk benih acak lain."),
      );
      run.disabled = false;
    }, 0);
  });
  draw();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Kalkulator dan simulasi selfish mining" },
    h("div", { class: "grid2" }, h("label", { for: "sm-alpha" }, "α: hashrate pool egois (%)", alpha), h("label", { for: "sm-gamma" }, "γ: penambang jujur yang ikut cabang pool saat seri (%)", gamma)),
    out,
    h("div", { class: "row" }, run),
    sim,
  );
}

// ---------- Dust ----------
const TYPE_LABEL: Record<OutputType, string> = { p2pkh: "P2PKH (legacy)", p2sh: "P2SH", p2wpkh: "P2WPKH (SegWit v0)", p2wsh: "P2WSH (SegWit v0)", p2tr: "P2TR (Taproot)", op_return: "OP_RETURN (data)" };

export function dustWidget(): HTMLElement {
  const relay = num("du-relay", 0, 100_000, DUST_RELAY_FEE, 100);
  const value = num("du-value", 1, 1_000_000, 600);
  const rate = num("du-rate", 1, 1000, 10);
  const kind = h("select", { id: "du-kind" }, h("option", { value: "p2wpkh", selected: true }, "P2WPKH (68 vB per input)"), h("option", { value: "p2tr" }, "P2TR (58 vB per input)"), h("option", { value: "p2pkh" }, "P2PKH (148 vB per input)")) as HTMLSelectElement;
  const out = h("div", { "aria-live": "polite" });

  const draw = () => {
    const rf = Math.round(clampNum(relay, 0, 100_000, DUST_RELAY_FEE));
    const types: OutputType[] = ["p2pkh", "p2sh", "p2wpkh", "p2wsh", "p2tr", "op_return"];
    const k = kind.value as keyof typeof TYPICAL_INPUT_VSIZE;
    const v = Math.round(clampNum(value, 1, 1_000_000, 600));
    const fr = clampNum(rate, 1, 1000, 10);
    const inV = TYPICAL_INPUT_VSIZE[k];
    const net = netValue(v, fr, inV);
    const dust = dustThreshold(k as OutputType, rf).threshold;
    out.replaceChildren(
      scroll("Tabel batas dust per jenis output", h("table", { class: "grid", id: "du-table" }, thead("Jenis output", "Ukuran output", "Input minimum (asumsi Core)", "Batas dust"),
        h("tbody", {}, ...types.map((t) => {
          const d = dustThreshold(t, rf);
          return h("tr", {}, h("th", { scope: "row" }, TYPE_LABEL[t]), h("td", {}, `${d.outSize} B`), h("td", {}, t === "op_return" ? "tidak bisa dibelanjakan" : `${d.inSize} B`), h("td", { id: `du-${t}` }, t === "op_return" ? "0 (dikecualikan)" : `${fmt(d.threshold)} sat`));
        })))),
      h("p", { class: net <= 0 ? "result bad" : "result", id: "du-net" },
        `Koin ${fmt(v)} sat (${k.toUpperCase()}) pada ${fmt(fr, 1)} sat/vB: biaya membelanjakannya ±${fmt(Math.ceil(fr * inV))} sat, nilai bersih ${fmt(net)} sat. `,
        net <= 0 ? "Membelanjakannya justru rugi: koin ini praktis tidak berguna pada fee ini." : v < dust ? "Di bawah batas dust: node bawaan tidak akan meneruskan transaksi yang membuat output sekecil ini." : "Masih bernilai, tetapi bila asalnya tidak dikenal, bekukan saja agar tidak menghubungkan alamat Anda."),
    );
  };
  for (const el of [relay, value, rate, kind]) { el.addEventListener("input", draw); el.addEventListener("change", draw); }
  draw();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Kalkulator batas dust" },
    h("div", { class: "grid2" },
      h("label", { for: "du-relay" }, "Dust relay fee (sat/kvB)", relay),
      h("label", { for: "du-kind" }, "Jenis koin Anda", kind),
      h("label", { for: "du-value" }, "Nilai koin (sat)", value),
      h("label", { for: "du-rate" }, "Fee rate saat ini (sat/vB)", rate)),
    out,
    behind("rumus", h("p", { class: "note" }, "Batas dust = ceil(dust relay fee × (ukuran output + ukuran input minimum) / 1000). Input witness: 32 + 4 + 1 + ⌊107/4⌋ + 4 = 67 B; input legacy: 32 + 4 + 1 + 107 + 4 = 148 B. Nilai bersih di bawah memakai ukuran input nyata yang umum, yang bisa berbeda dari asumsi rumus dust.")),
  );
}

// ---------- Kapasitas ----------
const TX_PRESETS = [
  { id: "tp-p2wpkh", label: "P2WPKH 1→2 (141 vB)", vsize: 141 },
  { id: "tp-p2tr", label: "P2TR 1→2 (154 vB)", vsize: 154 },
  { id: "tp-p2pkh", label: "P2PKH 1→2 (226 vB)", vsize: 226 },
];

export function throughputWidget(): HTMLElement {
  const weight = num("tp-weight", 1, 400, 4, 0.5);
  const vsize = num("tp-vsize", 60, 5000, 141);
  const blockMB = num("tp-mb", 0.1, 400, 1.6, 0.1);
  const perPerson = num("tp-person", 0.1, 100, 2, 0.1);
  const out = h("div", { "aria-live": "polite" });
  const draw = () => {
    const w = clampNum(weight, 1, 400, 4) * 1_000_000;
    const t = throughput(w, clampNum(vsize, 60, 5000, 141), clampNum(blockMB, 0.1, 400, 1.6), clampNum(perPerson, 0.1, 100, 2));
    out.replaceChildren(
      h("p", { class: "result", id: "tp-result" }, `≈ ${fmt(t.txPerBlock)} transaksi per blok · ${fmt(t.tps, 1)} transaksi per detik · ${fmt(t.txPerDay)} per hari.`),
      kv(
        row("Pertumbuhan data rantai per tahun", `±${fmt(t.storagePerYearGB, 1)} GB (blok rata-rata ${fmt(clampNum(blockMB, 0.1, 400, 1.6), 1)} MB)`),
        row("Orang yang bisa dilayani", `±${fmt(t.peoplePerMonth)} orang bila tiap orang membuat ${fmt(clampNum(perPerson, 0.1, 100, 2), 1)} transaksi on-chain per bulan`),
        row("Dibanding batas saat ini", `${fmt(w / MAX_BLOCK_WEIGHT, 2)}× batas 4 juta WU`),
      ),
      h("p", { class: "note" }, w > MAX_BLOCK_WEIGHT
        ? "Blok lebih besar dari batas saat ini membutuhkan hard fork, dan setiap kenaikan menambah waktu propagasi, peluang blok stale, serta biaya full node (penyimpanan, bandwidth, verifikasi awal)."
        : "Ini batas atas kasar: semua blok dianggap penuh dengan transaksi seukuran rata-rata. Satu kanal Lightning hanya butuh transaksi on-chain saat dibuka dan ditutup, tetapi pembukaan kanal pun berebut ruang blok yang sama."),
    );
  };
  for (const el of [weight, vsize, blockMB, perPerson]) { el.addEventListener("input", draw); el.addEventListener("change", draw); }
  const presets = TX_PRESETS.map((p) => {
    const b = btn(p.id, p.label);
    b.addEventListener("click", () => { vsize.value = String(p.vsize); draw(); });
    return b;
  });
  draw();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Kalkulator kapasitas on-chain" },
    h("div", { class: "row" }, ...presets),
    h("div", { class: "grid2" },
      h("label", { for: "tp-weight" }, "Batas blok (juta WU)", weight),
      h("label", { for: "tp-vsize" }, "Ukuran transaksi rata-rata (vB)", vsize),
      h("label", { for: "tp-mb" }, "Ukuran blok rata-rata (MB, untuk penyimpanan)", blockMB),
      h("label", { for: "tp-person" }, "Transaksi on-chain per orang per bulan", perPerson)),
    out,
  );
}

// ---------- Kanal pembayaran ----------

export function channelWidget(): HTMLElement {
  let ch: Channel = openChannel("alice", 100_000);
  const amount = num("ln-amount", 1, 100_000, 10_000);
  const payAB = btn("ln-pay-ab", "Alice bayar Bob", false);
  const payBA = btn("ln-pay-ba", "Bob bayar Alice", false);
  const coop = btn("ln-coop", "Tutup kooperatif");
  const force = btn("ln-force", "Alice tutup paksa (keadaan terakhir)");
  const oldSel = h("select", { id: "ln-old" }) as HTMLSelectElement;
  const watching = h("input", { type: "checkbox", id: "ln-watch", checked: true }) as HTMLInputElement;
  watching.checked = true;
  const cheat = btn("ln-cheat", "Alice curang: siarkan keadaan lama");
  const reset = btn("ln-reset", "Buka kanal baru");
  const status = h("p", { id: "ln-status", "aria-live": "polite" });
  const states = h("div", { id: "ln-states" });
  const result = h("div", { id: "ln-result", "aria-live": "polite" });
  let msg = "Kanal dibuka: Alice menyetor 100.000 sat (1 transaksi on-chain). Saldo awal sepenuhnya milik Alice.";

  const draw = () => {
    const cur = current(ch);
    const closed = !!ch.closed;
    for (const b of [payAB, payBA, coop, force]) b.disabled = closed;
    const old = ch.states.slice(0, -1);
    oldSel.replaceChildren(...(old.length ? old.map((s) => h("option", { value: String(s.n) }, `Keadaan #${s.n}: Alice ${fmt(s.alice)} · Bob ${fmt(s.bob)}`)) : [h("option", { value: "" }, "Belum ada keadaan lama")]));
    const best = old.reduce<number | null>((b, s) => (b === null || s.alice > ch.states[b].alice ? s.n : b), null);
    if (best !== null) oldSel.value = String(best);
    cheat.disabled = closed || old.length === 0;
    oldSel.disabled = closed || old.length === 0;
    status.replaceChildren(simTag(), ` ${msg}`);
    states.replaceChildren(scroll("Tabel commitment kanal", h("table", { class: "grid" }, thead("Keadaan", "Alice", "Bob", "Status"),
      h("tbody", {}, ...ch.states.map((s) => h("tr", { "aria-current": s.n === cur.n ? "true" : undefined },
        h("th", { scope: "row" }, `#${s.n}`), h("td", {}, `${fmt(s.alice)} sat`), h("td", {}, `${fmt(s.bob)} sat`),
        h("td", {}, s.n === cur.n ? "berlaku (ditandatangani berdua, belum disiarkan)" : "dicabut (kunci pencabutan sudah diserahkan)")))))));
    const onchain = 1 + (ch.closed?.onchainTx ?? 0);
    if (!ch.closed) {
      result.replaceChildren(h("p", { class: "note" }, `Pembayaran off-chain: ${ch.payments} · transaksi on-chain sejauh ini: 1 (pembukaan).`));
      return;
    }
    const c = ch.closed;
    const d = deltaVsLatest(ch);
    const text = c.kind === "kooperatif" ? "Tutup kooperatif: kedua pihak menandatangani transaksi penutupan, dan dana langsung cair sesuai keadaan terakhir."
      : c.kind === "paksa" ? `Tutup paksa dengan keadaan terakhir: Bob langsung menerima bagiannya, sedangkan dana Alice tertahan ${c.delayBlocks} blok (to_self_delay).`
      : c.kind === "curang-dihukum" ? `Alice menyiarkan keadaan #${c.broadcastState} yang sudah dicabut. Bob (atau watchtower-nya) melihatnya dalam masa ${c.delayBlocks} blok, memakai kunci pencabutan, dan mengambil SELURUH dana kanal.`
      : `Alice menyiarkan keadaan #${c.broadcastState} dan tidak ada yang memantau selama ${c.delayBlocks} blok. Kecurangan lolos. Inilah alasan Anda perlu online atau memakai watchtower.`;
    result.replaceChildren(
      h("p", { class: c.kind === "curang-lolos" ? "result bad" : "result ok", id: "ln-outcome" }, text),
      kv(
        row("Diterima Alice", `${fmt(c.payout.alice)} sat (${d.alice >= 0 ? "+" : ""}${fmt(d.alice)} dibanding keadaan terakhir)`),
        row("Diterima Bob", `${fmt(c.payout.bob)} sat (${d.bob >= 0 ? "+" : ""}${fmt(d.bob)} dibanding keadaan terakhir)`),
        row("Transaksi on-chain total", `${onchain} (pembukaan + penutupan) untuk ${ch.payments} pembayaran`),
      ),
    );
  };
  const act = (fn: () => string) => () => {
    try { msg = fn(); } catch (e) { msg = `Ditolak: ${(e as Error).message}.`; }
    draw();
  };
  const amt = () => Math.round(clampNum(amount, 1, 100_000, 10_000));
  payAB.addEventListener("click", act(() => { const s = pay(ch, "alice", amt()); return `Alice membayar ${fmt(amt())} sat ke Bob → keadaan #${s.n}. Keadaan #${s.n - 1} dicabut. Tidak ada transaksi on-chain.`; }));
  payBA.addEventListener("click", act(() => { const s = pay(ch, "bob", amt()); return `Bob membayar ${fmt(amt())} sat ke Alice → keadaan #${s.n}. Keadaan #${s.n - 1} dicabut.`; }));
  coop.addEventListener("click", act(() => { closeCooperative(ch, "alice"); return "Kanal ditutup secara kooperatif."; }));
  force.addEventListener("click", act(() => { forceClose(ch, "alice", current(ch).n, watching.checked); return "Alice menutup paksa dengan keadaan terakhir."; }));
  cheat.addEventListener("click", act(() => { forceClose(ch, "alice", Number(oldSel.value), watching.checked); return `Alice mencoba menyiarkan keadaan lama #${oldSel.value}.`; }));
  reset.addEventListener("click", act(() => { ch = openChannel("alice", 100_000); return "Kanal baru dibuka: Alice menyetor 100.000 sat."; }));
  draw();
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Simulasi kanal pembayaran Lightning" },
    h("div", { class: "grid2" }, h("label", { for: "ln-amount" }, "Jumlah pembayaran (sat)", amount)),
    h("div", { class: "row" }, payAB, payBA),
    status,
    states,
    h("div", { class: "row" }, coop, force),
    h("div", { class: "grid2" }, h("label", { for: "ln-old" }, "Keadaan lama yang disiarkan Alice", oldSel)),
    h("label", { class: "check", for: "ln-watch" }, watching, h("span", {}, "Bob atau watchtower-nya memantau rantai")),
    h("div", { class: "row" }, cheat, reset),
    result,
  );
}
