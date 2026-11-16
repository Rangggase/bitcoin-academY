// Widget Modul 1 Menengah: proof of work, target (bits), Merkle tree, dan rantai blok. Semua lokal di browser.
import { bytesToHex } from "@noble/hashes/utils.js";
import { type DemoBlock, CHAIN_ZERO_BITS, buildChain, hashOf, remine, validateChain } from "../core/chain";
import { buildMerkle, merkleProof, txidFromText, verifyProof } from "../core/merkle";
import {
  type Header, bitsToTarget, difficultyOf, expectedAttempts, leadingZeroBits, mineRange, serializeHeader, targetHex, zeroBitsToCompact,
} from "../core/pow";
import { behind, h } from "./dom";

const short = (x: string, n = 10) => (x.length > n * 2 ? `${x.slice(0, n)}…${x.slice(-4)}` : x);
const hex = (s: string) => h("code", { class: "hex" }, s);
const fmt = (n: number) => n.toLocaleString("id-ID");
const num = (id: string, min: number, max: number, v: number) =>
  h("input", { type: "number", id, min: String(min), max: String(max), value: String(v), inputmode: "numeric" }) as HTMLInputElement;

// ---------- Proof of work ----------
const POW_BASE: Omit<Header, "merkleRoot" | "bits" | "nonce"> = { version: 0x20000000, prevHash: "0".repeat(64), time: 1_700_000_000 };

