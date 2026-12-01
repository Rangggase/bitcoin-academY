// Visual Modul 3 Pemula: setiap UTXO adalah koin 3D dengan nilainya; saldo adalah tumpukan koin; membayar menghabiskan
// koin utuh dan membuat koin baru. Koin berasal dari sesi bersama (data contoh, atau alamat yang diperiksa di Materi).
// Hanya data publik; tidak ada transaksi yang dibuat atau disiarkan di sini.
import { statusBadge } from "../../components/ui";
import { type Coin, coinScale, confirmationLabel, fmtSat, satToBtc, sumCoins } from "../../core/utxo";
import type { CoinView } from "../../three/data/levelViews";
import type { Stage } from "../../three/stage";
import { fill, h } from "../../ui/dom";
import { autoPick, coinId, coinView, currentPlan, resetToSample, setFocus, setPayment, shownCoins, subscribeUtxo, togglePicked, utxoState } from "../../ui/utxoSession";
import { type LevelVisual, placeLabels } from "./levelRoom";

const NS = "http://www.w3.org/2000/svg";
const ROOM = "lv-m3-pemula";
const ME = "visual";
type Mode = CoinView["mode"];
const MODES: [Mode, string][] = [["pisah", "Koin terpisah"], ["tumpuk", "Saldo = tumpukan"], ["bayar", "Bayar"]];
const shortTx = (t: string) => `${t.slice(0, 8)}…${t.slice(-6)}`;

