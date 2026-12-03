// Capstone "Perjalanan Sebuah Koin": entropi → kata → benih → kunci → alamat → faucet (oleh Anda) → transaksi → siaran (oleh Anda)
// → konfirmasi → bukti blok → penjelasan dengan kata-kata sendiri. Setiap langkah menampilkan data mentahnya.
// Kunci dan benih HANYA di memori tab ini. Berkas ini tidak mengimpor kode jaringan: semua lalu lintas lewat `ports` (data publik),
// dan yang disimpan ke CapstoneStore hanya fakta publik yang sudah diperiksa bebas rahasia.
import { bytesToHex } from "@noble/hashes/utils.js";
import { type AddressTrace, p2wpkh } from "../core/address";
import { derivePath, masterFromSeed, pubKey } from "../core/bip32";
import { type MnemonicTrace, checkMnemonic, entropyToMnemonic, generateEntropy, mnemonicToSeed } from "../core/bip39";
import { verifyInclusion } from "../core/blockproof";
import { broadcastGate } from "../core/broadcastgate";
import { CONCEPTS, type JourneyFacts, assertPublicFacts, capstoneDone, journeySummary } from "../core/journey";
import { type BuildResult, BuildError, buildPayment, verifyInputs } from "../core/txbuild";
import { fmtSat } from "../core/utxo";
import { broadcastConfirm } from "../components/modal";
import type { CapstoneStore } from "../progress/store";
import { behind, fill, h } from "./dom";
import { onLeave } from "./lifecycle";
import { type JourneyConfig, type JourneyPorts, PortError } from "./ports";
import { annotatedView } from "./txview";

const PATH = "m/84'/1'/0'/0/0", CHANGE_PATH = "m/84'/1'/0'/1/0", ALT_PATH = "m/84'/1'/0'/0/1";
const hex = (s: string) => h("code", { class: "hex" }, s);
const row = (k: string, ...v: (Node | string)[]) => h("tr", {}, h("th", { scope: "row" }, k), h("td", {}, ...v));
const kv = (...rows: HTMLElement[]) => h("table", { class: "kv" }, h("tbody", {}, ...rows));
const mark = (ok: boolean, yes = "✔ cocok", no = "✘ TIDAK cocok") => h("b", { class: ok ? "ok-text" : "bad-text" }, ok ? yes : no);
const errText = (e: unknown) => (e instanceof PortError || e instanceof Error ? e.message : "Galat tak dikenal.");
const short = (s: string) => `${s.slice(0, 10)}…${s.slice(-8)}`;

interface Journey {
  trace: MnemonicTrace;
  seedHex: string;
  recvKey: Uint8Array;
  chgKey: Uint8Array;
  recv: AddressTrace;
  chg: string;
  alt: string;
}
interface Coin { txid: string; vout: number; value: number; confirmed: boolean; confirmations: number; key: number }

function journeyFrom(trace: MnemonicTrace, hrp: string): Journey {
  const s = mnemonicToSeed(trace.mnemonic);
  const master = masterFromSeed(s.seed);
  const recvKey = derivePath(master, PATH).key, chgKey = derivePath(master, CHANGE_PATH).key;
  return {
    trace, seedHex: s.seedHex, recvKey, chgKey,
    recv: p2wpkh(pubKey(recvKey), hrp),
    chg: p2wpkh(pubKey(chgKey), hrp).address,
    alt: p2wpkh(pubKey(derivePath(master, ALT_PATH).key), hrp).address,
  };
}

