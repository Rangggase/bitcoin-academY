// Widget Modul 3 Pemula: memeriksa alamat jaringan uji dan memahami UTXO sebagai koin terpisah.
// Hanya data publik (alamat). Modul ini TIDAK mengimpor kode kunci (dijaga tes).
import { type AppConfig, type NetworkInfo, ApiError, fetchAddress, fetchConfig } from "../net/api";
import { sampleAddressData } from "../core/sample";
import {
  type AddressData, coinScale, confirmationLabel, fmtSat, satToBtc, sumCoins, validateTestAddress,
} from "../core/utxo";
import samples from "../core/fixtures/tx-samples.json";
import { behind, fill, h } from "./dom";
import { annotatedView, txSummary } from "./txview";
import { autoPick, coinId, currentPlan, resetToSample, setAddressData, setPayment, shownCoins, subscribeUtxo, togglePicked, utxoState } from "./utxoSession";

const hex = (s: string) => h("code", { class: "hex" }, s);
const shortId = (t: string) => `${t.slice(0, 8)}…${t.slice(-6)}`;

// Alamat publik yang dipakai luas sebagai contoh di dokumen BIP173; ada datanya di signet dan testnet4 (isi berbeda di tiap jaringan).
const EXAMPLE_ADDR = "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx";

function summaryCards(d: AddressData): HTMLElement {
  const card = (label: string, val: string, sub: string) => h("div", { class: "card stat" }, h("div", { class: "note" }, label), h("div", { class: "statval" }, val), h("div", { class: "note" }, sub));
  const total = d.balance.confirmed + d.balance.unconfirmed;
  return h("div", { class: "statgrid" },
    card("Saldo terkonfirmasi", `${satToBtc(d.balance.confirmed)} tBTC`, `${fmtSat(d.balance.confirmed)} sat`),
    card("Belum terkonfirmasi", `${satToBtc(d.balance.unconfirmed)} tBTC`, `${fmtSat(d.balance.unconfirmed)} sat (masih di mempool)`),
    card("Jumlah koin (UTXO)", String(d.utxos.length), total ? `total ${fmtSat(total)} sat` : "belum ada saldo"),
    card("Tinggi blok saat ini", fmtSat(d.tip_height), d.network_label));
}

function coinsView(d: AddressData): HTMLElement {
  if (d.utxos.length === 0) return h("p", { class: "note" }, "Tidak ada koin (UTXO) di alamat ini: saldo 0. Alamat yang sudah pernah dipakai dan dibelanjakan semuanya juga tampak seperti ini.");
  const max = Math.max(...d.utxos.map((c) => c.value));
  return h("div", {},
    h("div", { class: "coins" }, ...d.utxos.map((c) => h("div", { class: `coin ${c.confirmed ? "conf" : "unconf"}`, style: `--s:${coinScale(c.value, max)}`, title: `${c.txid}:${c.vout}` },
      h("b", {}, `${fmtSat(c.value)} sat`), h("span", {}, confirmationLabel(c.confirmations)), h("code", {}, `${shortId(c.txid)}:${c.vout}`)))),
    h("p", { class: "result" }, `Saldo = ${d.utxos.map((c) => fmtSat(c.value)).join(" + ")} = ${fmtSat(sumCoins(d.utxos))} sat`));
}

function historyView(d: AddressData): HTMLElement {
  if (d.history.length === 0) return h("p", { class: "note" }, "Belum ada riwayat transaksi untuk alamat ini.");
  return h("div", {},
    h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Transaksi", "Perubahan (sat)", "Fee (sat)", "Status"].map((x) => h("th", {}, x)))),
      h("tbody", {}, ...d.history.map((t) => h("tr", {}, h("td", {}, h("code", { title: t.txid }, shortId(t.txid))), h("td", { class: t.net >= 0 ? "plus" : "minus" }, `${t.net >= 0 ? "+" : "−"}${fmtSat(Math.abs(t.net))}`), h("td", {}, t.fee == null ? "-" : fmtSat(t.fee)), h("td", {}, confirmationLabel(t.confirmations))))))),
    d.history_truncated ? h("p", { class: "note" }, "Menampilkan halaman pertama dari explorer; riwayat lengkap bisa lebih panjang.") : null);
}

