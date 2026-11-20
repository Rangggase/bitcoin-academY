// Widget Modul 3 Menengah: dompet jaringan uji → pilih koin → output + fee → tandatangani → hex berwarna → konfirmasi eksplisit → siarkan.
// Kunci dan seed hanya di memori tab. Widget ini TIDAK mengimpor kode jaringan: ia hanya memakai `ports` (data publik) dari akar komposisi.
import { bytesToHex } from "@noble/hashes/utils.js";
import { p2wpkh } from "../core/address";
import { type ExtPrivKey, derivePath, masterFromSeed, pubKey } from "../core/bip32";
import { checkMnemonic, entropyToMnemonic, generateEntropy, mnemonicToSeed } from "../core/bip39";
import { broadcastGate } from "../core/broadcastgate";
import { serializeTx, txid as txidOf, wtxid as wtxidOf } from "../core/tx";
import { type BuildResult, BuildError, LEGACY_MIN_RELAY_FEE_RATE, MIN_RELAY_FEE_RATE, type SpendCoin, addressToScript, buildPayment, selectCoins, tamperSignature, verifyInputs } from "../core/txbuild";
import { fmtSat, satToBtc } from "../core/utxo";
import { behind, fill, h } from "./dom";
import { type PortConfig, type PortCoin, PortError, type WalletPorts } from "./ports";
import { annotatedView } from "./txview";

const EXAMPLE_MN_NOTE = "Mnemonic uji 12 kata";
const hex = (s: string) => h("code", { class: "hex" }, s);
const short = (s: string) => (s.length > 22 ? `${s.slice(0, 10)}…${s.slice(-8)}` : s);

interface Wallet {
  mnemonic: string;
  keys: Uint8Array[]; // [penerimaan m/84'/1'/0'/0/0, kembalian m/84'/1'/0'/1/0]
  addrs: string[];
  selfAlt: string; // alamat penerimaan lain milik sendiri (m/84'/1'/0'/0/1), tujuan latihan yang aman
}
interface Coin extends SpendCoin {
  confirmed: boolean;
  confirmations: number;
  address: string;
}

function walletFrom(mnemonic: string): Wallet {
  const master = masterFromSeed(mnemonicToSeed(mnemonic).seed);
  const node = (path: string): ExtPrivKey => derivePath(master, path);
  const recv = node("m/84'/1'/0'/0/0");
  const chg = node("m/84'/1'/0'/1/0");
  const alt = node("m/84'/1'/0'/0/1");
  const a = (k: ExtPrivKey) => p2wpkh(pubKey(k.key), "tb").address;
  return { mnemonic, keys: [recv.key, chg.key], addrs: [a(recv), a(chg)], selfAlt: a(alt) };
}

