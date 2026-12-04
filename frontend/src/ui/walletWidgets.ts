// Widget Modul 2 Pemula. Semua kunci/seed hanya hidup di closure widget ini (memori tab).
// Tidak ada jaringan, tidak ada penyimpanan, tidak ada log, tidak ada URL.
import { hexToBytes } from "@noble/hashes/utils.js";
import { checkMnemonic, generateEntropy } from "../core/bip39";
import { TEST_HRPS } from "../core/address";
import { type WalletTrace, walletFromEntropy } from "../core/wallet";
import { secretField } from "../components/secretField";
import { statusBadge } from "../components/ui";
import { type PipeView, assertPublicView, pipeStages } from "../three/data/levelViews";
import type { Stage } from "../three/stage";
import { behind, fill, h } from "./dom";
import { onDispose } from "./lifecycle";

const HRP = TEST_HRPS[0]; // "tb": testnet/signet. Tidak ada pilihan mainnet di UI.
const hex = (s: string) => h("code", { class: "hex" }, s);

function step(n: number, title: string, summary: string, ...more: (Node | null)[]): HTMLElement {
  return h("li", { class: "step" }, h("h3", {}, `${n}. ${title}`), h("p", {}, summary), ...more);
}

/**
 * Panel "Lihat di balik layar" untuk nilai RAHASIA: isinya baru dibuat saat dibuka dan dihapus lagi saat ditutup,
 * sehingga rahasia tidak berada di DOM selama panel tertutup.
 */
function secretBehind(title: string, render: () => (Node | null)[]): HTMLElement {
  const body = h("div");
  const d = h("details", { class: "behind" }, h("summary", {}, `🔍 Lihat di balik layar: ${title} `, h("span", { class: "secret-warn" }, "· RAHASIA, HANYA TESTNET")), body) as HTMLDetailsElement;
  d.addEventListener("toggle", () => fill(body, ...(d.open ? render() : [])));
  return d;
}

function bitsView(t: WalletTrace["mnemonic"]): HTMLElement {
  const rows = t.groups.map((g, i) => {
    const last = i === t.groups.length - 1;
    const csLen = t.checksumBits.length;
    const ent = last ? g.slice(0, 11 - csLen) : g;
    const cs = last ? g.slice(11 - csLen) : "";
    return h("tr", {}, h("td", {}, String(i + 1)), h("td", {}, h("code", {}, ent), cs ? h("code", { class: "cs", title: "bit checksum" }, cs) : null), h("td", {}, String(t.indices[i])), h("td", {}, h("b", {}, t.words[i])));
  });
  return h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["#", "11 bit (checksum disorot)", "indeks", "kata"].map((x) => h("th", {}, x)))), h("tbody", {}, ...rows));
}

function renderWallet(w: WalletTrace, passphrase: string): HTMLElement {
  return h(
    "ol",
    { class: "steps" },
    step(1, "Entropi", `Browser membuat ${w.mnemonic.entropyBits.length} bit acak (crypto.getRandomValues).`, secretBehind("entropi", () => [hex(w.mnemonic.entropyHex), h("p", { class: "note" }, "Biner: "), hex(w.mnemonic.entropyBits)])),
    step(2, "Checksum", `SHA-256 dari entropi; ${w.mnemonic.checksumBits.length} bit pertamanya ditempel di belakang entropi.`, secretBehind("checksum", () => [hex(`checksum = ${w.mnemonic.checksumBits}`), h("p", { class: "note" }, `Total ${w.mnemonic.allBits.length} bit = ${w.mnemonic.groups.length} grup × 11 bit.`)])),
    step(3, "Mnemonic (seed phrase)", "Tiap 11 bit menjadi indeks 0–2047 ke daftar 2048 kata BIP39.", secretField({ label: `Seed phrase (${w.mnemonic.words.length} kata)`, kind: "seed", getSecret: () => w.mnemonic.mnemonic }), secretBehind("grup bit dan indeks", () => [bitsView(w.mnemonic)])),
    step(4, "Seed 64 byte", passphrase ? "PBKDF2-HMAC-SHA512, 2048 putaran, dengan passphrase Anda (dompet berbeda total)." : "PBKDF2-HMAC-SHA512, 2048 putaran. Passphrase kosong.", secretBehind("seed", () => [hex(w.seed.seedHex), h("p", { class: "note" }, `Salt = "${w.seed.salt}"; iterasi = ${w.seed.iterations}.`)])),
    step(5, "Kunci master", "HMAC-SHA512 dengan kunci “Bitcoin seed”: 32 byte pertama = kunci master, 32 byte sisanya = chain code.", secretBehind("kunci master", () => [hex(`I = ${w.master.iHex}`), hex(`chain code = ${w.master.chainHex}`)])),
    step(6, `Kunci privat anak (${w.path})`, "Jalur BIP84 untuk jaringan uji (coin type 1). Detail derivasi dibahas di level Menengah.",
      secretField({ label: "Kunci privat (hex)", kind: "key", getSecret: () => w.privateKeyHex }),
      secretField({ label: "Kunci privat (WIF testnet)", kind: "key", getSecret: () => w.wif })),
    step(7, "Kunci publik → alamat", "Kunci publik (titik kurva secp256k1) → SHA-256 → RIPEMD-160 (hash160) → Bech32 dengan awalan “tb”.", h("p", { class: "address" }, h("b", {}, w.address.address)), behind("kunci publik dan hash", h("p", { class: "note" }, "Kunci publik terkompresi (33 byte):"), hex(w.address.pubkeyHex), h("p", { class: "note" }, "SHA-256(kunci publik):"), hex(w.address.sha256Hex), h("p", { class: "note" }, "RIPEMD-160 (hash160, 20 byte):"), hex(w.address.hash160Hex))),
  );
}