function render(d: AddressData, cfg: AppConfig | null, net: NetworkInfo | undefined): HTMLElement {
  return h("div", {},
    d.simulated ? h("p", { class: "banner-inline" }, "SIMULASI: data contoh yang dibuat-buat untuk belajar, bukan data dari jaringan.") : h("p", { class: "note" }, `Dibaca dari explorer pada ${d.fetched_at}. Jaringan: ${d.network_label}; jenis alamat: ${d.kind}.`),
    summaryCards(d),
    h("h3", {}, "Koin (UTXO) yang bisa dibelanjakan"),
    h("p", { class: "note" }, "Setiap kotak adalah satu “koin” terpisah. Saldo bukan satu angka tersimpan, melainkan jumlah koin-koin ini. Ukuran kotak mengikuti nilai (skala logaritmik); kotak putus-putus belum masuk blok."),
    coinsView(d),
    h("h3", {}, "Riwayat transaksi"),
    historyView(d),
    d.explorer_url ? h("p", {}, h("a", { href: d.explorer_url, target: "_blank", rel: "noopener noreferrer" }, "Buka alamat ini di explorer ↗")) : null,
    behind("dari mana angka ini berasal",
      h("p", { class: "note" }, "Backend memanggil API Esplora milik explorer (hanya baca) dan menggabungkannya:"),
      h("ol", {}, h("li", {}, hex("GET /blocks/tip/height")), h("li", {}, hex("GET /address/{alamat}")), h("li", {}, hex("GET /address/{alamat}/utxo")), h("li", {}, hex("GET /address/{alamat}/txs"))),
      h("p", { class: "note" }, "Saldo = Σ nilai UTXO. Konfirmasi = tinggi blok saat ini − tinggi blok transaksi + 1. Perubahan per transaksi = output ke alamat − input dari alamat."),
      h("p", { class: "note" }, `Total transaksi yang tercatat: ${d.stats.tx_count}; total pernah diterima ${fmtSat(d.stats.received_total)} sat, total keluar ${fmtSat(d.stats.spent_total)} sat.`)),
    net && cfg && net.faucets.length ? behind("mendapatkan koin uji (faucet)", h("p", { class: "note" }, "Faucet mengirim sedikit koin uji ke alamat Anda. Isi hanya ALAMAT; jangan pernah memberikan kunci privat atau seed ke situs mana pun."), h("ul", {}, ...net.faucets.map((f) => h("li", {}, h("a", { href: f.url, target: "_blank", rel: "noopener noreferrer" }, f.name), ` — ${f.note}`)))) : null);
}