export function txBuilderWidget(ports: WalletPorts): HTMLElement {
  let cfg: PortConfig | null = null;
  let netId = "signet";
  let wallet: Wallet | null = null;
  let coins: Coin[] | null = null;
  let simulated = false;
  const selected = new Set<string>();
  let outputs: { address: string; value: string }[] = [{ address: "", value: "10000" }];
  let result: { build: BuildResult; tx: BuildResult["tx"]; hex: string; txid: string; wtxid: string; tampered: boolean } | null = null;
  let buildError: string | null = null;
  let published: { txid: string; url: string | null } | null = null;
  let publishError: HTMLElement | null = null;
  let sending = false;

  const cfgBanner = h("p", { class: "banner-inline" }, "Memuat konfigurasi jaringan…");
  const netSel = h("select", { id: "tb-net", "aria-label": "Jaringan" }) as HTMLSelectElement;
  const walletBox = h("div", { "aria-live": "polite" });
  const coinsBox = h("div", { "aria-live": "polite" });
  const composeBox = h("div");
  const resultBox = h("div", { "aria-live": "polite" });
  const sendBox = h("div", { "aria-live": "polite" });
  const feeInput = h("input", { type: "number", id: "tb-fee", value: "2", min: "0", step: "0.1", inputmode: "decimal" }) as HTMLInputElement;
  const checkBox = h("input", { type: "checkbox", id: "tb-check" }) as HTMLInputElement;
  const typedInput = h("input", { type: "text", id: "tb-typed", autocomplete: "off", spellcheck: false, placeholder: "ketik kata konfirmasi" }) as HTMLInputElement;

  const hrp = () => cfg?.networks[netId]?.address_hrp ?? "tb";
  const netLabel = () => cfg?.networks[netId]?.label ?? netId;
  const key = (c: { txid: string; vout: number }) => `${c.txid}:${c.vout}`;

  // ---------- Dompet ----------
  const drawWallet = () => {
    if (!wallet) {
      const gen = h("button", { type: "button" }, "Buat dompet uji baru");
      gen.addEventListener("click", () => start(entropyToMnemonic(generateEntropy(16)).mnemonic));
      const ta = h("textarea", { id: "tb-mn", rows: "2", autocomplete: "off", spellcheck: false, placeholder: "12 kata uji Anda (jaringan uji)" }) as HTMLTextAreaElement;
      const msg = h("p", { class: "result bad", role: "alert" });
      const rec = h("button", { type: "button", class: "ghost" }, "Pulihkan dari 12 kata uji");
      rec.addEventListener("click", () => {
        const r = checkMnemonic(ta.value);
        if (!r.ok) { msg.textContent = r.message; return; }
        start(r.trace.mnemonic);
      });
      fill(walletBox,
        h("p", { class: "note" }, "Dompet latihan memakai jalur BIP84 jaringan uji: alamat penerimaan m/84'/1'/0'/0/0 dan alamat kembalian m/84'/1'/0'/1/0. Kunci hanya di memori tab ini."),
        h("div", { class: "row" }, gen),
        h("label", { for: "tb-mn" }, "…atau pulihkan (hanya mnemonic UJI; jangan pernah memasukkan seed dompet sungguhan)", ta), msg, h("div", { class: "row" }, rec));
      return;
    }
    const clear = h("button", { type: "button", class: "ghost" }, "Hapus dari layar");
    clear.addEventListener("click", () => { wallet = null; coins = null; simulated = false; selected.clear(); result = null; buildError = null; published = null; publishError = null; drawAll(); });
    fill(walletBox,
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Alamat penerimaan (isi faucet ke sini)"), h("td", {}, h("b", {}, wallet.addrs[0]))),
        h("tr", {}, h("th", {}, "Alamat kembalian"), h("td", {}, wallet.addrs[1])),
        h("tr", {}, h("th", {}, "Alamat latihan (milik Anda)"), h("td", {}, wallet.selfAlt)))),
      h("p", { class: "warn" }, `⚠️ Jaringan terpilih: ${netLabel()}. Faucet dan explorer harus memakai jaringan yang sama. Kunci hanya untuk jaringan uji.`),
      behind(EXAMPLE_MN_NOTE + " (catat di kertas, jangan di aplikasi lain)", h("p", { class: "mnemonic" }, wallet.mnemonic)),
      h("div", { class: "row" }, clear));
  };

  const start = (mn: string) => { wallet = walletFrom(mn); coins = null; simulated = false; selected.clear(); result = null; buildError = null; published = null; publishError = null; drawAll(); };

  // ---------- Koin ----------
  const loadCoins = async () => {
    if (!wallet) return;
    fill(coinsBox, h("p", { class: "note" }, "Mengambil koin dari explorer…"));
    try {
      const all: Coin[] = [];
      for (let i = 0; i < wallet.addrs.length; i++) {
        const r = await ports.loadCoins(wallet.addrs[i], netId);
        all.push(...r.coins.map((c: PortCoin) => ({ txid: c.txid, vout: c.vout, value: c.value, key: i, confirmed: c.confirmed, confirmations: c.confirmations, address: wallet!.addrs[i] })));
      }
      coins = all.sort((a, b) => b.value - a.value);
      simulated = false;
      selected.clear();
    } catch (e) {
      coins = null;
      fill(coinsBox, h("p", { class: "result bad" }, (e as Error).message));
      return;
    }
    drawCoins();
  };

  const useSimulated = () => {
    if (!wallet) return;
    coins = [
      { txid: "5e".repeat(32), vout: 0, value: 100_000, key: 0, confirmed: true, confirmations: 6, address: wallet.addrs[0] },
      { txid: "7c".repeat(32), vout: 1, value: 25_000, key: 0, confirmed: true, confirmations: 3, address: wallet.addrs[0] },
    ];
    simulated = true;
    selected.clear();
    drawCoins();
  };

  const drawCoins = () => {
    if (!wallet) { fill(coinsBox); return; }
    const loadBtn = h("button", { type: "button" }, "Muat koin dari explorer");
    loadBtn.addEventListener("click", () => void loadCoins());
    const simBtn = h("button", { type: "button", class: "ghost" }, "Pakai koin SIMULASI (untuk latihan)");
    simBtn.addEventListener("click", useSimulated);
    const rows = (coins ?? []).map((c) => {
      const usable = c.confirmed && c.confirmations >= 1;
      const cb = h("input", { type: "checkbox", id: `tb-c-${key(c)}`, ...(selected.has(key(c)) ? { checked: true } : {}), ...(usable ? {} : { disabled: true }) }) as HTMLInputElement;
      cb.addEventListener("change", () => { if (cb.checked) selected.add(key(c)); else selected.delete(key(c)); drawCoins(); });
      return h("label", { class: `coinpick ${selected.has(key(c)) ? "on" : ""}` }, cb, h("b", {}, `${fmtSat(c.value)} sat`), h("span", {}, usable ? `${c.confirmations} konf.` : "belum terkonfirmasi (tunggu)"), h("code", {}, `${short(c.txid)}:${c.vout}`));
    });
    const total = (coins ?? []).filter((c) => selected.has(key(c))).reduce((a, c) => a + c.value, 0);
    fill(coinsBox,
      h("div", { class: "row" }, loadBtn, simBtn),
      simulated ? h("p", { class: "banner-inline" }, "SIMULASI: koin ini hanya ada di layar Anda, bukan di jaringan. Transaksinya valid secara bentuk tetapi node akan menolaknya (input tidak ditemukan), dan penyiaran dikunci.") : null,
      coins && coins.length === 0 ? h("p", { class: "note" }, "Dompet ini belum punya koin di jaringan terpilih. Minta koin uji lewat faucet ke alamat penerimaan (isi hanya alamat), tunggu 1 konfirmasi, lalu muat lagi. Atau coba koin simulasi.") : null,
      h("div", { class: "coinrow" }, ...rows),
      coins && coins.length ? h("p", { class: "result" }, `Koin terpilih: ${selected.size} (total ${fmtSat(total)} sat)`) : null);
  };

  // ---------- Output & fee ----------
  const drawCompose = () => {
    const rows = outputs.map((o, i) => {
      const a = h("input", { type: "text", id: `tb-a${i}`, value: o.address, placeholder: "alamat tujuan (jaringan uji)", autocomplete: "off", spellcheck: false, "aria-label": `Alamat tujuan ${i + 1}` }) as HTMLInputElement;
      const v = h("input", { type: "number", id: `tb-v${i}`, value: o.value, min: "1", step: "1", inputmode: "numeric", "aria-label": `Jumlah ${i + 1} (sat)` }) as HTMLInputElement;
      a.addEventListener("input", () => { o.address = a.value; });
      v.addEventListener("input", () => { o.value = v.value; });
      const del = h("button", { type: "button", class: "ghost", ...(outputs.length <= 1 ? { disabled: true } : {}) }, "Hapus");
      del.addEventListener("click", () => { outputs.splice(i, 1); drawCompose(); });
      return h("div", { class: "outrow" }, a, v, del);
    });
    const add = h("button", { type: "button", class: "ghost", ...(outputs.length >= 4 ? { disabled: true } : {}) }, "+ Tambah penerima");
    add.addEventListener("click", () => { outputs.push({ address: "", value: "1000" }); drawCompose(); });
    const self = h("button", { type: "button", class: "ghost", ...(wallet ? {} : { disabled: true }) }, "Isi tujuan: alamat latihan milik saya");
    self.addEventListener("click", () => { if (wallet) { outputs[0].address = wallet.selfAlt; drawCompose(); } });
    const auto = h("button", { type: "button", class: "ghost", ...(coins && coins.length ? {} : { disabled: true }) }, "Pilih koin otomatis");
    auto.addEventListener("click", () => autoSelect());
    const go = h("button", { type: "button", ...(wallet && coins && coins.length ? {} : { disabled: true }) }, "Susun dan tandatangani");
    go.addEventListener("click", () => buildNow());
    const exp = (label: string, fn: () => void) => { const b = h("button", { type: "button", class: "ghost", ...(wallet && coins && coins.length ? {} : { disabled: true }) }, label); b.addEventListener("click", () => { fn(); drawCompose(); buildNow(); }); return b; };
    fill(composeBox,
      h("div", { class: "outhead" }, h("span", {}, "Alamat tujuan"), h("span", {}, "Jumlah (sat)"), h("span", {})),
      ...rows,
      h("div", { class: "row" }, add, self),
      h("label", { for: "tb-fee" }, "Fee rate (sat/vbyte). Minimum relay: 0,1 (Core 30+) atau 1 (versi lama)", feeInput),
      h("div", { class: "row" }, auto, go),
      behind("mode eksperimen: sengaja salah, lihat errornya",
        h("p", { class: "note" }, "Tombol ini mengubah isian lalu langsung mencoba menyusun transaksi. Jangan dikhawatirkan: tidak ada yang disiarkan."),
        h("div", { class: "row" },
          exp("Fee 0 (terlalu kecil)", () => { feeInput.value = "0"; }),
          exp("Fee 0,5 sat/vB (ditolak node lama)", () => { feeInput.value = "0.5"; }),
          exp("Output debu 100 sat", () => { outputs[0].value = "100"; }),
          exp("Jumlah melebihi saldo", () => { outputs[0].value = "999999999"; }),
          exp("Alamat mainnet", () => { outputs[0].address = "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"; }))));
  };

  const autoSelect = () => {
    if (!coins) return;
    try {
      const outs = outputs.map((o) => addressToScript(o.address || wallet!.selfAlt, hrp()).script);
      const total = outputs.reduce((a, o) => a + (Number(o.value) || 0), 0);
      selected.clear();
      selectCoins(coins.filter((c) => c.confirmed && c.confirmations >= 1), outs, total, Number(feeInput.value) || 1).forEach((c) => selected.add(key(c)));
      drawCoins();
    } catch (e) {
      buildError = (e as Error).message;
      drawResult();
    }
  };

  // ---------- Susun & tandatangani ----------
  const buildNow = () => {
    result = null; buildError = null; published = null; publishError = null; checkBox.checked = false; typedInput.value = "";
    try {
      if (!wallet || !coins) throw new BuildError("dompet", "Buat dompet dan muat koin dulu.");
      const chosen = coins.filter((c) => selected.has(key(c)));
      const outs = outputs.map((o) => {
        const n = Number(o.value);
        if (!o.address.trim()) throw new BuildError("alamat", "Isi alamat tujuan.");
        return { address: o.address.trim(), value: n };
      });
      const b = buildPayment({ priv: wallet.keys[0], keys: wallet.keys, coins: chosen, outputs: outs, changeAddress: wallet.addrs[1], feeRate: Number(feeInput.value), hrp: hrp() });
      result = { build: b, tx: b.tx, hex: b.hex, txid: b.txid, wtxid: b.wtxid, tampered: false };
    } catch (e) {
      buildError = e instanceof BuildError ? `${e.message}` : (e as Error).message;
    }
    drawResult();
  };

  const pubs = () => wallet!.keys.map((k) => pubKey(k));
  const chosenCoins = (): Coin[] => (coins ?? []).filter((c) => selected.has(key(c)));

  const drawResult = () => {
    if (buildError) {
      fill(resultBox, h("p", { class: "result bad", role: "alert" }, `Tidak bisa menyusun transaksi: ${buildError}`), h("p", { class: "note" }, "Salah itu boleh: baca pesannya, perbaiki isian, lalu coba lagi. Node sungguhan akan menolak transaksi serupa dengan alasan yang sama."));
      drawSend();
      return;
    }
    if (!result) { fill(resultBox); drawSend(); return; }
    const r = result;
    const b = r.build;
    const ver = verifyInputs(r.tx, chosenCoins(), pubs());
    const all = ver.every(Boolean);
    const outRows = r.tx.outputs.map((o, i) => {
      const own = wallet && (bytesToHex(o.script) === bytesToHex(addressToScript(wallet.addrs[1], hrp()).script));
      return h("tr", {}, h("td", {}, `Output ${i}`), h("td", {}, own ? `${wallet!.addrs[1]} (kembalian)` : (outputs[i]?.address ?? "?")), h("td", {}, `${fmtSat(Number(o.value))} sat`));
    });
    const tamper = h("button", { type: "button", class: "ghost", ...(r.tampered ? { disabled: true } : {}) }, "Eksperimen: rusak 1 byte tanda tangan");
    tamper.addEventListener("click", () => {
      const t = tamperSignature(r.tx, 0);
      result = { ...r, tx: t, hex: bytesToHex(serializeTx(t, true)), txid: txidOf(t), wtxid: wtxidOf(t), tampered: true };
      drawResult();
    });
    const copy = h("button", { type: "button", class: "ghost" }, "Salin hex");
    copy.addEventListener("click", () => { try { void navigator.clipboard.writeText(r.hex); copy.textContent = "Tersalin"; } catch { copy.textContent = "Tidak bisa menyalin"; } });
    fill(resultBox,
      r.tampered ? h("p", { class: "banner-inline" }, "EKSPERIMEN: tanda tangan sengaja dirusak. Perhatikan txid tidak berubah (witness tidak masuk txid), tetapi wtxid berubah dan verifikasi gagal.") : null,
      h("p", { class: all ? "result ok" : "result bad" }, all ? "✔ Semua tanda tangan lolos verifikasi lokal (dihitung ulang dari sighash BIP143)." : "✘ Verifikasi tanda tangan GAGAL. Node akan menolak dengan: mandatory-script-verify-flag-failed (skrip/tanda tangan tidak valid)."),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Jaringan"), h("td", {}, netLabel())),
        h("tr", {}, h("th", {}, "Input"), h("td", {}, `${r.tx.inputs.length} koin, total ${fmtSat(b.inputTotal)} sat`)),
        h("tr", {}, h("th", {}, "Output"), h("td", {}, `${fmtSat(b.outputTotal)} sat ke penerima + ${fmtSat(b.change)} sat kembalian${b.changeAbsorbed ? ` (kembalian debu ${b.changeAbsorbed} sat dibuang ke fee)` : ""}`)),
        h("tr", {}, h("th", {}, "Fee"), h("td", {}, `${fmtSat(b.fee)} sat = ${b.feeRate.toFixed(2)} sat/vB × ${b.vsize} vbyte (bobot ${b.weight} WU, ${b.size} byte)`)),
        h("tr", {}, h("th", {}, "Pemeriksaan"), h("td", {}, `input ${fmtSat(b.inputTotal)} − output ${fmtSat(b.outputTotal + b.change)} = fee ${fmtSat(b.fee)} sat ${b.inputTotal - b.outputTotal - b.change === b.fee ? "✔" : "✘"}`)),
        h("tr", {}, h("th", {}, "txid"), h("td", {}, hex(r.txid))),
        h("tr", {}, h("th", {}, "wtxid"), h("td", {}, hex(r.wtxid))))),
      b.belowMinRelay ? h("p", { class: "result bad" }, `Fee rate efektif ${b.feeRate.toFixed(2)} sat/vB di bawah minimum relay (${MIN_RELAY_FEE_RATE} sat/vB). Node akan menolak: “min relay fee not met”.`) : b.belowLegacyMinRelay ? h("p", { class: "result bad" }, `Fee rate ${b.feeRate.toFixed(2)} sat/vB lolos batas Bitcoin Core 30+ (${MIN_RELAY_FEE_RATE}) tetapi di bawah batas lama (${LEGACY_MIN_RELAY_FEE_RATE}): node berversi lama akan menolaknya dan transaksi sulit menyebar. Disarankan ≥ 1 sat/vB.`) : null,
      b.fee > Math.max(5000, b.outputTotal / 2) ? h("p", { class: "result bad" }, "Fee sangat besar dibanding jumlah yang dikirim. Periksa kembali fee rate.") : null,
      h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Peran", "Tujuan", "Nilai"].map((x) => h("th", {}, x)))), h("tbody", {}, ...outRows)),
      h("h3", {}, "Raw transaction (hex) dan artinya"),
      annotatedView(r.hex),
      h("div", { class: "row" }, copy, tamper),
      behind("sighash BIP143 yang ditandatangani tiap input", ...b.sighashes.flatMap((s, i) => [h("p", { class: "note" }, `Input ${i} (${ver[i] ? "✔ valid" : "✘ tidak valid"}):`), hex(s)]),
        h("p", { class: "note" }, "Sighash mengikat versi, semua input (outpoint dan sequence), semua output, nilai koin yang dibelanjakan, dan locktime. Mengubah satu byte output atau jumlah membuat tanda tangan tidak valid.")));
    drawSend();
  };

  // ---------- Konfirmasi dan siar ----------
  const currentGate = () => {
    const r = result;
    return broadcastGate({
      hasResult: !!r, simulatedCoins: simulated, backendEnabled: !!cfg?.broadcast_enabled, networkHasExplorer: !!cfg?.networks[netId]?.has_explorer,
      belowMinRelay: !!r?.build.belowMinRelay, experimentalTamper: !!r?.tampered,
      localSignaturesValid: r ? verifyInputs(r.tx, chosenCoins(), pubs()).every(Boolean) : false,
      checked: checkBox.checked, typed: typedInput.value, word: cfg?.broadcast_confirm_word ?? "SIARKAN",
    });
  };
  const drawSend = () => {
    const word = cfg?.broadcast_confirm_word ?? "SIARKAN";
    const r = result;
    const gate = currentGate();
    if (!r) { fill(sendBox, h("p", { class: "note" }, "Penyiaran tersedia setelah transaksi tersusun.")); return; }
    const b = r.build;
    const send = h("button", { type: "button", ...(gate.allowed && !sending ? {} : { disabled: true }) }, `Siarkan ke ${netLabel()}`);
    send.addEventListener("click", async () => {
      if (!currentGate().allowed) return; // pemeriksaan ulang saat klik: gerbang harus tetap terbuka
      sending = true; publishError = null; drawSend();
      try {
        const res = await ports.broadcast({ network: netId, hex: r.hex, txid: r.txid, confirm: typedInput.value });
        published = { txid: res.txid, url: res.explorerUrl };
      } catch (e) {
        const d = e instanceof PortError ? e.detail : undefined;
        publishError = d
          ? h("div", {}, h("p", { class: "result bad" }, `Ditolak node: ${d.explanation}`), h("p", { class: "note" }, `Pesan asli node: ${d.node_message}`))
          : h("p", { class: "result bad" }, (e as Error).message);
      } finally { sending = false; }
      drawSend();
    });
    const recipients = outputs.map((o) => `${o.address} ← ${fmtSat(Number(o.value))} sat`);
    fill(sendBox,
      h("h3", {}, "Ringkasan konfirmasi sebelum menyiarkan"),
      h("table", { class: "kv confirm" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Jaringan"), h("td", {}, h("b", {}, netLabel()))),
        h("tr", {}, h("th", {}, "Penerima"), h("td", {}, ...recipients.flatMap((t) => [h("div", {}, t)]))),
        h("tr", {}, h("th", {}, "Total ke penerima"), h("td", {}, `${fmtSat(b.outputTotal)} sat (${satToBtc(b.outputTotal)} tBTC)`)),
        h("tr", {}, h("th", {}, "Fee"), h("td", {}, `${fmtSat(b.fee)} sat (${b.feeRate.toFixed(2)} sat/vB)`)),
        h("tr", {}, h("th", {}, "Kembalian ke Anda"), h("td", {}, b.change ? `${fmtSat(b.change)} sat → ${wallet?.addrs[1]}` : "tidak ada")),
        h("tr", {}, h("th", {}, "txid"), h("td", {}, hex(r.txid))))),
      h("p", { class: "note" }, "Menyiarkan tidak bisa dibatalkan. Koin uji tidak bernilai, tetapi kebiasaan memeriksa sebelum menyiarkan adalah inti latihan ini."),
      h("label", { class: "check" }, checkBox, h("span", {}, "Saya sudah memeriksa jaringan, penerima, jumlah, dan fee di atas.")),
      h("label", { for: "tb-typed" }, `Ketik ${word} untuk mengonfirmasi`, typedInput),
      gate.allowed ? h("p", { class: "result ok" }, "Semua syarat terpenuhi.") : h("ul", { class: "reasons" }, ...gate.reasons.map((x) => h("li", {}, x))),
      h("div", { class: "row" }, send),
      sending ? h("p", { class: "note" }, "Menyiarkan…") : null,
      publishError,
      published ? h("div", {}, h("p", { class: "result ok" }, `Tersiar. txid ${published.txid}`), published.url ? h("p", {}, h("a", { href: published.url, target: "_blank", rel: "noopener noreferrer" }, "Lihat di explorer ↗")) : null, h("p", { class: "note" }, "Transaksi akan tampak sebagai 0 konfirmasi (mempool) sampai masuk blok. Periksa alamat penerima di pemeriksa Modul 3 Pemula.")) : null);
  };
  checkBox.addEventListener("change", drawSend);
  typedInput.addEventListener("input", drawSend);

  const drawAll = () => { drawWallet(); drawCoins(); drawCompose(); drawResult(); };

  // ---------- Awal ----------
  void (async () => {
    try {
      cfg = await ports.loadConfig();
      netId = cfg.network;
      const usable = Object.entries(cfg.networks).filter(([, n]) => n.has_explorer);
      netSel.replaceChildren(...usable.map(([id, n]) => h("option", { value: id, ...(id === netId ? { selected: true } : {}) }, n.label)));
      cfgBanner.textContent = `Jaringan: ${netLabel()}. Penyiaran di backend: ${cfg.broadcast_enabled ? "AKTIF (Anda mengaktifkannya)" : "MATI (bawaan)"}. Hanya jaringan uji; mainnet ditolak.`;
    } catch (e) {
      cfgBanner.textContent = `${(e as Error).message} Anda tetap bisa berlatih dengan koin simulasi.`;
      cfgBanner.className = "result bad";
    }
    drawAll();
  })();
  netSel.addEventListener("change", () => { netId = netSel.value; coins = null; selected.clear(); result = null; buildError = null; drawAll(); });
  drawAll();

  return h("div", { class: "widget", role: "group", "aria-label": "Pembuat transaksi jaringan uji" },
    h("p", { class: "banner-inline" }, "⚠️ HANYA JARINGAN UJI. Kunci dan seed hanya ada di memori tab ini. Tidak ada yang disiarkan tanpa konfirmasi eksplisit Anda, dan penyiaran dimatikan secara bawaan di backend."),
    cfgBanner,
    h("label", { for: "tb-net" }, "Jaringan", netSel),
    h("h3", {}, "1. Dompet"), walletBox,
    h("h3", {}, "2. Koin (UTXO) yang akan dibelanjakan"), coinsBox,
    h("h3", {}, "3. Output dan fee"), composeBox,
    h("h3", {}, "4. Hasil"), resultBox,
    h("h3", {}, "5. Konfirmasi dan siarkan"), sendBox);
}