export function powWidget(): HTMLElement {
  const text = h("input", { type: "text", id: "pow-text", value: "Alice kirim 1 ke Bob", autocomplete: "off" }) as HTMLInputElement;
  const bits = num("pow-bits", 4, 24, 16);
  const out = h("div", { "aria-live": "polite" });
  const stats = h("div", { class: "statsline", "aria-live": "off" });
  const startBtn = h("button", { type: "button" }, "Mulai menambang");
  const stopBtn = h("button", { type: "button", class: "ghost", disabled: true }, "Berhenti");
  const statBtn = h("button", { type: "button", class: "ghost" }, "Eksperimen: 30 kali (bit ≤ 14)");
  const note = h("p", { class: "note" });
  const exp = h("p", { class: "result" });
  let running = false;

  const header = (nonce: number): Header => ({ ...POW_BASE, merkleRoot: txidFromText(text.value), bits: zeroBitsToCompact(Number(bits.value)), nonce });
  const cfg = () => {
    const n = Math.max(4, Math.min(24, Math.round(Number(bits.value) || 16)));
    const t = bitsToTarget(zeroBitsToCompact(n));
    return { n, t };
  };
  const refreshNote = () => {
    const { n, t } = cfg();
    exp.textContent = `Syarat: hash harus ≤ target, yaitu minimal ${n} bit nol di depan. Rata-rata dibutuhkan ≈ ${fmt(expectedAttempts(t))} percobaan (2^${n}). Kesulitan relatif ≈ ${difficultyOf(t).toExponential(2)}× kesulitan-1.`;
    note.textContent = n > 20 ? "Perhatian: bit di atas 20 bisa memakan puluhan detik di browser. Tekan Berhenti kapan saja." : "";
  };
  bits.addEventListener("input", refreshNote);
  refreshNote();

  const setRunning = (r: boolean) => { running = r; startBtn.disabled = r; stopBtn.disabled = !r; bits.disabled = r; text.disabled = r; };

  const finish = (nonce: number, hash: string, attempts: number, ms: number) => {
    const { t } = cfg();
    const hd = header(nonce);
    out.replaceChildren(
      h("p", { class: "result ok" }, `Ditemukan! nonce = ${fmt(nonce)} setelah ${fmt(attempts)} percobaan (${(ms / 1000).toFixed(2)} dtk).`),
      h("p", {}, "Hash blok: ", h("code", { class: "hex" }, hash)),
      h("p", { class: "note" }, `Bit nol di depan: ${leadingZeroBits(hash)} (dibutuhkan ≥ ${cfg().n}). Percobaan nyata vs rata-rata teoretis ${fmt(expectedAttempts(t))}: hasilnya acak, bisa jauh lebih cepat atau lebih lambat.`),
      behind("header 80 byte dan target", h("p", { class: "note" }, "Header (hex, 80 byte): version | prev | merkle root | time | bits | nonce"), hex(bytesToHex(serializeHeader(hd))), h("p", { class: "note" }, "Target (256 bit):"), hex(targetHex(t)), h("p", { class: "note" }, "Hash diperiksa sebagai bilangan: hash ≤ target. Hash dihitung SHA-256 dua kali atas header, lalu byte dibalik untuk tampilan."), h("p", { class: "note" }, "Merkle root pada demo ini = “txid” dari teks Anda (blok satu transaksi), time dan prev tetap.")),
    );
  };

  startBtn.addEventListener("click", () => {
    const { n, t } = cfg();
    bits.value = String(n);
    refreshNote();
    setRunning(true);
    out.replaceChildren();
    const hd = header(0);
    const t0 = performance.now();
    let from = 0;
    const CHUNK = 20000;
    const tick = () => {
      if (!running || !out.isConnected) return setRunning(false);
      const r = mineRange(hd, t, from, CHUNK);
      const ms = performance.now() - t0;
      if (r.nonce !== null) {
        setRunning(false);
        stats.textContent = "";
        return finish(r.nonce, r.hash!, from + r.attempts, ms);
      }
      from += CHUNK;
      if (from >= 0x1_0000_0000) { setRunning(false); out.replaceChildren(h("p", { class: "result bad" }, "Seluruh ruang nonce (2^32) habis tanpa hasil. Di Bitcoin asli, penambang lalu mengubah data lain (waktu, extranonce)." )); return; }
      stats.textContent = `Percobaan: ${fmt(from)} · ${fmt(Math.round(from / (ms / 1000 || 1)))} hash/dtk · ${(ms / 1000).toFixed(1)} dtk`;
      setTimeout(tick, 0);
    };
    tick();
  });
  stopBtn.addEventListener("click", () => { running = false; stats.textContent = "Dihentikan."; });

  statBtn.addEventListener("click", () => {
    const n = Math.min(14, cfg().n);
    const t = bitsToTarget(zeroBitsToCompact(n));
    const runs: number[] = [];
    for (let i = 0; i < 30; i++) runs.push(mineRange({ ...header(0), time: 1_700_000_000 + i, bits: zeroBitsToCompact(n) }, t, 0, 1 << 24).attempts);
    const avg = runs.reduce((a, b) => a + b, 0) / runs.length;
    out.replaceChildren(
      h("p", { class: "result" }, `Pada ${n} bit, 30 kali menambang: rata-rata ${fmt(Math.round(avg))} percobaan (teori ${fmt(2 ** n)}); tercepat ${fmt(Math.min(...runs))}, terlama ${fmt(Math.max(...runs))}.`),
      h("p", { class: "note" }, "Satu penambangan bisa sangat beruntung atau sial, tetapi rata-ratanya mendekati 2^bit. Itu sebabnya waktu blok Bitcoin diatur lewat penyesuaian kesulitan (level Mahir)."),
    );
  });

  return h("div", { class: "widget", role: "group", "aria-label": "Demo proof of work" },
    h("div", { class: "grid2" }, h("label", { for: "pow-text" }, "Isi blok (satu transaksi teks)", text), h("label", { for: "pow-bits" }, "Kesulitan: bit nol di depan (4–24)", bits)),
    exp, note, h("div", { class: "row" }, startBtn, stopBtn, statBtn), stats, out);
}

