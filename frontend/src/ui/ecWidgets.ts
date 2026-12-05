// Widget Modul 2 Mahir: kurva eliptik, ECDSA, dan nonce dipakai ulang. Kunci hanya di memori tab.
// Tidak ada jaringan, penyimpanan, log, atau URL.
// Perhitungan secp256k1 (k·G, tanda tangan, verifikasi, pemulihan nonce) berjalan di Worker kriptografi bersama
// (core/cryptoAsync → core/cryptoCalc); halaman hanya menggambar hasilnya. Kurva mainan mod 17 tetap dihitung di sini.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { calc, latest } from "../core/cryptoAsync";
import { type Curve, type Pt, SECP256K1, addPoints, curvePoints, fromBytes, mod, negate, onCurve, pointOrder } from "../core/ec";
import { behind, fill, h } from "./dom";

const N = SECP256K1.n!;
const hex = (s: string) => h("code", { class: "hex" }, s);
const hx = (n: bigint) => n.toString(16).padStart(64, "0");
const shortHex = (n: bigint) => `${hx(n).slice(0, 10)}…${hx(n).slice(-6)}`;
const fmtPt = (p: Pt) => (p === null ? "O (tak hingga)" : `(${p.x}, ${p.y})`);

// ---------- Kurva mainan + secp256k1 asli ----------
const TOY: Curve = { name: "mainan", p: 17n, b: 7n, g: { x: 1n, y: 5n } };

function toySvg(p: Pt, q: Pt, r: Pt): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const size = 17;
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `-1 -1 ${size + 1} ${size + 1}`);
  svg.setAttribute("class", "toysvg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Titik-titik kurva y² = x³ + 7 modulo 17 pada kisi 17 × 17");
  const add = (el: string, attrs: Record<string, string>, text?: string) => {
    const e = document.createElementNS(ns, el);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text) e.textContent = text;
    svg.appendChild(e);
  };
  const Y = (y: bigint | number) => size - 1 - Number(y);
  for (let i = 0; i < size; i++) {
    add("line", { x1: String(i), y1: "0", x2: String(i), y2: String(size - 1), class: "tgrid" });
    add("line", { x1: "0", y1: String(i), x2: String(size - 1), y2: String(i), class: "tgrid" });
  }
  for (const pt of curvePoints(TOY)) add("circle", { cx: String(pt.x), cy: String(Y(pt.y)), r: "0.22", class: "tpt" });
  const mark = (pt: Pt, cls: string, label: string) => {
    if (!pt) return;
    add("circle", { cx: String(pt.x), cy: String(Y(pt.y)), r: "0.45", class: cls });
    add("text", { x: String(Number(pt.x) + 0.55), y: String(Y(pt.y) - 0.4), class: "tlabel" }, label);
  };
  mark(p, "tp", "P");
  mark(q, "tq", "Q");
  mark(r, "tr", "R");
  return svg;
}