export function addressWatchWidget(): HTMLElement {
  let cfg: AppConfig | null = null;
  let netId = "signet";
  const input = h("input", { type: "text", id: "aw-addr", value: EXAMPLE_ADDR, autocomplete: "off", spellcheck: false, "aria-describedby": "aw-hint" }) as HTMLInputElement;
  const sel = h("select", { id: "aw-net" }, h("option", { value: "signet" }, "signet")) as HTMLSelectElement;
  const hint = h("p", { id: "aw-hint", class: "note", "aria-live": "polite" });
  const out = h("div", { "aria-live": "polite" });
  const banner = h("p", { class: "banner-inline" }, "Memuat konfigurasi jaringan…");
  const go = h("button", { type: "button" }, "Cek alamat") as HTMLButtonElement;

  const hrp = () => cfg?.networks[netId]?.address_hrp ?? "tb";
  const validate = () => {
    const v = validateTestAddress(input.value, hrp());
    hint.className = v.ok ? "note" : "result bad";
    hint.textContent = v.ok ? `Alamat valid: ${v.kind}. (Checksum benar. Ini belum menjamin alamat itu ada di jaringan.)` : v.message;
    return v;
  };
  input.addEventListener("input", validate);

  const loadConfig = async () => {
    try {
      cfg = await fetchConfig();
      netId = cfg.network;
      const usable = Object.entries(cfg.networks).filter(([, n]) => n.has_explorer);
      sel.replaceChildren(...usable.map(([id, n]) => h("option", { value: id, ...(id === netId ? { selected: true } : {}) }, n.label)));
      banner.textContent = `Jaringan: ${cfg.networks[netId].label}. Hanya jaringan uji; mainnet ditolak. Alamat yang Anda periksa dikirim ke backend lokal Anda, lalu ke explorer publik (mempool.space) sehingga explorer dapat melihat alamat itu dan alamat IP backend.`;
      validate();
    } catch (e) {
      banner.textContent = `${(e as Error).message} Anda tetap bisa memakai “Data contoh (simulasi)”.`;
      banner.className = "result bad";
    }
  };
  sel.addEventListener("change", () => { netId = sel.value; validate(); });

  go.addEventListener("click", async () => {
    const v = validate();
    if (!v.ok) { fill(out, h("p", { class: "result bad" }, v.message)); return; }
    if (!cfg) { fill(out, h("p", { class: "result bad" }, "Konfigurasi belum termuat. Pastikan backend berjalan.")); return; }
    go.disabled = true;
    fill(out, h("p", { class: "note" }, "Mengambil data dari explorer… (bisa beberapa detik)"));
    try {
      const d = await fetchAddress(v.normalized, netId);
      if (out.isConnected) setAddressData(d, "alamat"); // visual 3D dan simulasi UTXO ikut memakai koin alamat ini
      fill(out, h("p", { class: "banner-inline" }, `Perhatian: alamat yang sama (${v.normalized.slice(0, 8)}…) bisa punya isi berbeda di signet dan testnet4, karena keduanya jaringan terpisah dengan awalan alamat yang sama (tb1…). Selalu periksa jaringan yang terpilih: ${d.network_label}.`), render(d, cfg, cfg.networks[netId]));
    } catch (e) {
      fill(out, h("p", { class: "result bad" }, e instanceof ApiError ? e.message : (e as Error).message));
    } finally {
      go.disabled = false;
    }
  });

  const sample = h("button", { type: "button", class: "ghost" }, "Data contoh (simulasi, tanpa internet)");
  sample.addEventListener("click", () => {
    const d = sampleAddressData(netId, cfg?.networks[netId]?.label ?? "Signet (BIP325)");
    setAddressData(d, "contoh");
    fill(out, render(d, cfg, undefined));
  });

  const bad: [string, string][] = [
    ["Alamat contoh (BIP173)", EXAMPLE_ADDR],
    ["Salah ketik 1 huruf", EXAMPLE_ADDR.slice(0, -1) + "y"],
    ["Mainnet (ditolak)", "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"],
    ["Legacy mainnet (ditolak)", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2"],
    ["Alamat legacy testnet", "mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r"],
    ["Alamat baru tanpa riwayat", "tb1qqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesrxh6hy"],
  ];
  const chips = bad.map(([n, v]) => { const b = h("button", { type: "button", class: "ghost" }, n); b.addEventListener("click", () => { input.value = v; validate(); }); return b; });

  void loadConfig();
  validate();
  return h("div", { class: "widget", role: "group", "aria-label": "Pemeriksa alamat jaringan uji" },
    banner,
    h("div", { class: "grid2" }, h("label", { for: "aw-addr" }, "Alamat jaringan uji", input), h("label", { for: "aw-net" }, "Jaringan", sel)),
    hint,
    h("div", { class: "row" }, go, sample),
    h("p", { class: "note" }, "Coba juga contoh di bawah, termasuk yang salah (salah ketik, mainnet). Salah itu boleh: lihat pesan errornya."),
    h("div", { class: "row" }, ...chips),
    out);
}

// ---------- Simulasi konsep UTXO ----------
/** Simulasi di Materi; koin, pilihan, jumlah, dan fee dibagi dengan visual 3D dan zona Data (utxoSession). */
export function utxoPlayWidget(): HTMLElement {
  const ME = "materi";
  const pay = h("input", { type: "number", id: "up-pay", value: String(utxoState().pay), min: "1", step: "1", inputmode: "numeric" }) as HTMLInputElement;
  const fee = h("input", { type: "number", id: "up-fee", value: String(utxoState().fee), min: "0", step: "1", inputmode: "numeric" }) as HTMLInputElement;
  const intro = h("p", { class: "note" });
  const boxes = h("div", { class: "coinrow" });
  const out = h("div", { "aria-live": "polite" });
  const auto = h("button", { type: "button", class: "ghost" }, "Pilih otomatis (terbesar dulu)");
  auto.addEventListener("click", () => autoPick(ME));
  const reset = h("button", { type: "button", class: "ghost" }, "Kembali ke koin contoh");
  reset.addEventListener("click", () => resetToSample(ME));

  let boxSig = "";
  const draw = () => {
    const st = utxoState();
    const coins = shownCoins();
    const plan = currentPlan();
    intro.textContent = `Anda punya ${coins.length} koin (${st.data.simulated ? "contoh, SIMULASI" : `dibaca dari alamat di ${st.data.network_label}`}). Koin selalu dibelanjakan UTUH, seperti membayar dengan uang kertas: sisanya kembali sebagai kembalian (koin baru).`;
    reset.hidden = !!st.data.simulated;
    // Kotak koin hanya dibangun ulang bila koinnya berganti, supaya fokus keyboard tidak hilang saat mencentang.
    const sig = coins.map(coinId).join("|");
    if (sig !== boxSig) {
      boxSig = sig;
      fill(boxes, ...coins.map((c, i) => {
        const cb = h("input", { type: "checkbox", id: `up-c${i}` }) as HTMLInputElement;
        cb.addEventListener("change", () => togglePicked(coinId(c), ME));
        return h("label", { class: "coinpick" }, cb, h("b", {}, `${fmtSat(c.value)} sat`), h("span", {}, `koin #${i + 1}${c.confirmations === 0 ? " · mempool" : ""}`));
      }));
    }
    coins.forEach((c, i) => {
      const on = st.picked.has(coinId(c));
      boxes.children[i].classList.toggle("on", on);
      (boxes.children[i].firstElementChild as HTMLInputElement).checked = on;
    });
    if (document.activeElement !== pay) pay.value = String(st.pay);
    if (document.activeElement !== fee) fee.value = String(st.fee);
    const inputs = plan.selected.map((i) => `#${i + 1} (${fmtSat(coins[i].value)})`).join(" + ");
    fill(out,
      plan.ok
        ? h("div", {},
            h("p", { class: "result ok" }, `Cukup. Input ${fmtSat(plan.inputTotal)} sat → pembayaran ${fmtSat(plan.payment)} + kembalian ${fmtSat(plan.change)} + fee ${fmtSat(plan.fee)}.`),
            plan.error ? h("p", { class: "note" }, plan.error) : null)
        : h("p", { class: "result bad" }, plan.error ?? "Tidak valid."),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Input (koin yang dihabiskan)"), h("td", {}, inputs || "-")),
        h("tr", {}, h("th", {}, "Output 1: penerima"), h("td", {}, `${fmtSat(plan.payment || 0)} sat`)),
        h("tr", {}, h("th", {}, "Output 2: kembalian ke Anda"), h("td", {}, plan.ok ? `${fmtSat(plan.change)} sat (koin BARU)` : "-")),
        h("tr", {}, h("th", {}, "Fee untuk penambang"), h("td", {}, plan.ok ? `${fmtSat(plan.fee)} sat (selisih input − output; tidak tertulis eksplisit)` : "-")))),
      h("p", { class: "note" }, "Ini hanya simulasi konsep: belum ada transaksi yang dibuat atau disiarkan. Pembuatan transaksi sungguhan ada di level Menengah."));
  };
  const onNum = () => setPayment(Number(pay.value), Number(fee.value), ME);
  pay.addEventListener("input", onNum);
  fee.addEventListener("input", onNum);
  const root = h("div", { class: "widget", role: "group", "aria-label": "Simulasi konsep UTXO" },
    intro,
    h("div", { class: "grid2" }, h("label", { for: "up-pay" }, "Bayar (sat)", pay), h("label", { for: "up-fee" }, "Fee (sat)", fee)),
    boxes, h("div", { class: "row" }, auto, reset), out);
  let seen = false;
  const unsub = subscribeUtxo(() => {
    if (root.isConnected) seen = true;
    else if (seen) { unsub(); return; } // widget lama (halaman digambar ulang): lepas langganan
    draw();
  });
  draw();
  return root;
}