export function m3Visual(stage: Stage): LevelVisual {
  let mode: Mode = "pisah";

  // ---------- Kendali ----------
  const modeBtns = MODES.map(([m, label]) => {
    const b = h("button", { type: "button", class: "ghost hud-btn", "aria-pressed": "false" }, label);
    b.addEventListener("click", () => { mode = m; render(); });
    return b;
  });
  const source = h("div", { class: "row" });
  const coinRow = h("div", { class: "row lr-coin-row", role: "group", "aria-label": "Pilih koin" });
  const pay = h("input", { type: "number", id: "m3p-pay", min: "1", step: "1", inputmode: "numeric" }) as HTMLInputElement;
  const fee = h("input", { type: "number", id: "m3p-fee", min: "0", step: "1", inputmode: "numeric" }) as HTMLInputElement;
  const onNum = () => setPayment(Number(pay.value), Number(fee.value), ME);
  pay.addEventListener("input", onNum);
  fee.addEventListener("input", onNum);
  const auto = h("button", { type: "button", class: "btn ghost" }, "Pilih otomatis");
  auto.addEventListener("click", () => autoPick(ME));
  const payCtl = h("div", { class: "lr-mode" },
    h("div", { class: "grid2" }, h("label", { for: "m3p-pay", class: "lr-label" }, "Bayar (sat)", pay), h("label", { for: "m3p-fee", class: "lr-label" }, "Fee (sat)", fee)),
    h("div", { class: "row" }, auto));
  const status = h("p", { class: "note lr-status", "aria-live": "polite" });
  const controls = h("div", { class: "lr-controls panel" }, source, h("div", { class: "row", role: "group", "aria-label": "Susunan koin" }, ...modeBtns), coinRow, payCtl, status);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  const pickCoin = (id: string) => { if (mode === "bayar") togglePicked(id, ME); else setFocus(id, ME); };

  // ---------- Gambar ----------
  let rowSig = "";
  function render() {
    const st = utxoState();
    const d = st.data;
    const coins = shownCoins();
    const hiddenCount = d.utxos.length - coins.length;
    const total = sumCoins(d.utxos);
    const plan = currentPlan();
    stage.levelView(ROOM, coinView(mode));
    modeBtns.forEach((b, i) => { b.setAttribute("aria-pressed", String(MODES[i][0] === mode)); b.classList.toggle("on", MODES[i][0] === mode); });

    // Sumber data: selalu jelas mana simulasi dan mana data jaringan.
    const back = d.simulated ? null : h("button", { type: "button", class: "btn ghost" }, "Pakai koin contoh");
    back?.addEventListener("click", () => resetToSample(ME));
    fill(source,
      d.simulated ? statusBadge("simulasi", "SIMULASI: koin contoh") : statusBadge("nyata", `Data nyata · ${d.network_label}`),
      back,
      d.simulated ? h("span", { class: "note" }, "Periksa alamat di Materi bagian 3 untuk melihat koinnya di sini.") : null);

    // Tombol koin hanya dibangun ulang bila isinya berubah, supaya fokus keyboard tidak hilang.
    const on = (id: string) => (mode === "bayar" ? st.picked.has(id) : st.focus === id);
    const sig = coins.map((c) => `${coinId(c)}:${c.confirmations}`).join("|");
    if (sig !== rowSig) {
      rowSig = sig;
      fill(coinRow, ...coins.map((c, i) => {
        const b = h("button", { type: "button", class: "ghost hud-btn" }, `#${i + 1} · ${fmtSat(c.value)}`);
        b.addEventListener("click", () => pickCoin(coinId(c)));
        return b;
      }));
    }
    coins.forEach((c, i) => {
      const b = coinRow.children[i] as HTMLElement;
      b.setAttribute("aria-pressed", String(on(coinId(c))));
      b.classList.toggle("on", on(coinId(c)));
    });
    coinRow.setAttribute("aria-label", mode === "bayar" ? "Pilih koin yang dibayarkan (input)" : "Pilih koin untuk dilihat dari dekat");
    payCtl.hidden = mode !== "bayar";
    if (document.activeElement !== pay) pay.value = String(st.pay);
    if (document.activeElement !== fee) fee.value = String(st.fee);
    auto.toggleAttribute("disabled", coins.length === 0);

    status.textContent = coins.length === 0
      ? "Alamat ini tidak punya koin: saldo 0. Tidak ada tumpukan untuk digambar."
      : mode === "bayar"
        ? plan.ok
          ? `Koin dihabiskan UTUH: input ${fmtSat(plan.inputTotal)} = penerima ${fmtSat(plan.payment)} + kembalian ${fmtSat(plan.change)} + fee ${fmtSat(plan.fee)} sat.${plan.error ? ` ${plan.error}` : ""}`
          : plan.error ?? "Tidak valid."
        : `Saldo = ${d.utxos.length} koin, total ${fmtSat(total)} sat.${hiddenCount > 0 ? ` Digambar ${coins.length} terbesar; ${hiddenCount} koin lain tetap dihitung.` : ""}`;
    status.classList.toggle("bad", mode === "bayar" && coins.length > 0 && !plan.ok);

    renderData(coins, total);
    fill(fallback, fallbackSvg(coins, plan.ok));
  }

  function renderData(coins: Coin[], total: number) {
    const st = utxoState();
    const d = st.data;
    const plan = currentPlan();
    const f = coins.find((c) => coinId(c) === st.focus) ?? null;
    const unconf = d.utxos.filter((c) => c.confirmations === 0);
    const parts: (Node | null)[] = [];
    if (mode === "bayar") {
      const inputs = coins.filter((c) => st.picked.has(coinId(c)));
      const pending = inputs.filter((c) => c.confirmations === 0).length;
      parts.push(
        h("h2", { class: "lr-sub" }, "Rencana pembayaran"),
        coins.length ? statusBadge(plan.ok ? "ok" : "danger", plan.ok ? "Cukup" : "Belum sah") : null,
        h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", { scope: "row" }, "Input"), h("td", { class: "mono" }, inputs.length ? `${inputs.map((c) => fmtSat(c.value)).join(" + ")} = ${fmtSat(plan.inputTotal)}` : "-")),
          h("tr", {}, h("th", { scope: "row" }, "Penerima"), h("td", { class: "mono" }, plan.ok ? `${fmtSat(plan.payment)} (koin baru)` : "-")),
          h("tr", {}, h("th", { scope: "row" }, "Kembalian"), h("td", { class: "mono" }, plan.ok ? (plan.change ? `${fmtSat(plan.change)} (koin baru milik Anda)` : "tidak ada") : "-")),
          h("tr", {}, h("th", { scope: "row" }, "Fee"), h("td", { class: "mono" }, plan.ok ? `${fmtSat(plan.fee)} (selisih untuk penambang, bukan koin)` : "-")),
          h("tr", {}, h("th", { scope: "row" }, "Saldo sesudah"), h("td", { class: "mono" }, plan.ok ? `${fmtSat(total)} − ${fmtSat(plan.payment)} − ${fmtSat(plan.fee)} = ${fmtSat(total - plan.payment - plan.fee)} sat` : "-")))),
        plan.ok ? h("p", { class: "note" }, `Periksa: ${fmtSat(plan.inputTotal)} − (${fmtSat(plan.payment)} + ${fmtSat(plan.change)}) = ${fmtSat(plan.fee)} sat fee.`) : h("p", { class: "result bad" }, plan.error ?? ""),
        pending ? h("p", { class: "note" }, `${pending} koin input masih 0 konfirmasi (mempool). Transaksi asalnya masih bisa diganti atau hilang.`) : null,
        h("p", { class: "note" }, "Simulasi konsep: tidak ada transaksi yang dibuat, ditandatangani, atau disiarkan."));
    } else {
      parts.push(
        h("h2", { class: "lr-sub" }, "Saldo"),
        h("p", { class: "data-value mono", id: "m3p-total" }, `${fmtSat(total)} sat`),
        h("p", { class: "note" }, `${satToBtc(total)} tBTC = jumlah ${d.utxos.length} koin. Angka ini tidak tersimpan di rantai; ia dihitung.`),
        d.utxos.length && d.utxos.length <= 12 ? h("p", { class: "note mono" }, `${[...d.utxos].sort((a, b) => b.value - a.value).map((c) => fmtSat(c.value)).join(" + ")} = ${fmtSat(total)}`) : null,
        unconf.length ? h("p", { class: "note" }, `Terkonfirmasi ${fmtSat(total - sumCoins(unconf))} sat; di mempool ${fmtSat(sumCoins(unconf))} sat (${unconf.length} koin).`) : null);
    }
    if (f && mode !== "bayar") {
      parts.push(
        h("h2", { class: "lr-sub" }, "Koin terpilih"),
        statusBadge(f.confirmations > 0 ? "ok" : "warn", confirmationLabel(f.confirmations)),
        h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", { scope: "row" }, "Nilai"), h("td", { class: "mono" }, `${fmtSat(f.value)} sat`)),
          h("tr", {}, h("th", { scope: "row" }, "Outpoint"), h("td", {}, h("code", { class: "hex" }, coinId(f)))),
          h("tr", {}, h("th", { scope: "row" }, "Konfirmasi"), h("td", { class: "mono" }, f.block_height == null ? "0 (belum masuk blok)" : `${fmtSat(d.tip_height)} − ${fmtSat(f.block_height)} + 1 = ${fmtSat(f.confirmations)}`)))),
        h("p", { class: "note" }, "Outpoint (txid:nomor output) adalah identitas koin. Motif di muka koin adalah glif dari txid itu."));
    }
    parts.push(
      h("h2", { class: "lr-sub" }, "Semua koin"),
      coins.length ? h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel koin" }, h("table", { class: "grid lr-table" },
        h("thead", {}, h("tr", {}, ...["#", "Nilai (sat)", "Konf.", "Outpoint"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, ...coins.map((c, i) => h("tr", {}, h("td", { class: "mono" }, String(i + 1)), h("td", { class: "mono" }, fmtSat(c.value)), h("td", { class: "mono" }, fmtSat(c.confirmations)), h("td", {}, h("code", { title: coinId(c) }, `${shortTx(c.txid)}:${c.vout}`))))))) : h("p", { class: "note" }, "Tidak ada koin."),
      h("p", { class: "note" }, d.simulated ? "SIMULASI: nilai, txid, dan tinggi blok dibuat-buat untuk belajar." : `Sumber: explorer ${d.network_label}, dibaca ${d.fetched_at}. Alamat: `, d.simulated ? null : h("code", { class: "hex" }, d.address)),
      h("p", { class: "note" }, "Cara membaca gambar: diameter koin mengikuti nilai (skala logaritmik), tebal semua koin sama. Tinggi tumpukan menunjukkan jumlah koin, bukan nilainya."));
    fill(data, ...parts);
  }

  function fallbackSvg(coins: Coin[], planOk: boolean): SVGSVGElement {
    const st = utxoState();
    const svg = document.createElementNS(NS, "svg");
    const cols = Math.min(6, Math.max(1, coins.length));
    const rows = Math.max(1, Math.ceil(coins.length / 6));
    svg.setAttribute("viewBox", `0 0 ${cols * 80} ${rows * 80}`);
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    const max = Math.max(1, ...coins.map((c) => c.value));
    svg.setAttribute("aria-label", coins.length ? `Ilustrasi ${coins.length} koin UTXO: ${coins.map((c) => `${fmtSat(c.value)} sat`).join(", ")}.${mode === "bayar" ? ` ${st.picked.size} koin dipilih sebagai input${planOk ? "" : "; rencana belum sah"}.` : ""}` : "Tidak ada koin di alamat ini.");
    coins.forEach((c, i) => {
      const cx = (i % 6) * 80 + 40, cy = Math.floor(i / 6) * 80 + 40;
      const on = mode === "bayar" ? st.picked.has(coinId(c)) : st.focus === coinId(c);
      const circle = document.createElementNS(NS, "circle");
      for (const [k, v] of [["cx", cx], ["cy", cy], ["r", 34 * coinScale(c.value, max)], ["class", `fb-block${on ? " fb-path" : ""}${c.confirmations === 0 ? " fb-dup" : ""}`]] as const) circle.setAttribute(k, String(v));
      const t = document.createElementNS(NS, "text");
      for (const [k, v] of [["x", cx], ["y", cy + 4], ["text-anchor", "middle"], ["class", "fb-text"]] as const) t.setAttribute(k, String(v));
      t.textContent = fmtSat(c.value);
      svg.append(circle, t);
    });
    return svg;
  }

  // ---------- Label 3D ----------
  const tags = new Map<string, HTMLElement>();
  const tag = (k: string) => { let el = tags.get(k); if (!el) { el = h("span", { class: "lr-tag" }); tags.set(k, el); labels.append(el); } return el; };
  let sig = "";
  let ver = 0;
  stage.onAnchors((a) => {
    let nx = `${ver}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const st = utxoState();
    const coins = shownCoins();
    const plan = currentPlan();
    const few = coins.length <= 8; // banyak koin: nilai sudah tertulis di muka koin; label lengkap ada di zona Data
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    const used = new Set<string>();
    for (const [k, p] of a) {
      let text = "", show = true, dx = 0;
      if (k === "total") { text = `Saldo ${fmtSat(sumCoins(st.data.utxos))} sat = ${st.data.utxos.length} koin`; }
      else if (k === "group:dompet") { text = "Dompet"; show = coins.some((c) => !st.picked.has(coinId(c))); }
      else if (k === "group:input") { text = `Input ${fmtSat(plan.inputTotal)}`; show = st.picked.size > 0; }
      else if (k === "out:pay") text = "Penerima";
      else if (k === "out:change") text = "Kembalian";
      else if (k === "out:fee") text = `Fee ${fmtSat(plan.fee)}`;
      else if (k.startsWith("coin:")) {
        const id = k.slice(5);
        const c = coins.find((x) => coinId(x) === id);
        if (!c) continue;
        if (mode === "tumpuk") { text = `${fmtSat(c.value)}${c.confirmations === 0 ? " · mempool" : ""}`; show = few || st.focus === id; dx = 1; }
        else { text = confirmationLabel(c.confirmations).replace("belum masuk blok (mempool)", "0 konf. · mempool"); show = mode === "pisah" && (few || st.focus === id); }
      } else continue;
      const el = tag(k);
      used.add(k);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("on", k === "total" || (k.startsWith("coin:") && st.focus === k.slice(5)));
      el.classList.toggle("secret", k === "out:fee");
      items.push({ el, x: p.x + dx * 40, y: p.y + dx * 10, visible: p.visible && show });
    }
    for (const [k, el] of tags) if (!used.has(k)) el.hidden = true;
    placeLabels(items);
  });
  stage.onPick((key) => { if (key.startsWith("coin:")) pickCoin(key.slice(5)); });

  const unsub = subscribeUtxo(() => { ver++; render(); });
  modeBtns.forEach((b) => b.addEventListener("click", () => { ver++; }));
  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D: setiap UTXO digambar sebagai satu koin dengan nilainya (satoshi) di muka koin dan motif glif dari txid-nya. Susunan Koin terpisah memperlihatkan koin satu per satu; koin di mempool bergaris tepi putus-putus dan tembus pandang. Susunan Saldo menumpuk semua koin: saldo adalah jumlah koin itu. Susunan Bayar memindahkan koin terpilih utuh ke tengah sebagai input, lalu koin baru untuk penerima dan kembalian muncul di kanan, dan fee digambar sebagai serpihan menuju penambang. Nilai lengkap ada di zona Data.",
    dispose: () => unsub(),
  };
}
