// Widget Modul 2 Pemula. Semua kunci/seed hanya hidup di closure widget ini (memori tab).
// Tidak ada jaringan, tidak ada penyimpanan, tidak ada log, tidak ada URL.
import { hexToBytes } from "@noble/hashes/utils.js";
import { checkMnemonic, generateEntropy } from "../core/bip39";
import { TEST_HRPS } from "../core/address";
import { type WalletTrace, walletFromEntropy } from "../core/wallet";
import { behind, h } from "./dom";

const HRP = TEST_HRPS[0]; // "tb": testnet/signet. Tidak ada pilihan mainnet di UI.
const hex = (s: string) => h("code", { class: "hex" }, s);

function step(n: number, title: string, summary: string, ...more: (Node | null)[]): HTMLElement {
  return h("li", { class: "step" }, h("h4", {}, `${n}. ${title}`), h("p", {}, summary), ...more);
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
  const priv = hex("•".repeat(16));
  let shown = false;
  const toggle = h("button", { type: "button", class: "ghost", "aria-pressed": "false" }, "Tampilkan kunci privat");
  const privBox = h("div", {}, priv);
  toggle.addEventListener("click", () => {
    shown = !shown;
    toggle.textContent = shown ? "Sembunyikan kunci privat" : "Tampilkan kunci privat";
    toggle.setAttribute("aria-pressed", String(shown));
    privBox.replaceChildren(shown ? h("div", {}, h("p", { class: "note" }, "Kunci privat (hex):"), hex(w.privateKeyHex), h("p", { class: "note" }, "WIF testnet:"), hex(w.wif)) : hex("•".repeat(16)));
  });

  return h(
    "ol",
    { class: "steps" },
    step(1, "Entropi", `Browser membuat ${w.mnemonic.entropyBits.length} bit acak (crypto.getRandomValues).`, behind("entropi", hex(w.mnemonic.entropyHex), h("p", { class: "note" }, "Biner: "), hex(w.mnemonic.entropyBits))),
    step(2, "Checksum", `SHA-256 dari entropi; ${w.mnemonic.checksumBits.length} bit pertamanya ditempel di belakang entropi.`, behind("checksum", hex(`checksum = ${w.mnemonic.checksumBits}`), h("p", { class: "note" }, `Total ${w.mnemonic.allBits.length} bit = ${w.mnemonic.groups.length} grup × 11 bit.`))),
    step(3, "Mnemonic (seed phrase)", "Tiap 11 bit menjadi indeks 0–2047 ke daftar 2048 kata BIP39.", h("p", { class: "mnemonic", "aria-label": "Seed phrase testnet" }, w.mnemonic.mnemonic), behind("grup bit dan indeks", bitsView(w.mnemonic))),
    step(4, "Seed 64 byte", passphrase ? "PBKDF2-HMAC-SHA512, 2048 putaran, dengan passphrase Anda (dompet berbeda total)." : "PBKDF2-HMAC-SHA512, 2048 putaran. Passphrase kosong.", behind("seed", hex(w.seed.seedHex), h("p", { class: "note" }, `Salt = "${w.seed.salt}"; iterasi = ${w.seed.iterations}.`))),
    step(5, "Kunci master", "HMAC-SHA512 dengan kunci “Bitcoin seed”: 32 byte pertama = kunci master, 32 byte sisanya = chain code.", behind("kunci master", hex(`I = ${w.master.iHex}`), hex(`chain code = ${w.master.chainHex}`))),
    step(6, `Kunci privat anak (${w.path})`, "Jalur BIP84 untuk jaringan uji (coin type 1). Detail derivasi dibahas di level Menengah.", h("div", { class: "secret" }, h("p", { class: "warn" }, "⚠️ Rahasia. Hanya kunci TESTNET; jangan dipakai di tempat lain."), toggle, privBox)),
    step(7, "Kunci publik → alamat", "Kunci publik (titik kurva secp256k1) → SHA-256 → RIPEMD-160 (hash160) → Bech32 dengan awalan “tb”.", h("p", { class: "address" }, h("b", {}, w.address.address)), behind("kunci publik dan hash", h("p", { class: "note" }, "Kunci publik terkompresi (33 byte):"), hex(w.address.pubkeyHex), h("p", { class: "note" }, "SHA-256(kunci publik):"), hex(w.address.sha256Hex), h("p", { class: "note" }, "RIPEMD-160 (hash160, 20 byte):"), hex(w.address.hash160Hex))),
  );
}

/** Alur dompet: entropi → … → alamat testnet. */
export function walletFlowWidget(): HTMLElement {
  const out = h("div", { "aria-live": "polite" });
  const pass = h("input", { type: "text", id: "w-pass", autocomplete: "off", spellcheck: false, placeholder: "kosong = tanpa passphrase" }) as HTMLInputElement;
  const entInput = h("input", { type: "text", id: "w-ent", autocomplete: "off", spellcheck: false, placeholder: "32 karakter hex, mis. 00000000000000000000000000000000" }) as HTMLInputElement;
  const err = h("p", { class: "result bad", role: "alert" });
  let current: Uint8Array | null = null;

  const draw = () => {
    err.textContent = "";
    if (!current) return;
    try {
      out.replaceChildren(renderWallet(walletFromEntropy(current, pass.value, HRP), pass.value));
    } catch (e) {
      err.textContent = (e as Error).message;
    }
  };
  const gen = h("button", { type: "button" }, "Buat dompet testnet baru");
  gen.addEventListener("click", () => { current = generateEntropy(16); draw(); });
  const clear = h("button", { type: "button", class: "ghost" }, "Hapus dari layar");
  clear.addEventListener("click", () => { current = null; entInput.value = ""; pass.value = ""; out.replaceChildren(); err.textContent = ""; });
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