// ---------- Decoder transaksi (data publik; semua lokal) ----------
export function txDecoderWidget(): HTMLElement {
  const ta = h("textarea", { id: "td-hex", rows: "4", autocomplete: "off", spellcheck: false, placeholder: "Tempel hex transaksi mentah (data publik)" }) as HTMLTextAreaElement;
  const out = h("div", { "aria-live": "polite" });
  const decode = () => {
    const t = ta.value.trim().toLowerCase();
    if (!t) { fill(out); return; }
    try {
      if (!/^[0-9a-f]+$/.test(t) || t.length % 2) throw new Error("Hex tidak valid: harus heksadesimal dan berpanjang genap.");
      const s = txSummary(t);
      fill(out,
        h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", {}, "txid"), h("td", {}, hex(s.txid))),
          h("tr", {}, h("th", {}, "wtxid"), h("td", {}, hex(s.wtxid))),
          h("tr", {}, h("th", {}, "Ukuran"), h("td", {}, `${s.size} byte · bobot ${s.weight} WU · ${s.vsize} vbyte · ${s.inputs} input, ${s.outputs} output`)))),
        annotatedView(t));
    } catch (e) {
      fill(out, h("p", { class: "result bad" }, `Gagal mengurai: ${(e as Error).message}`));
    }
  };
  ta.addEventListener("input", decode);
  const chips: [string, string][] = [
    ["SegWit P2WPKH (BIP143, bertanda tangan)", samples.bip143_p2wpkh_signed], ["SegWit P2WSH (BIP143)", samples.bip143_p2wsh_signed],
    ["Tanpa tanda tangan (BIP143)", samples.bip143_p2wpkh_unsigned], ["Rusak: terpotong", samples.bip143_p2wpkh_unsigned.slice(0, 120)],
  ];
  const btns = chips.map(([n, v]) => { const b = h("button", { type: "button", class: "ghost" }, n); b.addEventListener("click", () => { ta.value = v; decode(); }); return b; });
  return h("div", { class: "widget", role: "group", "aria-label": "Decoder transaksi mentah" },
    h("p", { class: "note" }, "Transaksi mentah adalah data publik. Tempel hex apa pun (mis. dari explorer) untuk melihat arti tiap byte. Contoh di bawah berasal dari dokumen BIP143."),
    h("label", { for: "td-hex" }, "Hex transaksi", ta), h("div", { class: "row" }, ...btns), out);
}