export function curveWidget(): HTMLElement {
  const pts = curvePoints(TOY);
  const opts = (sel: number): HTMLOptionElement[] => [h("option", { value: "O", ...(sel < 0 ? { selected: true } : {}) }, "O (tak hingga)"), ...pts.map((p, i) => h("option", { value: String(i), ...(i === sel ? { selected: true } : {}) }, `(${p.x}, ${p.y})`))];
  const selP = h("select", { id: "ec-p" }, ...opts(0)) as HTMLSelectElement;
  const selQ = h("select", { id: "ec-q" }, ...opts(3)) as HTMLSelectElement;
  const toyOut = h("div", { "aria-live": "polite" });
  const get = (s: HTMLSelectElement): Pt => (s.value === "O" ? null : pts[Number(s.value)]);

  const drawToy = () => {
    const P = get(selP);
    const Q = get(selQ);
    const step = addPoints(TOY, P, Q);
    const lines: string[] = [];
    if (P && Q && step.lambda !== undefined) {
      const num = step.kind === "double" ? `3·${P.x}²` : `(${Q.y} − ${P.y})`;
      const den = step.kind === "double" ? `2·${P.y}` : `(${Q.x} − ${P.x})`;
      lines.push(`λ = ${num} / ${den} (mod 17) = ${step.lambda}`);
      lines.push(`x₃ = λ² − x₁ − x₂ = ${step.result!.x}`);
      lines.push(`y₃ = λ·(x₁ − x₃) − y₁ = ${step.result!.y}`);
    }
    const order = pointOrder(TOY, TOY.g);
    const multiples: string[] = [];
    let acc: Pt = null;
    for (let k = 1; k <= order; k++) {
      acc = addPoints(TOY, acc, TOY.g).result;
      multiples.push(`${k}·G = ${fmtPt(acc)}`);
    }
    fill(toyOut,
      h("div", { class: "toywrap" }, toySvg(P, Q, step.result), h("div", {},
        h("p", { class: "result" }, `P + Q = R = ${fmtPt(step.result)}`),
        h("p", { class: "note" }, `${step.note}`),
        ...lines.map((l) => h("p", {}, h("code", {}, l))),
        h("p", { class: "note" }, `Titik di kurva? P: ${P === null || onCurve(TOY, P) ? "ya" : "tidak"}, R: ${onCurve(TOY, step.result) ? "ya" : "tidak"} (penjumlahan selalu menghasilkan titik di kurva: grup tertutup).`),
        h("p", { class: "note" }, `−P = ${fmtPt(negate(TOY, P))} (pantulan terhadap sumbu x). P + (−P) = O.`))),
      behind("kelipatan G pada kurva mainan", h("p", { class: "note" }, `G = (1, 5). Orde G = ${order}: setelah ${order}·G kita kembali ke O, dan siklus berulang. Pada secp256k1 siklusnya sepanjang n ≈ 1,16 × 10⁷⁷.`), h("ol", {}, ...multiples.map((m) => h("li", {}, h("code", {}, m))))),
    );
  };
  selP.addEventListener("change", drawToy);
  selQ.addEventListener("change", drawToy);

  // --- secp256k1 asli ---
  const kIn = h("input", { type: "text", id: "ec-k", value: "115792089237316195423570985008687907852837564279074904382605163141518161494336", autocomplete: "off", spellcheck: false }) as HTMLInputElement;
  const bigOut = h("div", { "aria-live": "polite" });
  const run = () => {
    let k: bigint;
    try {
      const t = kIn.value.trim();
      k = BigInt(t.startsWith("0x") || t.startsWith("0X") ? t : t.replace(/[^0-9]/g, ""));
    } catch { curveLatest.cancel(); bigOut.removeAttribute("aria-busy"); fill(bigOut, h("p", { class: "result bad" }, "Masukkan bilangan bulat (desimal atau 0x…).")); return; }
    if (k < 1n || k >= N) { curveLatest.cancel(); bigOut.removeAttribute("aria-busy"); fill(bigOut, h("p", { class: "result bad" }, `k harus di rentang 1 … n−1 (n = ${shortHex(N)}). k = n menghasilkan titik di tak hingga, sebab n·G = O.`)); return; }
    bigOut.setAttribute("aria-busy", "true");
    curveLatest(calc("curveRun", k)).then((c) => { bigOut.removeAttribute("aria-busy"); showBig(c); }, (e: Error) => { bigOut.removeAttribute("aria-busy"); fill(bigOut, h("p", { class: "result bad" }, e.message)); });
  };
  const curveLatest = latest();
  const showBig = ({ point, steps, ms, mine, ref }: Awaited<ReturnType<typeof calc<"curveRun">>>) => {
    const adds = steps.filter((s) => s.bit === 1).length;
    const show = steps.length > 8 ? [...steps.slice(0, 5), null, ...steps.slice(-2)] : steps;
    fill(bigOut,
      h("p", { class: "result" }, `Kunci publik Q = k·G dihitung dalam ${steps.length} langkah gandakan dan ${adds} langkah tambah (${ms.toFixed(0)} ms).`),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", {}, "x"), h("td", {}, hex(hx(point.x)))),
        h("tr", {}, h("th", {}, "y"), h("td", {}, hex(hx(point.y)))),
        h("tr", {}, h("th", {}, "Terkompresi (33 byte)"), h("td", {}, hex(mine))))),
      h("p", { class: mine === ref ? "result ok" : "result bad" }, mine === ref ? "✔ Sama dengan hasil pustaka @noble/curves." : "✘ Berbeda dari pustaka (bug!)."),
      behind("langkah double-and-add",
        h("p", { class: "note" }, "Baca bit k dari kiri: tiap bit = gandakan akumulator; bila bit = 1, tambahkan G. Dengan cara ini 256 bit hanya butuh ≈ 256 + 128 operasi titik, bukan 2²⁵⁶ penjumlahan. Tetapi kebalikannya (mencari k dari Q) tidak punya jalan pintas: itu masalah logaritma diskret."),
        h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Langkah", "Bit", "Operasi", "x akumulator"].map((x) => h("th", {}, x)))), h("tbody", {}, ...show.map((s, i) => s === null ? h("tr", {}, h("td", { colspan: "4" }, `… (${steps.length - 7} langkah disembunyikan) …`)) : h("tr", {}, h("td", {}, String(i < 5 ? i + 1 : steps.length - (show.length - 1 - i))), h("td", {}, String(s.bit)), h("td", {}, s.op), h("td", {}, h("code", {}, s.accX !== null ? shortHex(s.accX) : "O"))))))),
    );
  };
  const go = h("button", { type: "button" }, "Hitung k·G");
  go.addEventListener("click", run);
  const rnd = h("button", { type: "button", class: "ghost" }, "k acak");
  rnd.addEventListener("click", () => { kIn.value = fromBytes(secp256k1.utils.randomSecretKey()).toString(); run(); });
  const small = h("button", { type: "button", class: "ghost" }, "k = 2");
  small.addEventListener("click", () => { kIn.value = "2"; run(); });
  drawToy();

  return h("div", { class: "widget", role: "group", "aria-label": "Kurva eliptik" },
    h("h3", {}, "A. Kurva mainan: y² = x³ + 7 (mod 17)"),
    h("p", { class: "note" }, "Kurva yang sama dengan Bitcoin tetapi atas bidang kecil sehingga bisa digambar. Pilih dua titik dan lihat P + Q."),
    h("div", { class: "grid2" }, h("label", { for: "ec-p" }, "Titik P", selP), h("label", { for: "ec-q" }, "Titik Q", selQ)),
    toyOut,
    h("h3", {}, "B. secp256k1 sungguhan: Q = k·G"),
    h("label", { for: "ec-k" }, "Skalar k (desimal atau 0x…, 1 … n−1)", kIn),
    h("div", { class: "row" }, go, rnd, small),
    h("p", { class: "note" }, `Parameter: p = ${shortHex(SECP256K1.p)}, n = ${shortHex(N)}, G = (${shortHex(SECP256K1.g!.x)}, ${shortHex(SECP256K1.g!.y)}). Nilai awal k = n−1 menghasilkan −G (x sama dengan G, y dipantulkan).`),
    bigOut);
}