// ---------- Sesi dompet bersama (widget Materi + visual 3D + zona Data di ruang level) ----------
export interface WalletSession {
  trace: WalletTrace | null;
  passphrase: string;
  set(t: WalletTrace | null, passphrase?: string): void;
  generate(): void;
  subscribe(f: () => void): () => void;
}
export function createWalletSession(): WalletSession {
  const subs = new Set<() => void>();
  const s: WalletSession = {
    trace: null,
    passphrase: "",
    set(t, passphrase = s.passphrase) { s.trace = t; s.passphrase = passphrase; for (const f of subs) f(); },
    generate() { s.set(walletFromEntropy(generateEntropy(16), s.passphrase, HRP)); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
  return s;
}
let activeSession: WalletSession | null = null;

/** Alur dompet: entropi → … → alamat testnet. */
export function walletFlowWidget(): HTMLElement {
  const session = activeSession;
  const out = h("div", { "aria-live": "polite" });
  const pass = h("input", { type: "text", id: "w-pass", autocomplete: "off", spellcheck: false, placeholder: "kosong = tanpa passphrase" }) as HTMLInputElement;
  const entInput = h("input", { type: "text", id: "w-ent", autocomplete: "off", spellcheck: false, placeholder: "32 karakter hex, mis. 00000000000000000000000000000000" }) as HTMLInputElement;
  const err = h("p", { class: "result bad", role: "alert" });
  let current: Uint8Array | null = null;

  const draw = () => {
    err.textContent = "";
    if (!current) return;
    try {
      const t = walletFromEntropy(current, pass.value, HRP);
      out.replaceChildren(renderWallet(t, pass.value));
      session?.set(t, pass.value);
    } catch (e) {
      err.textContent = (e as Error).message;
    }
  };
  const gen = h("button", { type: "button" }, "Buat dompet testnet baru");
  gen.addEventListener("click", () => { current = generateEntropy(16); draw(); });
  const clear = h("button", { type: "button", class: "ghost" }, "Hapus dari layar");
  clear.addEventListener("click", () => { current = null; entInput.value = ""; pass.value = ""; out.replaceChildren(); err.textContent = ""; session?.set(null, ""); });
  // Dompet yang dibuat dari zona Visual juga tampil di sini (satu dompet untuk seluruh ruang level).
  if (session) onDispose(session.subscribe(() => {
    const t = session.trace;
    if (!t) return;
    const curHex = current ? Array.from(current, (b) => b.toString(16).padStart(2, "0")).join("") : "";
    if (t.mnemonic.entropyHex === curHex) return;
    current = hexToBytes(t.mnemonic.entropyHex);
    out.replaceChildren(renderWallet(t, session.passphrase));
  }));
  if (session?.trace) {
    current = hexToBytes(session.trace.mnemonic.entropyHex);
    pass.value = session.passphrase;
    out.replaceChildren(renderWallet(session.trace, session.passphrase));
  }
  pass.addEventListener("input", draw);

  const useEnt = h("button", { type: "button", class: "ghost" }, "Pakai entropi ini");
  useEnt.addEventListener("click", () => {
    const v = entInput.value.trim();
    if (!/^([0-9a-fA-F]{2}){16,32}$/.test(v) || ![32, 40, 48, 56, 64].includes(v.length)) {
      err.textContent = "Entropi harus hex dengan panjang 32, 40, 48, 56, atau 64 karakter (16–32 byte).";
      return;
    }
    current = hexToBytes(v);
    draw();
  });

  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Alur dompet testnet" },
    h("p", { class: "banner-inline" }, "⚠️ HANYA JARINGAN UJI. Seed dan kunci di sini hanya ada di memori tab ini: tidak dikirim, tidak disimpan, tidak masuk URL. Jangan memakai seed dari dompet sungguhan."),
    h("label", { for: "w-pass" }, "Passphrase BIP39 (opsional)", pass),
    h("div", { class: "row" }, gen, clear),
    behind("mode eksperimen: entropi buatan sendiri", h("p", { class: "note" }, "Coba entropi yang mudah ditebak (misalnya semua nol) dan lihat bahwa dompetnya selalu sama. Itu sebabnya keacakan sangat penting: siapa pun bisa menghitung ulang kunci yang berasal dari entropi buruk."), h("label", { for: "w-ent" }, "Entropi (hex)", entInput), useEnt),
    err,
    out,
  );
}

const SAMPLES: Record<string, string> = {
  "Contoh valid": "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
  "Checksum rusak": "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon",
  "Jumlah kata salah": "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon",
  "Kata tidak dikenal": "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon bitcoinlab",
};

/** Laboratorium validasi mnemonic: salah itu boleh, lihat error yang dijelaskan. */
export function mnemonicLabWidget(): HTMLElement {
  const ta = h("textarea", { id: "lab-m", rows: "3", autocomplete: "off", spellcheck: false, "aria-describedby": "lab-warn" }) as HTMLTextAreaElement;
  const out = h("div", { "aria-live": "polite" });
  const check = () => {
    const r = checkMnemonic(ta.value);
    if (r.ok) {
      out.replaceChildren(h("p", { class: "result ok" }, `Valid: ${r.trace.words.length} kata, checksum ${r.trace.checksumBits} cocok.`), behind("grup bit", bitsView(r.trace)));
    } else {
      out.replaceChildren(h("p", { class: "result bad" }, r.message), ...(r.detail ? [h("p", { class: "note" }, `Bit checksum yang diharapkan: ${r.detail.expected} · yang ada di kata terakhir: ${r.detail.got}.`)] : []));
    }
  };
  ta.addEventListener("input", check);
  const chips = Object.entries(SAMPLES).map(([name, val]) => {
    const b = h("button", { type: "button", class: "ghost" }, name);
    b.addEventListener("click", () => { ta.value = val; check(); });
    return b;
  });
  return h(
    "div",
    { class: "widget", role: "group", "aria-label": "Laboratorium validasi mnemonic" },
    h("p", { id: "lab-warn", class: "banner-inline" }, "Latihan saja. Jangan menempelkan seed phrase dompet sungguhan di mana pun, termasuk di sini."),
    h("label", { for: "lab-m" }, "Mnemonic untuk diperiksa", ta),
    h("div", { class: "row" }, ...chips),
    out,
  );
}

// ---------- Visual Modul 2 Pemula: pipa entropi → alamat ----------
/** Tampilan untuk canvas: HANYA struktur dan SHA-256 kunci publik. Diperiksa assertPublicView sebelum dikirim. */
export function publicWalletView(t: WalletTrace | null, current: number): PipeView {
  const stages = pipeStages(t ? t.mnemonic.entropyBits.length : 128, t ? t.address.address.length : 42);
  const v: PipeView = { kind: "pipe", stages, current, hasWallet: !!t, publicGlyphHash: t ? t.address.sha256Hex : null };
  if (t) assertPublicView(v, [t.mnemonic.mnemonic, t.mnemonic.entropyHex, t.mnemonic.entropyBits, t.seed.seedHex, t.master.keyHex, t.master.chainHex, t.privateKeyHex, t.wif, ...t.mnemonic.words.filter((w) => w.length >= 8)]);
  return v;
}

/**
 * (Salinan dari modules/level/levelRoom.ts; berkas kunci ini tidak mengimpor modul tata letak.) Tempatkan banyak label sekaligus di dalam zona Visual. Urutan baca-lalu-tulis: posisi zona dan lebar label dibaca
 * SEKALI (satu layout), baru transform ditulis. Membaca layout di sela penulisan memicu layout berulang tiap label
 * (terukur ±300 ms per frame di halaman level yang panjang).
 */
function placeLabelsLocal(items: { el: HTMLElement; x: number; y: number; visible: boolean }[]): void {
  const zone = document.getElementById("lr-visual")?.getBoundingClientRect();
  const widths = items.map((it) => it.el.offsetWidth || 140);
  items.forEach((it, i) => {
    const inside = !!zone && it.visible && it.x > zone.left - 4 && it.x < zone.right + 4;
    if (it.el.hidden !== !inside) it.el.hidden = !inside;
    if (!inside || !zone) return;
    const w = widths[i];
    const cx = Math.max(zone.left + 6 + w / 2, Math.min(zone.right - 6 - w / 2, it.x));
    it.el.style.transform = `translate(${Math.round(cx)}px, ${Math.round(it.y)}px) translate(-50%, -100%)`;
  });
}

export interface M2VisualParts { controls: HTMLElement; fallback: HTMLElement; data: HTMLElement; labels: HTMLElement; description: string; dispose: () => void }

export function m2Visual(stage: Stage): M2VisualParts {
  const session = createWalletSession();
  activeSession = session;
  let current = 0;
  const stages = () => pipeStages(session.trace ? session.trace.mnemonic.entropyBits.length : 128);
  const gen = h("button", { type: "button", class: "btn primary" }, "Buat dompet testnet");
  gen.addEventListener("click", () => { current = 0; session.generate(); });
  const prev = h("button", { type: "button", class: "btn ghost" }, "← Tahap sebelumnya");
  const next = h("button", { type: "button", class: "btn ghost" }, "Tahap berikutnya →");
  prev.addEventListener("click", () => { current = Math.max(0, current - 1); render(); });
  next.addEventListener("click", () => { current = Math.min(stages().length - 1, current + 1); render(); });
  const where = h("p", { class: "note lr-status", "aria-live": "polite" });
  const controls = h("div", { class: "lr-controls panel" },
    h("p", { class: "secret-warn" }, "⚠ HANYA UNTUK TESTNET · kunci hanya di memori tab ini"),
    h("div", { class: "row" }, gen, prev, next), where);
  const data = h("div");
  const fallback = h("div", { class: "lr-fallback" });
  const labels = h("div", { class: "lr-labels", "aria-hidden": "true" });

  function valueFor(id: string): { secret: boolean; label: string; value: string } | null {
    const t = session.trace;
    if (!t) return null;
    switch (id) {
      case "entropi": return { secret: true, label: "Entropi (hex)", value: t.mnemonic.entropyHex };
      case "checksum": return { secret: true, label: "Bit checksum", value: t.mnemonic.checksumBits };
      case "mnemonic": return { secret: true, label: "Seed phrase", value: t.mnemonic.mnemonic };
      case "seed": return { secret: true, label: "Seed (hex, 64 byte)", value: t.seed.seedHex };
      case "master": return { secret: true, label: "Kunci master (hex)", value: t.master.keyHex };
      case "privat": return { secret: true, label: "Kunci privat anak (hex)", value: t.privateKeyHex };
      case "publik": return { secret: false, label: "Kunci publik (33 byte)", value: t.address.pubkeyHex };
      case "hash160": return { secret: false, label: "hash160 (20 byte)", value: t.address.hash160Hex };
      default: return { secret: false, label: "Alamat", value: t.address.address };
    }
  }

  const NS = "http://www.w3.org/2000/svg";
  function render() {
    const st = stages();
    stage.levelView("lv-m2-pemula", publicWalletView(session.trace, current));
    const s = st[current];
    prev.toggleAttribute("disabled", current === 0);
    next.toggleAttribute("disabled", current === st.length - 1);
    where.textContent = session.trace
      ? `Tahap ${current + 1} dari ${st.length}: ${s.label} (${s.size} ${s.unit})${s.secret ? " · RAHASIA" : " · publik"}`
      : "Belum ada dompet. Tekan “Buat dompet testnet”, atau buat di bagian 4 Materi.";
    const v = valueFor(s.id);
    fill(data,
      h("h2", { class: "lr-sub" }, `${current + 1}. ${s.label}`),
      statusBadge(s.secret ? "warn" : "info", s.secret ? "Rahasia" : "Publik"),
      h("p", { class: "note" }, `${s.size} ${s.unit}. ${s.secret ? "Di canvas hanya bentuk dan jumlah sel; nilainya hanya di sini, tertutup sampai Anda menekan Tampilkan." : "Nilai publik: aman dibagikan."}`),
      !v ? h("p", { class: "note" }, "Belum ada dompet.")
        : v.secret ? secretField({ label: v.label, kind: s.id === "mnemonic" ? "seed" : "key", getSecret: () => valueFor(s.id)?.value ?? "" })
        : h("div", {}, h("p", { class: "hud-label" }, v.label), h("code", { class: "hex" }, v.value)),
      h("table", { class: "lr-table grid", id: "m2v-stages" },
        h("thead", {}, h("tr", {}, ...["Tahap", "Ukuran", "Sifat"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, ...st.map((x, i) => h("tr", i === current ? { class: "on", "aria-current": "step" } : {},
          h("td", {}, `${i + 1}. ${x.label}`), h("td", { class: "mono" }, `${x.size} ${x.unit}`), h("td", {}, x.secret ? "rahasia" : "publik"))))));
    // Ilustrasi 2D: ruang-ruang pipa tanpa nilai.
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${st.length * 44 + 10} 70`);
    svg.setAttribute("class", "fallback-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Ilustrasi pipa ${st.length} tahap; tahap ${current + 1} disorot.`);
    st.forEach((x, i) => {
      const r = document.createElementNS(NS, "rect");
      for (const [k, val] of [["x", 8 + i * 44], ["y", 20], ["width", 32], ["height", 32], ["class", `fb-block${x.secret ? " fb-secret" : ""}${i === current ? " fb-new" : ""}`]] as const) r.setAttribute(k, String(val));
      svg.append(r);
    });
    fill(fallback, svg);
  }

  const tags = pipeStages().map(() => h("span", { class: "lr-tag" }));
  labels.append(...tags);
  let sig = "";
  stage.onAnchors((a) => {
    const st = stages();
    let nx = `${current}|${!!session.trace}|`;
    for (const [k, p] of a) nx += `${k}:${Math.round(p.x)},${Math.round(p.y)},${p.visible}|`;
    if (nx === sig) return;
    sig = nx;
    const items: { el: HTMLElement; x: number; y: number; visible: boolean }[] = [];
    st.forEach((x, i) => {
      if (!tags[i]) return;
      tags[i].textContent = `${x.label} · ${x.size} ${x.unit}${x.secret ? " · RAHASIA" : ""}`;
      tags[i].classList.toggle("secret", x.secret);
      tags[i].classList.toggle("on", i === current);
      const p = a.get(`stage:${i}`);
      items.push({ el: tags[i], x: p?.x ?? 0, y: p?.y ?? 0, visible: !!p?.visible && Math.abs(i - current) <= 1 });
    });
    placeLabelsLocal(items);
  });
  stage.onPick((key) => { if (key.startsWith("stage:")) { current = Number(key.slice(6)); render(); } });
  const unsub = session.subscribe(render);
  render();
  return {
    controls, fallback, data, labels,
    description: "Visual 3D: sembilan ruang kaca berderet dihubungkan pipa cahaya: entropi, checksum, mnemonic, seed, kunci master, kunci privat anak, kunci publik, hash160, dan alamat. Jumlah sel di tiap ruang sama dengan jumlah bit, kata, atau byte tahap itu; sel tidak menyandikan nilai apa pun. Ruang rahasia berbingkai kuning. Nilai ada di zona Data; yang rahasia tertutup sampai Anda menekan Tampilkan.",
    dispose: () => { unsub(); activeSession = null; },
  };
}