// ---------- Target / bits ----------
export function targetWidget(): HTMLElement {
  const inp = h("input", { type: "text", id: "tg-bits", value: "1d00ffff", autocomplete: "off", spellcheck: false, maxlength: "8" }) as HTMLInputElement;
  const out = h("div", { "aria-live": "polite" });
  const draw = () => {
    const v = inp.value.trim().replace(/^0x/i, "");
    if (!/^[0-9a-fA-F]{1,8}$/.test(v)) { out.replaceChildren(h("p", { class: "result bad" }, "Masukkan 1–8 digit heksadesimal, mis. 1d00ffff.")); return; }
    const bits = parseInt(v, 16) >>> 0;
    try {
      const t = bitsToTarget(bits);
      const exp = bits >>> 24, mant = bits & 0x007fffff;
      out.replaceChildren(
        h("table", { class: "kv" }, h("tbody", {},
          h("tr", {}, h("th", {}, "Eksponen"), h("td", {}, `0x${exp.toString(16)} = ${exp} byte`)),
          h("tr", {}, h("th", {}, "Mantisa"), h("td", {}, `0x${mant.toString(16).padStart(6, "0")}`)),
          h("tr", {}, h("th", {}, "Target"), h("td", {}, hex(targetHex(t)))),
          h("tr", {}, h("th", {}, "Bit nol di depan"), h("td", {}, String(256 - t.toString(2).length))),
          h("tr", {}, h("th", {}, "Kesulitan relatif"), h("td", {}, difficultyOf(t) >= 0.001 ? difficultyOf(t).toLocaleString("en-US", { maximumFractionDigits: 6 }) : "≈ 0 (lebih mudah dari kesulitan-1)")),
          h("tr", {}, h("th", {}, "Perkiraan percobaan"), h("td", {}, expectedAttempts(t).toExponential(3))))),
        h("p", { class: "note" }, "target = mantisa × 256^(eksponen − 3). Semakin kecil target, semakin sulit; “bits” hanya cara ringkas (4 byte) menuliskan angka 256-bit itu di header."),
      );
    } catch (e) { out.replaceChildren(h("p", { class: "result bad" }, (e as Error).message)); }
  };
  inp.addEventListener("input", draw);
  const presets = [["1d00ffff", "Kesulitan 1 (awal Bitcoin)"], ["207fffff", "Regtest (sangat mudah)"], ["1b0404cb", "Contoh wiki"], ["04923456", "Tidak valid (negatif)"]].map(([v, n]) => {
    const b = h("button", { type: "button", class: "ghost" }, n);
    b.addEventListener("click", () => { inp.value = v; draw(); });
    return b;
  });
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Dekoder target bits" }, h("label", { for: "tg-bits" }, "Nilai “bits” (hex)", inp), h("div", { class: "row" }, ...presets), out);
}

// ---------- Merkle tree ----------
const DEFAULT_TX = ["Alice → Bob 1", "Bob → Carol 0,5", "Carol → Dave 0,2", "Dave → Eve 0,1"];