// ---------- ECDSA langkah demi langkah ----------
export function ecdsaWidget(): HTMLElement {
  let d = fromBytes(secp256k1.utils.randomSecretKey());
  const msg = h("input", { type: "text", id: "dsa-msg", value: "bayar 0,01 tBTC ke tb1q…", autocomplete: "off" }) as HTMLInputElement;
  const nonceMode = h("select", { id: "dsa-mode" }, h("option", { value: "rfc" }, "RFC 6979 (deterministik, aman)"), h("option", { value: "manual" }, "k manual (eksperimen)")) as HTMLSelectElement;
  const kIn = h("input", { type: "text", id: "dsa-k", value: "12345", autocomplete: "off", disabled: true }) as HTMLInputElement;
  const tamper = h("select", { id: "dsa-tamper" }, h("option", { value: "none" }, "Verifikasi apa adanya"), h("option", { value: "msg" }, "Ubah pesan sebelum verifikasi"), h("option", { value: "s" }, "Ubah 1 bit pada s"), h("option", { value: "key" }, "Pakai kunci publik orang lain")) as HTMLSelectElement;
  const out = h("div", { "aria-live": "polite" });
  const err = h("p", { class: "result bad", role: "alert" });
  let showKey = false;
  const dsaLatest = latest();

  const draw = () => {
    kIn.disabled = nonceMode.value !== "manual";
    let k: bigint | undefined;
    try { if (nonceMode.value === "manual") k = BigInt(kIn.value.trim() || "1"); } catch (e) { dsaLatest.cancel(); out.removeAttribute("aria-busy"); err.textContent = (e as Error).message; return; }
    const mode = nonceMode.value === "manual" ? "manual" : "rfc";
    const tv = tamper.value as "none" | "msg" | "s" | "key";
    out.setAttribute("aria-busy", "true");
    dsaLatest(calc("ecdsaRun", { d, msg: msg.value, mode, k, tamper: tv })).then((r) => {
      out.removeAttribute("aria-busy");
      err.textContent = "";
      const { z, k, v, noble } = r;
      const t = r;
      const toggle = h("button", { type: "button", class: "ghost" }, showKey ? "Sembunyikan kunci privat" : "Tampilkan kunci privat");
      toggle.addEventListener("click", () => { showKey = !showKey; draw(); });
      const newKey = h("button", { type: "button", class: "ghost" }, "Kunci baru");
      newKey.addEventListener("click", () => { d = fromBytes(secp256k1.utils.randomSecretKey()); draw(); });
      const der = t.der;
      fill(out,
        h("div", { class: "row" }, newKey, toggle),
        h("p", { class: "banner-inline" }, "Kunci demo ini hanya ada di memori tab dan hanya untuk latihan jaringan uji."),
        showKey ? hex(hx(d)) : null,
        h("h3", {}, "Penandatanganan"),
        h("ol", { class: "steps" },
          step("1. Hash pesan", "z = SHA-256(SHA-256(pesan)). (Pada transaksi, yang di-hash adalah sighash, bukan teks bebas.)", hex(hx(z))),
          step("2. Nonce k", mode === "rfc" ? "k dihitung deterministik dari kunci privat dan z (RFC 6979): pesan sama → k sama, pesan beda → k beda." : "k dipilih manual. Jangan pernah memakai k yang sama dua kali (lihat demo berikutnya).", hex(hx(k))),
          step("3. Titik R dan r", "R = k·G, lalu r = x(R) mod n.", hex(`R = (${shortHex(t.R.x)}, ${shortHex(t.R.y)})`), hex(`r = ${hx(t.r)}`)),
          step("4. s", `s = k⁻¹·(z + r·d) mod n.${t.lowSApplied ? " Karena s > n/2, dipakai n − s (aturan low-S Bitcoin; kedua nilai sama-sama valid secara matematis, tetapi hanya satu yang standar)." : " s sudah ≤ n/2 (low-S)."}`, hex(`s = ${hx(t.s)}`)),
          step("5. Tanda tangan (DER)", "Pasangan (r, s) dikodekan DER; pada transaksi ditambah 1 byte tipe sighash.", hex(der))),
        h("h3", {}, "Verifikasi (hanya memakai kunci publik)"),
        h("label", { for: "dsa-tamper" }, "Skenario", tamper),
        h("ol", { class: "steps" },
          step("1. w", "w = s⁻¹ mod n", hex(v.w !== undefined ? hx(v.w) : "-")),
          step("2. u₁ dan u₂", "u₁ = z·w, u₂ = r·w (mod n)", hex(v.u1 !== undefined ? `u1 = ${shortHex(v.u1)}` : "-"), hex(v.u2 !== undefined ? `u2 = ${shortHex(v.u2)}` : "-")),
          step("3. Titik hasil", "X = u₁·G + u₂·Q", hex(v.point ? `(${shortHex(v.point.x)}, ${shortHex(v.point.y)})` : "-")),
          step("4. Bandingkan", "Tanda tangan sah jika x(X) mod n = r.", hex(v.point ? `x(X) mod n = ${shortHex(mod(v.point.x, N))}` : "-"), hex(`r = ${shortHex(t.r)}`))),
        h("p", { class: v.ok ? "result ok" : "result bad" }, v.ok ? "✔ Tanda tangan VALID." : `✘ Tanda tangan TIDAK valid. ${v.reason ?? ""}`),
        tv === "none" ? h("p", { class: noble ? "result ok" : "result bad" }, noble ? "✔ Pustaka @noble/curves juga menerimanya." : "✘ Ditolak pustaka (bug!).") : null,
        h("p", { class: "note" }, "Mengapa ini membuktikan kepemilikan tanpa membuka d? Karena X = (z·s⁻¹)G + (r·s⁻¹)(dG) = k·G hanya jika s dihitung dengan d yang benar; verifikator tidak pernah melihat d atau k."),
      );
    }, (e: Error) => { out.removeAttribute("aria-busy"); err.textContent = e.message; });
  };
  for (const c of [msg, nonceMode, kIn, tamper]) c.addEventListener("input", draw);
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "ECDSA langkah demi langkah" },
    h("div", { class: "grid2" }, h("label", { for: "dsa-msg" }, "Pesan", msg), h("label", { for: "dsa-mode" }, "Pemilihan nonce", nonceMode)),
    h("label", { for: "dsa-k" }, "k manual (desimal atau 0x…)", kIn), err, out);
}