export function capstoneWidget(ports: JourneyPorts, cap: CapstoneStore): HTMLElement {
  let cfg: JourneyConfig | null = null;
  let netId = cap.get().facts.network ?? "signet";
  let j: Journey | null = null;
  let coins: Coin[] | null = null;
  let built: BuildResult | null = null;
  let buildErr: string | null = null;
  let sending = false;
  let sendErr: HTMLElement | null = null;
  let confirmation = { checked: false, typed: "" };
  let showSummary = false;
  const timers: number[] = [];
  onLeave(() => { for (const t of timers) window.clearInterval(t); });

  const hrp = () => cfg?.networks[netId]?.address_hrp ?? "tb";
  const netLabel = () => cfg?.networks[netId]?.label ?? netId;
  const facts = (): JourneyFacts => cap.get().facts;
  /** Satu-satunya jalan fakta keluar dari widget ini: diperiksa bebas rahasia dulu. */
  const save = (f: JourneyFacts) => {
    assertPublicFacts(f, j ? [j.trace.mnemonic, j.trace.entropyHex, j.seedHex, bytesToHex(j.recvKey), bytesToHex(j.chgKey)] : []);
    cap.mergeFacts(f);
  };

  const box = (id: string) => h("div", { id, "aria-live": "polite" });
  const b1 = box("cap-s1"), b2 = box("cap-s2"), b3 = box("cap-s3"), b4 = box("cap-s4"), b5 = box("cap-s5"), b6 = box("cap-s6"), b7 = box("cap-s7");
  const banner = h("p", { class: "banner-inline", id: "cap-cfg" }, "Memuat konfigurasi jaringan…");
  const netSel = h("select", { id: "cap-net" }) as HTMLSelectElement;
  const feeIn = h("input", { type: "number", id: "cap-fee", value: "2", min: "0", step: "0.1", inputmode: "decimal" }) as HTMLInputElement;
  const destIn = h("input", { type: "text", id: "cap-dest", autocomplete: "off", spellcheck: false }) as HTMLInputElement;
  const amtIn = h("input", { type: "number", id: "cap-amt", min: "1", step: "1", inputmode: "numeric" }) as HTMLInputElement;

  // ---------- 1. Entropi → kata → benih → kunci → alamat ----------
  const start = (trace: MnemonicTrace) => {
    j = journeyFrom(trace, hrp());
    coins = null; built = null; buildErr = null; sendErr = null;
    cap.newJourney(netId);
    save({ network: netId, address: j.recv.address, path: PATH });
    destIn.value = j.alt;
    drawAll();
  };
  const draw1 = () => {
    if (!j) {
      const gen = h("button", { type: "button", id: "cap-new" }, "Buat dompet perjalanan (entropi baru)");
      gen.addEventListener("click", () => start(entropyToMnemonic(generateEntropy(16))));
      const ta = h("textarea", { id: "cap-mn", rows: "2", autocomplete: "off", spellcheck: false, placeholder: "12 kata UJI dari perjalanan sebelumnya" }) as HTMLTextAreaElement;
      const msg = h("p", { class: "result bad", role: "alert" });
      const rec = h("button", { type: "button", class: "ghost", id: "cap-restore" }, "Pulihkan dari 12 kata uji");
      rec.addEventListener("click", () => { const r = checkMnemonic(ta.value); if (!r.ok) { msg.textContent = r.message; return; } start(r.trace); });
      const prev = facts();
      fill(b1,
        h("p", { class: "note" }, "Kunci dan benih hanya ada di memori tab ini. Memuat ulang halaman menghapusnya; pulihkan dengan 12 kata uji yang Anda catat. Jangan pernah memasukkan kata dari dompet sungguhan."),
        prev.address ? h("p", { class: "note" }, `Perjalanan tersimpan: alamat ${prev.address}${prev.sentTxid ? `, transaksi ${short(prev.sentTxid)}` : ""}. Langkah 5–7 tetap bisa dilanjutkan tanpa kunci.`) : null,
        h("div", { class: "row" }, gen),
        h("label", { for: "cap-mn" }, "…atau pulihkan perjalanan sebelumnya (hanya kata UJI)", ta), msg, h("div", { class: "row" }, rec));
      return;
    }
    const t = j.trace;
    fill(b1,
      kv(
        row("Entropi (128 bit, CSPRNG browser)", hex(t.entropyHex)),
        row("Checksum", `${t.checksumBits} = 4 bit pertama SHA-256(entropi)`),
        row("132 bit → 12 × 11 bit → indeks kata", h("code", {}, t.indices.join(" "))),
        row("Jalur turunan (BIP84, jaringan uji)", h("code", {}, PATH)),
        row("Kunci publik terkompresi (33 byte)", hex(j.recv.pubkeyHex)),
        row("SHA-256(kunci publik)", hex(j.recv.sha256Hex)),
        row("HASH160 = RIPEMD-160(SHA-256)", hex(j.recv.hash160Hex)),
        row("Alamat P2WPKH (Bech32)", h("b", { id: "cap-addr" }, j.recv.address))),
      behind("12 kata uji (catat di kertas; hanya jaringan uji)", h("p", { class: "mnemonic" }, t.mnemonic)),
      behind("benih 64 byte = PBKDF2-HMAC-SHA512(kata, “mnemonic”, 2.048 iterasi) (rahasia)", hex(j.seedHex)),
      h("p", { class: "warn" }, `⚠️ Jaringan: ${netLabel()}. Kunci privat tidak ditampilkan dan tidak pernah dikirim; yang keluar dari browser hanya alamat dan transaksi bertanda tangan.`));
  };

  // ---------- 2. Faucet → UTXO ----------
  const loadCoins = async () => {
    if (!j) return;
    fill(b2, h("p", { class: "note" }, "Memeriksa koin di explorer…"));
    try {
      const all: Coin[] = [];
      for (const [i, a] of [j.recv.address, j.chg].entries()) {
        const r = await ports.loadCoins(a, netId);
        all.push(...r.coins.map((c) => ({ txid: c.txid, vout: c.vout, value: c.value, confirmed: c.confirmed, confirmations: c.confirmations, key: i })));
      }
      coins = all.sort((a, b) => b.value - a.value);
      const best = coins.find((c) => c.confirmed && c.confirmations >= 1);
      if (best) {
        save({ coin: { txid: best.txid, vout: best.vout, value: best.value, confirmations: best.confirmations } });
        if (!amtIn.value) amtIn.value = String(Math.max(1000, Math.floor(spendable() / 2)));
      }
    } catch (e) {
      fill(b2, h("p", { class: "result bad", role: "alert" }, errText(e)), checkBtn());
      return;
    }
    drawAll();
  };
  const spendable = () => (coins ?? []).filter((c) => c.confirmed && c.confirmations >= 1).reduce((a, c) => a + c.value, 0);
  const checkBtn = () => { const b = h("button", { type: "button", id: "cap-check" }, "Periksa koin di alamat saya"); b.addEventListener("click", () => void loadCoins()); return b; };
  const draw2 = () => {
    if (!j) { fill(b2, h("p", { class: "note" }, "Buat dompet dulu (langkah 1).")); return; }
    const fs = cfg?.faucets[netId] ?? [];
    const auto = h("input", { type: "checkbox", id: "cap-auto" }) as HTMLInputElement;
    auto.addEventListener("change", () => {
      if (auto.checked) timers.push(window.setInterval(() => void loadCoins(), 30_000));
      else while (timers.length) window.clearInterval(timers.pop());
    });
    auto.checked = timers.length > 0;
    fill(b2,
      h("p", {}, "Buka salah satu faucet, tempel alamat ", h("b", {}, j.recv.address), " (hanya alamat), lalu tunggu 1 konfirmasi. ", h("b", {}, "Anda sendiri yang meminta koin; aplikasi ini tidak pernah memintanya untuk Anda.")),
      fs.length ? h("ul", {}, ...fs.map((f) => h("li", {}, h("a", { href: f.url, target: "_blank", rel: "noopener noreferrer" }, `${f.name} ↗`), ` · ${f.note}`))) : h("p", { class: "note" }, "Tidak ada faucet terdaftar untuk jaringan ini."),
      h("div", { class: "row" }, checkBtn(), h("label", { class: "inline" }, auto, " periksa otomatis tiap 30 detik")),
      coins === null ? null : coins.length === 0
        ? h("p", { class: "note", id: "cap-nocoin" }, "Belum ada koin di alamat ini. Faucet bisa butuh beberapa menit; transaksi faucet juga harus masuk blok dulu.")
        : h("table", { class: "grid", id: "cap-coins" }, h("thead", {}, h("tr", {}, ...["UTXO (txid:vout)", "Nilai", "Status"].map((x) => h("th", { scope: "col" }, x)))),
          h("tbody", {}, ...coins.map((c) => h("tr", {}, h("td", {}, h("code", {}, `${short(c.txid)}:${c.vout}`)), h("td", {}, `${fmtSat(c.value)} sat`), h("td", {}, c.confirmed ? `${c.confirmations} konfirmasi` : "di mempool (tunggu)"))))));
  };

  // ---------- 3. Transaksi ----------
  const usable = () => (coins ?? []).filter((c) => c.confirmed && c.confirmations >= 1);
  const buildNow = () => {
    built = null; buildErr = null; sendErr = null; confirmation = { checked: false, typed: "" };
    try {
      if (!j || !usable().length) throw new BuildError("koin", "Belum ada koin terkonfirmasi untuk dibelanjakan.");
      built = buildPayment({ priv: j.recvKey, keys: [j.recvKey, j.chgKey], coins: usable(), outputs: [{ address: destIn.value.trim(), value: Number(amtIn.value) }], changeAddress: j.chg, feeRate: Number(feeIn.value), hrp: hrp() });
      save({ tx: { txid: built.txid, wtxid: built.wtxid, inputs: built.tx.inputs.length, inputTotal: built.inputTotal, pay: built.outputTotal, payTo: destIn.value.trim(), change: built.change, fee: built.fee, feeRate: built.feeRate, vsize: built.vsize, weight: built.weight } });
    } catch (e) { buildErr = errText(e); }
    drawAll();
  };
  const sigOk = () => (built && j ? verifyInputs(built.tx, usable(), [pubKey(j.recvKey), pubKey(j.chgKey)]).every(Boolean) : false);
  const draw3 = () => {
    if (!j || !usable().length) { fill(b3, h("p", { class: "note" }, "Butuh koin terkonfirmasi dari langkah 2.")); return; }
    const go = h("button", { type: "button", id: "cap-build" }, "Susun dan tandatangani");
    go.addEventListener("click", buildNow);
    const self = h("button", { type: "button", class: "ghost" }, "Tujuan: alamat latihan milik saya");
    self.addEventListener("click", () => { destIn.value = j!.alt; });
    const b = built;
    fill(b3,
      h("p", { class: "note" }, `Semua koin terkonfirmasi (${fmtSat(spendable())} sat) dipakai sebagai input; sisanya kembali ke alamat kembalian ${j.chg}. Tujuan bawaan adalah alamat Anda sendiri (${ALT_PATH}), jadi koin tetap di dompet perjalanan ini.`),
      h("label", { for: "cap-dest" }, "Alamat tujuan (jaringan uji)", destIn), h("div", { class: "row" }, self),
      h("label", { for: "cap-amt" }, "Jumlah (sat)", amtIn),
      h("label", { for: "cap-fee" }, "Fee rate (sat/vB; minimum relay 0,1 di Core 30+, 1 di versi lama)", feeIn),
      h("div", { class: "row" }, go),
      buildErr ? h("p", { class: "result bad", role: "alert", id: "cap-build-err" }, `Tidak bisa menyusun: ${buildErr}`) : null,
      b ? h("div", {},
        h("p", { class: sigOk() ? "result ok" : "result bad" }, sigOk() ? "✔ Semua tanda tangan lolos verifikasi lokal (sighash BIP143)." : "✘ Verifikasi tanda tangan gagal."),
        kv(
          row("txid", hex(b.txid)), row("wtxid", hex(b.wtxid)),
          row("Input", `${b.tx.inputs.length} UTXO, ${fmtSat(b.inputTotal)} sat`),
          row("Output", `${fmtSat(b.outputTotal)} sat ke ${destIn.value.trim()} + ${fmtSat(b.change)} sat kembalian`),
          row("Fee", `${fmtSat(b.fee)} sat = ${b.feeRate.toFixed(2).replace(".", ",")} sat/vB × ${b.vsize} vB (${b.weight} WU, ${b.size} byte)`),
          row("Pemeriksaan", h("span", { id: "cap-balance" }, `${fmtSat(b.inputTotal)} − ${fmtSat(b.outputTotal + b.change)} = ${fmtSat(b.fee)} sat `, mark(b.inputTotal - b.outputTotal - b.change === b.fee, "✔", "✘")))),
        h("h3", {}, "Raw transaction (hex) dan artinya"), annotatedView(b.hex)) : null);
  };

  // ---------- 4. Siaran (oleh Anda) ----------
  const currentGate = () => broadcastGate({
    hasResult: !!built, simulatedCoins: false, backendEnabled: !!cfg?.broadcast_enabled, networkHasExplorer: !!cfg?.networks[netId]?.has_explorer,
    belowMinRelay: !!built?.belowMinRelay, experimentalTamper: false, localSignaturesValid: sigOk(),
    checked: confirmation.checked, typed: confirmation.typed, word: cfg?.broadcast_confirm_word ?? "SIARKAN",
  });
  const preGate = () => { const keep = confirmation; confirmation = { checked: true, typed: cfg?.broadcast_confirm_word ?? "SIARKAN" }; const g = currentGate(); confirmation = keep; return g; };
  const openReview = () => {
    const b = built;
    if (!b || !j || sending || !preGate().allowed) return;
    const dest = destIn.value.trim();
    broadcastConfirm({ network: netLabel(), recipient: dest, amountSat: b.outputTotal, feeSat: b.fee, feeRate: `${b.feeRate.toFixed(2).replace(".", ",")} sat/vB`,
      word: cfg?.broadcast_confirm_word ?? "SIARKAN", change: b.change ? { address: j.chg, amountSat: b.change } : null }, async (typedWord) => {
      confirmation = { checked: true, typed: typedWord };
      try {
        if (!currentGate().allowed) return;
        sending = true; sendErr = null; draw4();
        try {
          const res = await ports.broadcast({ network: netId, hex: b.hex, txid: b.txid, confirm: typedWord });
          save({ sentTxid: res.txid });
        } catch (e) {
          const d = e instanceof PortError ? e.detail : undefined;
          sendErr = d ? h("div", {}, h("p", { class: "result bad" }, `Ditolak node: ${d.explanation}`), h("p", { class: "note" }, `Pesan asli node: ${d.node_message}`)) : h("p", { class: "result bad" }, errText(e));
          throw new Error(d ? `Ditolak node: ${d.explanation}` : errText(e));
        } finally { sending = false; drawAll(); }
      } finally { confirmation = { checked: false, typed: "" }; }
    });
  };
  const draw4 = () => {
    const sent = facts().sentTxid;
    if (!built) { fill(b4, sent ? h("p", { class: "result ok" }, `Sudah tersiar: ${sent}`) : h("p", { class: "note" }, "Susun transaksi dulu (langkah 3).")); return; }
    const g = preGate();
    const review = h("button", { type: "button", id: "cap-review", ...(g.allowed && !sending && sent !== built.txid ? {} : { disabled: true }) }, `Tinjau dan siarkan ke ${netLabel()}…`);
    review.addEventListener("click", openReview);
    fill(b4,
      h("p", { class: "note" }, "Menyiarkan tidak bisa dibatalkan. Tombol ini hanya membuka layar konfirmasi; di sana Anda mencentang pernyataan, mengetik kata konfirmasi, lalu menekan Siarkan. Tidak ada siaran otomatis."),
      g.allowed ? h("p", { class: "result ok" }, "Syarat terpenuhi. Langkah terakhir ada di layar konfirmasi.") : h("ul", { class: "reasons", id: "cap-reasons" }, ...g.reasons.map((x) => h("li", {}, x))),
      h("div", { class: "row" }, review),
      sending ? h("p", { class: "note" }, "Menyiarkan…") : null, sendErr,
      sent === built.txid ? h("p", { class: "result ok", id: "cap-sent" }, `Tersiar oleh Anda. txid ${sent}`) : null);
  };

  // ---------- 5. Status ----------
  const checkStatus = async () => {
    const t = facts().sentTxid;
    if (!t) return;
    fill(b5, h("p", { class: "note" }, "Memeriksa status…"));
    try {
      const s = await ports.txStatus(t, netId);
      save({ status: { confirmed: s.confirmed, confirmations: s.confirmations, blockHeight: s.blockHeight } });
    } catch (e) { fill(b5, h("p", { class: "result bad", role: "alert" }, errText(e)), statusBtn()); return; }
    drawAll();
  };
  const statusBtn = () => { const b = h("button", { type: "button", id: "cap-status-btn" }, "Periksa status transaksi"); b.addEventListener("click", () => void checkStatus()); return b; };
  const draw5 = () => {
    const f = facts();
    const tIn = h("input", { type: "text", id: "cap-txid", autocomplete: "off", spellcheck: false, placeholder: "txid 64 karakter" }) as HTMLInputElement;
    const use = h("button", { type: "button", class: "ghost", id: "cap-use-txid" }, "Lanjutkan dengan txid ini");
    const msg = h("p", { class: "result bad", role: "alert" });
    use.addEventListener("click", () => {
      const t = tIn.value.trim().toLowerCase();
      if (!/^[0-9a-f]{64}$/.test(t)) { msg.textContent = "txid harus 64 karakter heksadesimal."; return; }
      save({ sentTxid: t, status: undefined, proof: undefined } as JourneyFacts);
      drawAll();
    });
    const resume = behind("melanjutkan perjalanan yang sudah Anda siarkan (mis. setelah memuat ulang halaman)",
      h("p", { class: "note" }, "Aplikasi tidak bisa membuktikan siapa yang menyiarkan sebuah transaksi; pakai txid transaksi yang memang Anda buat dan siarkan sendiri."),
      h("label", { for: "cap-txid" }, "txid", tIn), msg, h("div", { class: "row" }, use));
    if (!f.sentTxid) { fill(b5, h("p", { class: "note" }, "Belum ada transaksi yang tersiar."), resume); return; }
    const s = f.status;
    fill(b5,
      kv(row("txid", hex(f.sentTxid)), row("Status", h("b", { id: "cap-status" }, !s ? "belum diperiksa" : s.confirmed ? `terkonfirmasi, ${s.confirmations} konfirmasi (blok ${s.blockHeight?.toLocaleString("id-ID")})` : "di mempool, 0 konfirmasi"))),
      h("p", { class: "note" }, "0 konfirmasi = sudah diterima node tetapi belum ada di blok. Setiap blok baru di atasnya menambah satu konfirmasi."),
      h("div", { class: "row" }, statusBtn()), resume);
  };

  // ---------- 6. Bukti blok (kembali ke Modul 1) ----------
  let proofView: HTMLElement | null = null;
  const checkProof = async () => {
    const t = facts().sentTxid;
    if (!t) return;
    proofView = h("p", { class: "note" }, "Mengambil header dan cabang Merkle…");
    draw6();
    try {
      const p = await ports.proof(t, netId);
      const v = verifyInclusion(t, p);
      save({ proof: { blockHash: p.block_hash, blockHeight: p.block_height, pos: p.pos, branch: p.merkle.length, zeroBits: v.zeroBits, hashOk: v.hashOk, powOk: v.powOk, rootOk: v.rootOk } });
      const hd = v.header;
      proofView = h("div", { id: "cap-proof" },
        h("p", { class: v.ok ? "result ok" : "result bad", id: "cap-proof-verdict" }, v.ok ? `✔ Transaksi Anda terbukti ada di blok ${p.block_height.toLocaleString("id-ID")}, dan blok itu memenuhi proof of work. Dihitung ulang di browser Anda.` : "✘ Bukti TIDAK lolos. Jangan percaya data ini."),
        h("h3", {}, "Header 80 byte (Modul 1 Pemula: hash dan proof of work)"),
        kv(row("Versi", String(hd.version)), row("Hash blok sebelumnya", hex(hd.prevHash)), row("Akar Merkle", hex(hd.merkleRoot)),
          row("Waktu", new Date(hd.time * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC"), row("Bits (target ringkas)", `0x${hd.bits.toString(16).padStart(8, "0")}`), row("Nonce", String(hd.nonce)),
          row("SHA-256d(header), dibalik", hex(v.computedHash), " ", mark(v.hashOk, "✔ = hash blok dari explorer", "✘ ≠ hash blok dari explorer")),
          row("Target", hex(v.target)), row("Proof of work", `${v.zeroBits} bit nol di depan; hash ≤ target `, mark(v.powOk, "✔", "✘"))),
        h("h3", {}, `Cabang Merkle (Modul 1 Menengah): posisi ${p.pos}, ${p.merkle.length} langkah`),
        h("div", { class: "table-scroll", tabindex: "0", role: "group", "aria-label": "Tabel cabang Merkle (bisa digulir)" },
          h("table", { class: "grid", id: "cap-branch" }, h("thead", {}, h("tr", {}, ...["Langkah", "Saudara", "Posisi saudara", "Hasil SHA-256d"].map((x) => h("th", { scope: "col" }, x)))),
            h("tbody", {}, ...v.steps.map((s, i) => h("tr", {}, h("th", { scope: "row" }, String(i + 1)), h("td", {}, h("code", {}, short(s.sibling))), h("td", {}, s.side === "left" ? "kiri" : "kanan"), h("td", {}, h("code", {}, short(v.path[i + 1])))))))),
        h("p", {}, "Akar hasil cabang = akar Merkle di header: ", mark(v.rootOk)),
        h("p", { class: "note" }, `Hanya ${p.merkle.length} hash (bukan seluruh isi blok) yang dibutuhkan untuk membuktikan transaksi Anda ada di blok ini. Itulah cara dompet ringan (SPV) memeriksa pembayaran.`),
        h("p", { class: "note", id: "cap-reorg" }, "Bukti ini berlaku untuk blok ini saja. Blok bisa diganti blok lain di tinggi yang sama (reorg); saat aplikasi ini dibuat, blok signet 333.498 benar-benar diganti beberapa jam kemudian, dan transaksinya masuk lagi di blok pengganti. Karena itu hash blok selalu diambil dari status terbaru, dan makin banyak konfirmasi makin kecil kemungkinan reorg."),
        p.explorerUrl ? h("p", {}, h("a", { href: p.explorerUrl, target: "_blank", rel: "noopener noreferrer" }, "Bandingkan dengan explorer ↗")) : null);
    } catch (e) { proofView = h("p", { class: "result bad", role: "alert" }, errText(e)); }
    drawAll();
  };
  const draw6 = () => {
    const s = facts().status;
    const go = h("button", { type: "button", id: "cap-proof-btn", ...(s?.confirmed ? {} : { disabled: true }) }, "Ambil dan verifikasi bukti blok");
    go.addEventListener("click", () => void checkProof());
    fill(b6, s?.confirmed ? null : h("p", { class: "note" }, "Tersedia setelah transaksi terkonfirmasi (langkah 5)."), h("div", { class: "row" }, go), proofView);
  };

  // ---------- 7. Penjelasan dengan kata-kata sendiri ----------
  const ta = h("textarea", { id: "cap-explain", rows: "8", spellcheck: true }) as HTMLTextAreaElement;
  ta.value = cap.get().explanation;
  const count = h("p", { class: "note", id: "cap-count", "aria-live": "polite" });
  const summaryBox = h("div", { id: "cap-summary" });
  const doneBox = h("div", { id: "cap-done", "aria-live": "polite" });
  const showBtn = h("button", { type: "button", id: "cap-show" }, "Bandingkan dengan ringkasan aplikasi");
  showBtn.addEventListener("click", () => { showSummary = true; draw7(); });
  ta.addEventListener("input", () => { cap.setExplanation(ta.value); draw7(); });
  const conceptBox = h("fieldset", { class: "concepts" }, h("legend", {}, "Konsep yang sudah saya jelaskan"),
    ...CONCEPTS.map((c) => {
      const cb = h("input", { type: "checkbox", id: `cap-c-${c.id}`, ...(cap.get().concepts[c.id] ? { checked: true } : {}) }) as HTMLInputElement;
      cb.addEventListener("change", () => { cap.setConcept(c.id, cb.checked); draw7(); });
      return h("label", { for: `cap-c-${c.id}`, class: "check" }, cb, h("span", {}, h("b", {}, c.label), ` · ${c.hint}`));
    }));
  const draw7 = () => {
    const st = cap.get();
    const n = st.explanation.trim().length;
    count.textContent = `${n} karakter${n < 200 ? ` (minimal 200 sebelum ringkasan aplikasi dibuka)` : ""}.`;
    showBtn.toggleAttribute("disabled", n < 200);
    if (showSummary && n >= 200) {
      fill(summaryBox, h("h3", {}, "Ringkasan aplikasi dari perjalanan Anda"),
        h("ol", { class: "journey-summary" }, ...journeySummary(st.facts).map((s) => h("li", { class: s.done ? "" : "todo" }, h("b", {}, `${s.done ? "✔" : "…"} ${s.title}: `), s.text))),
        h("p", { class: "note" }, "Bandingkan sendiri: konsep mana yang ada di ringkasan tetapi belum ada di penjelasan Anda? Aplikasi tidak menilai pemahaman Anda secara otomatis."));
    } else fill(summaryBox);
    const d = capstoneDone(st.facts, st.explanation, st.concepts);
    fill(doneBox, d.done ? h("p", { class: "result ok", id: "cap-complete" }, "✔ Capstone selesai: transaksi Anda sendiri terbukti ada di blok, dan Anda sudah menjelaskan alurnya dengan kata-kata sendiri.")
      : h("div", {}, h("p", {}, h("b", {}, "Belum selesai:")), h("ul", { class: "reasons" }, ...d.missing.map((x) => h("li", {}, x)))));
  };
  fill(b7,
    h("p", {}, "Tulis alur dari entropi sampai konfirmasi blok dengan kata-kata Anda sendiri, sebelum melihat ringkasan aplikasi. Teks ini disimpan di browser ini saja (bersama progres belajar)."),
    h("label", { for: "cap-explain" }, "Penjelasan saya", ta), count, conceptBox, h("div", { class: "row" }, showBtn), summaryBox, doneBox);

  const drawAll = () => { draw1(); draw2(); draw3(); draw4(); draw5(); draw6(); draw7(); };

  void (async () => {
    try {
      cfg = await ports.loadConfig();
      const usableNets = Object.entries(cfg.networks).filter(([, n]) => n.has_explorer);
      if (!usableNets.some(([id]) => id === netId)) netId = cfg.network;
      netSel.replaceChildren(...usableNets.map(([id, n]) => h("option", { value: id, ...(id === netId ? { selected: true } : {}) }, n.label)));
      banner.textContent = `Jaringan: ${netLabel()}. Penyiaran di backend: ${cfg.broadcast_enabled ? "AKTIF (Anda mengaktifkannya)" : "MATI (bawaan; aktifkan sendiri dengan ACADEMY_ALLOW_BROADCAST=1 saat siap)"}. Mainnet ditolak.`;
      try { const f = await ports.fees(netId); feeIn.value = String(Math.max(1, f.hour)); } catch { /* fee bawaan 2 sat/vB */ }
    } catch (e) {
      banner.textContent = `${errText(e)} Capstone membutuhkan backend lokal (lihat README).`;
      banner.className = "result bad";
    }
    drawAll();
  })();
  netSel.addEventListener("change", () => {
    netId = netSel.value;
    j = null; coins = null; built = null; buildErr = null; proofView = null;
    cap.newJourney(netId);
    drawAll();
  });
  drawAll();

  const step = (n: number, title: string, body: HTMLElement) => h("section", { class: "cap-step", "aria-labelledby": `cap-h${n}` }, h("h2", { id: `cap-h${n}` }, `${n}. ${title}`), body);
  return h("div", { class: "capstone" },
    h("p", { class: "banner-inline" }, "⚠️ HANYA JARINGAN UJI. Kunci dan benih hanya di memori tab ini. Faucet dan penyiaran adalah tindakan Anda sendiri; tidak ada yang disiarkan tanpa konfirmasi eksplisit."),
    banner, h("label", { for: "cap-net" }, "Jaringan", netSel),
    step(1, "Entropi → kata → benih → kunci → alamat (Modul 2)", b1),
    step(2, "Koin dari faucet → UTXO (Modul 3 Pemula)", b2),
    step(3, "Susun dan tandatangani transaksi (Modul 3 Menengah)", b3),
    step(4, "Siarkan, oleh Anda sendiri", b4),
    step(5, "Dari mempool ke konfirmasi (Modul 3 Mahir)", b5),
    step(6, "Bukti blok: hash, proof of work, Merkle (Modul 1)", b6),
    step(7, "Jelaskan dengan kata-kata sendiri", b7));
}