export function merkleWidget(): HTMLElement {
  let texts = DEFAULT_TX.slice();
  const baseline = buildMerkle(DEFAULT_TX.map(txidFromText));
  let sel = 0;
  let tamper = false;
  const holder = h("div");

  const draw = () => {
    const tree = buildMerkle(texts.map(txidFromText));
    const comparable = texts.length === DEFAULT_TX.length;
    const rows = texts.map((t, i) => {
      const inp = h("input", { type: "text", value: t, "aria-label": `Transaksi ${i + 1}`, autocomplete: "off" }) as HTMLInputElement;
      inp.addEventListener("change", () => { texts[i] = inp.value; draw(); });
      return h("div", { class: "txrow" }, h("span", { class: "idx" }, `Tx ${i + 1}`), inp);
    });
    const levelsEl = h("div", { class: "mtree", role: "group", "aria-label": "Pohon Merkle" },
      ...[...tree.levels].reverse().map((lvl, rIdx) => {
        const lv = tree.levels.length - 1 - rIdx;
        return h("div", { class: "mlevel" },
          h("span", { class: "mlabel" }, lv === tree.levels.length - 1 ? "Akar" : lv === 0 ? "Daun (txid)" : `Level ${lv}`),
          ...lvl.map((nd, i) => {
            const changed = comparable && baseline.levels[lv]?.[i] !== undefined && baseline.levels[lv][i] !== nd;
            return h("span", { class: `mnode${changed ? " changed" : ""}`, title: nd }, short(nd, 6));
          }),
          tree.duplicated[lv] ? h("span", { class: "mnode dup", title: "Jumlah ganjil: elemen terakhir dipasangkan dengan salinannya sendiri" }, "↺ salinan") : null);
      }));

    const proof = merkleProof(tree, Math.min(sel, texts.length - 1));
    const txid = tree.levels[0][Math.min(sel, texts.length - 1)];
    const usedProof = tamper ? proof.map((s, i) => (i === 0 ? { ...s, sibling: txidFromText("hash palsu") } : s)) : proof;
    const v = verifyProof(txid, usedProof, tree.root);
    const select = h("select", { id: "mk-sel", "aria-label": "Transaksi yang dibuktikan" }, ...texts.map((_, i) => h("option", { value: String(i), ...(i === sel ? { selected: true } : {}) }, `Tx ${i + 1}`))) as HTMLSelectElement;
    select.addEventListener("change", () => { sel = Number(select.value); draw(); });
    const tcb = h("input", { type: "checkbox", id: "mk-tamper" }) as HTMLInputElement;
    tcb.checked = tamper;
    tcb.addEventListener("change", () => { tamper = tcb.checked; draw(); });
    const add = h("button", { type: "button", class: "ghost", ...(texts.length >= 8 ? { disabled: true } : {}) }, "+ Tambah transaksi");
    add.addEventListener("click", () => { texts.push(`Transaksi baru ${texts.length + 1}`); draw(); });
    const del = h("button", { type: "button", class: "ghost", ...(texts.length <= 1 ? { disabled: true } : {}) }, "− Hapus terakhir");
    del.addEventListener("click", () => { texts.pop(); sel = Math.min(sel, texts.length - 1); draw(); });
    const reset = h("button", { type: "button", class: "ghost" }, "Reset");
    reset.addEventListener("click", () => { texts = DEFAULT_TX.slice(); sel = 0; tamper = false; draw(); });

    holder.replaceChildren(
      ...rows, h("div", { class: "row" }, add, del, reset),
      h("p", { class: "result" }, `Merkle root: ${short(tree.root, 12)}`),
      comparable ? h("p", { class: "note" }, "Simpul berwarna kuning berbeda dari pohon awal. Perhatikan bahwa hanya jalur dari transaksi yang diubah sampai akar yang ikut berubah.") : h("p", { class: "note" }, "Jumlah transaksi diubah, jadi tidak ada pembanding dengan pohon awal."),
      levelsEl,
      h("h4", {}, "Bukti Merkle (SPV)"),
      h("label", { for: "mk-sel" }, "Buktikan transaksi", select),
      h("p", {}, `Untuk membuktikan Tx ${sel + 1} ada di blok, cukup ${proof.length} hash saudara (bukan ${texts.length} transaksi penuh):`),
      h("ol", { class: "proof" }, ...usedProof.map((s) => h("li", {}, `${s.side === "left" ? "kiri" : "kanan"}: `, h("code", { title: s.sibling }, short(s.sibling, 8))))),
      h("label", { class: "check" }, tcb, h("span", {}, "Eksperimen: palsukan satu hash dalam bukti")),
      h("p", { class: v.ok ? "result ok" : "result bad" }, v.ok ? "Bukti valid: hasil gabungan hash sampai akar sama dengan Merkle root di header." : "Bukti GAGAL: hasil akhir tidak sama dengan Merkle root. Bukti palsu terdeteksi."),
      behind("hash lengkap", h("p", { class: "note" }, "Akar:"), hex(tree.root), h("p", { class: "note" }, `Jalur penghitungan bukti (txid → akar):`), ...v.path.map((p) => hex(p)), h("p", { class: "note" }, "Tiap pasang digabung: SHA-256(SHA-256(kiri ‖ kanan)) dengan byte hash dibalik (konvensi Bitcoin).")),
    );
  };
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Demo Merkle tree" }, holder);
}