function step(title: string, summary: string, ...more: HTMLElement[]): HTMLElement {
  return h("li", { class: "step" }, h("h3", {}, title), h("p", {}, summary), ...more);
}

// ---------- Nonce dipakai ulang ----------
export function nonceWidget(): HTMLElement {
  let d = fromBytes(secp256k1.utils.randomSecretKey());
  const m1 = h("input", { type: "text", id: "nr-m1", value: "kirim 1 tBTC ke Bob", autocomplete: "off" }) as HTMLInputElement;
  const m2 = h("input", { type: "text", id: "nr-m2", value: "kirim 2 tBTC ke Mallory", autocomplete: "off" }) as HTMLInputElement;
  const mode = h("select", { id: "nr-mode" }, h("option", { value: "reuse" }, "Dompet ceroboh: k SAMA untuk dua pesan"), h("option", { value: "rfc" }, "Dompet benar: RFC 6979 (k beda per pesan)")) as HTMLSelectElement;
  const out = h("div", { "aria-live": "polite" });

  const nrLatest = latest();
  const draw = () => {
    out.setAttribute("aria-busy", "true");
    nrLatest(calc("nonceRun", d, m1.value, m2.value, mode.value === "rfc" ? "rfc" : "reuse")).then((r) => { out.removeAttribute("aria-busy"); show(r); }, (e: Error) => { out.removeAttribute("aria-busy"); fill(out, h("p", { class: "result bad" }, e.message)); });
  };
  const show = ({ a, b, rec }: Awaited<ReturnType<typeof calc<"nonceRun">>>) => {
    const newKey = h("button", { type: "button", class: "ghost" }, "Kunci baru");
    newKey.addEventListener("click", () => { d = fromBytes(secp256k1.utils.randomSecretKey()); draw(); });
    fill(out,
      h("div", { class: "row" }, newKey),
      h("table", { class: "kv" }, h("tbody", {},
        h("tr", {}, h("th", {}, "Tanda tangan 1"), h("td", {}, hex(`r = ${shortHex(a.r)}\ns = ${shortHex(a.s)}`))),
        h("tr", {}, h("th", {}, "Tanda tangan 2"), h("td", {}, hex(`r = ${shortHex(b.r)}\ns = ${shortHex(b.s)}`))))),
      h("p", { class: a.r === b.r ? "result bad" : "result ok" }, a.r === b.r ? "r SAMA pada dua tanda tangan: itu tanda nonce dipakai ulang. Siapa pun yang melihat keduanya (publik di blockchain) bisa menghitung kunci privat." : "r berbeda: nonce berbeda, tidak ada kebocoran dari pasangan ini."),
      rec
        ? h("div", {},
            h("p", { class: "result bad" }, rec.same ? "Serangan BERHASIL: kunci privat pulih dari dua tanda tangan dan kunci publik saja." : "Pulih tetapi berbeda (bug)."),
            behind("langkah serangan", h("ol", {}, h("li", {}, "s₁ − s₂ = k⁻¹·(z₁ − z₂) → k = (z₁ − z₂)/(s₁ − s₂) mod n."), h("li", {}, "s₁ = k⁻¹(z₁ + r·d) → d = (s₁·k − z₁)/r mod n."), h("li", {}, "Karena normalisasi low-S bisa membalik tanda s, keempat kombinasi tanda dicoba dan dipilih yang cocok dengan kunci publik.")), h("p", { class: "note" }, "k yang dipulihkan:"), hex(hx(rec.k)), h("p", { class: "note" }, "Kunci privat pulih sama dengan kunci asli (tidak ditampilkan di sini)."), h("p", { class: "note" }, "Kasus nyata: kunci penandatanganan konsol game dan beberapa dompet Android lama bocor karena nonce tetap/acak lemah. Dompet yang benar memakai RFC 6979 atau pustaka yang teraudit.")))
        : h("p", { class: "result ok" }, "Serangan gagal: tidak ada hubungan aljabar yang bisa dimanfaatkan dari dua nonce yang berbeda."),
    );
  };
  for (const c of [m1, m2, mode]) c.addEventListener("input", draw);
  draw();
  return h("div", { class: "widget", role: "group", "aria-label": "Demo nonce dipakai ulang" },
    h("p", { class: "banner-inline" }, "Demo serangan terhadap kunci buatan sendiri di memori tab (jaringan uji, tanpa dana). Tujuannya memahami mengapa nonce tidak boleh berulang."),
    h("div", { class: "grid2" }, h("label", { for: "nr-m1" }, "Pesan 1", m1), h("label", { for: "nr-m2" }, "Pesan 2", m2)),
    h("label", { for: "nr-mode" }, "Cara dompet memilih nonce", mode), out);
}