// ---------- Rantai blok ----------
export function chainWidget(): HTMLElement {
  const initial = ["Alice → Bob 1", "Bob → Carol 0,5", "Carol → Dave 0,2", "Dave → Eve 0,1"];
  let chain: DemoBlock[] = buildChain(initial).chain;
  let spent = 0;
  const holder = h("div");

  const draw = () => {
    const st = validateChain(chain);
    const firstBad = st.findIndex((s) => !s.valid);
    const cards = chain.map((b, i) => {
      const s = st[i];
      const inp = h("input", { type: "text", value: b.data, "aria-label": `Data blok ${i}`, autocomplete: "off" }) as HTMLInputElement;
      inp.addEventListener("change", () => { b.data = inp.value; draw(); });
      const one = h("button", { type: "button", class: "ghost" }, "Tambang ulang blok ini");
      one.addEventListener("click", () => { spent += remine(chain, i, i); draw(); });
      const rest = h("button", { type: "button", class: "ghost" }, "Tambang ulang blok ini dan sesudahnya");
      rest.addEventListener("click", () => { spent += remine(chain, i, chain.length - 1); draw(); });
      const chip = (ok: boolean, okT: string, badT: string) => h("span", { class: `chip ${ok ? "ok" : "bad"}` }, ok ? `✔ ${okT}` : `✘ ${badT}`);
      return h("article", { class: `blk ${s.valid ? "valid" : "broken"}` },
        h("h4", {}, `Blok ${i}`, h("span", { class: "chips" }, chip(s.powOk, "PoW", "PoW gagal"), chip(s.linkOk, "sambungan", "sambungan putus"))),
        h("label", {}, "Data", inp),
        h("p", { class: "note" }, "Hash sebelumnya: ", h("code", { title: b.prevHash }, short(b.prevHash, 8))),
        h("p", { class: "note" }, `Nonce: ${fmt(b.nonce)} · Hash: `, h("code", { title: s.hash }, short(s.hash, 8))),
        s.valid ? null : h("div", { class: "row" }, one, rest));
    });
    const reset = h("button", { type: "button", class: "ghost" }, "Reset rantai");
    reset.addEventListener("click", () => { chain = buildChain(initial).chain; spent = 0; draw(); });
    holder.replaceChildren(
      h("p", { class: firstBad < 0 ? "result ok" : "result bad" }, firstBad < 0 ? "Rantai valid. Coba ubah data salah satu blok (ketik lalu tekan Enter/pindah kolom)." : `Rantai rusak mulai dari blok ${firstBad}.`),
      h("div", { class: "chain" }, ...cards),
      h("p", {}, `Total percobaan hash yang sudah Anda keluarkan untuk memperbaiki: `, h("b", {}, fmt(spent)), ` (≈ ${fmt(2 ** CHAIN_ZERO_BITS)} per blok pada ${CHAIN_ZERO_BITS} bit)`),
      h("p", { class: "note" }, "Memperbaiki satu blok saja tidak cukup: hash-nya berubah sehingga blok berikutnya putus. Anda harus menambang ulang SEMUA blok sesudahnya, sementara jaringan jujur terus menambah blok baru. Di Bitcoin asli difficulty-nya jutaan kali lebih tinggi."),
      reset,
      behind("hash lengkap tiap blok", ...chain.flatMap((b, i) => [h("p", { class: "note" }, `Blok ${i}`), hex(hashOf(b))])),
    );
  };
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Visualisasi rantai blok" }, holder);
}
