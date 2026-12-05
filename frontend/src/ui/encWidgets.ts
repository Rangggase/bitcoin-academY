// Widget Modul 2 Mahir: penganalisis alamat/WIF (Base58Check, Bech32/Bech32m) dan demo passphrase BIP39.
// Hanya jaringan uji. Kunci/seed hanya di memori tab; tidak ada jaringan atau penyimpanan.
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { entropyToMnemonic } from "../core/bip39";
import { TESTNET, p2trAddress } from "../core/addresses";
import { p2wpkh } from "../core/address";
import { calc } from "../core/cryptoAsync";
import { SECP256K1, pointToCompressed } from "../core/ec";
import {
  BECH32_CHARSET, EncodingError, base58CheckDecode, base58CheckEncode, bech32Decode, bech32Encode, decodeSegwitAddress, wifDecode,
} from "../core/encoding";
import { behind, fill, h } from "./dom";

const hex = (s: string) => h("code", { class: "hex" }, s);
const row = (a: string, b: HTMLElement | string) => h("tr", {}, h("th", {}, a), h("td", {}, typeof b === "string" ? hex(b) : b));

function analyzeBase58(text: string): HTMLElement[] {
  const { payload, checksumHex } = base58CheckDecode(text);
  const v = payload[0];
  // Menolak jaringan utama: aplikasi ini hanya untuk jaringan uji.
  if (v === 0x00 || v === 0x05 || v === 0x80) {
    return [h("p", { class: "result bad" }, "Ditolak: awalan versi menunjukkan JARINGAN UTAMA (mainnet). Aplikasi ini hanya memproses jaringan uji. Checksum-nya sendiri valid, tetapi isinya tidak akan ditampilkan.")];
  }
  const rebuilt = base58CheckEncode(payload);
  if (v === 0xef) {
    const w = wifDecode(text);
    return [
      h("p", { class: "result ok" }, `WIF jaringan uji valid (${w.compressed ? "kunci publik terkompresi" : "tidak terkompresi"}).`),
      h("p", { class: "warn" }, "⚠️ Itu kunci PRIVAT. Jangan tempelkan WIF dari dompet yang pernah berisi dana nyata. Isi kunci tidak ditampilkan di sini."),
      h("table", { class: "kv" }, h("tbody", {}, row("Versi", "0xef = WIF testnet"), row("Panjang data", `${payload.length} byte: 1 versi + 32 kunci${w.compressed ? " + 1 penanda 0x01" : ""}`), row("Checksum (4 byte)", checksumHex))),
      behind("langkah Base58Check", ...b58steps(rebuilt, payload.length)),
    ];
  }
  const kind = v === 0x6f ? "P2PKH jaringan uji (awalan m/n)" : v === 0xc4 ? "P2SH jaringan uji (awalan 2)" : `versi 0x${v.toString(16)} (tidak dikenal)`;
  return [
    h("p", { class: "result ok" }, `Base58Check valid: ${kind}.`),
    h("table", { class: "kv" }, h("tbody", {}, row("Versi", `0x${v.toString(16).padStart(2, "0")}`), row("Hash (20 byte)", bytesToHex(payload.slice(1))), row("Checksum (4 byte)", checksumHex))),
    behind("langkah Base58Check", ...b58steps(rebuilt, payload.length)),
  ];
}

const b58steps = (t: ReturnType<typeof base58CheckEncode>, len: number): HTMLElement[] => [
  h("ol", {}, h("li", {}, `Data (${len} byte): versi + isi`), h("li", {}, "Checksum = 4 byte pertama dari SHA-256(SHA-256(data))"), h("li", {}, "Tempel checksum di belakang data, anggap semuanya satu bilangan besar"), h("li", {}, "Ubah ke basis 58 dengan pembagian berulang (alfabet tanpa 0, O, I, l)"), h("li", {}, `Tiap byte 0x00 di depan menjadi karakter “1” (di sini ${t.leadingZeroBytes})`)),
  h("p", { class: "note" }, "Bilangan besar (desimal):"), hex(t.numberDec), h("p", { class: "note" }, "Hasil:"), hex(t.encoded),
];

function analyzeBech32(text: string): HTMLElement[] {
  const raw = bech32Decode(text);
  if (raw.hrp === "bc") {
    return [h("p", { class: "result bad" }, "Ditolak: HRP “bc” adalah jaringan utama. Aplikasi ini hanya memproses jaringan uji (tb / bcrt).")];
  }
  const d = decodeSegwitAddress(text); // juga memeriksa varian dan panjang
  const type = d.version === 0 ? (d.programHex.length === 40 ? "P2WPKH (hash kunci publik 20 byte)" : "P2WSH (hash skrip 32 byte)") : d.version === 1 && d.programHex.length === 64 ? "P2TR / Taproot (kunci output 32 byte)" : `witness v${d.version} (program ${d.programHex.length / 2} byte)`;
  return [
    h("p", { class: "result ok" }, `Alamat SegWit valid: ${type}.`),
    h("table", { class: "kv" }, h("tbody", {},
      row("HRP", `${d.hrp} (${d.hrp === "tb" ? "testnet/signet" : d.hrp === "bcrt" ? "regtest" : "lain"})`),
      row("Varian checksum", `${d.variant}${d.version === 0 ? " (v0 wajib Bech32)" : " (v1+ wajib Bech32m)"}`),
      row("Versi witness", String(d.version)),
      row("Program", d.programHex),
      row("scriptPubKey", d.scriptPubKeyHex))),
    behind("langkah Bech32",
      h("ol", {}, h("li", {}, "Pisahkan HRP dan data pada karakter “1” terakhir"), h("li", {}, `Tiap karakter data → angka 0–31 lewat alfabet ${BECH32_CHARSET}`), h("li", {}, "6 angka terakhir = checksum (polinomial BCH atas HRP + data)"), h("li", {}, `Hasil polimod = ${d.variant === "bech32" ? "1 (Bech32)" : "0x2bc830a3 (Bech32m)"}`), h("li", {}, "Angka pertama = versi witness; sisanya diubah dari 5-bit ke 8-bit = program")),
      h("p", { class: "note" }, "Angka 5-bit (data tanpa checksum):"), hex(raw.data.join(" ")),
      h("p", { class: "note" }, "Mengapa Bech32m? Bech32 asli punya kelemahan: menyisipkan/menghapus huruf “q” sebelum karakter terakhir pada alamat tertentu lolos checksum. BIP350 mengganti konstanta checksum untuk witness v1+ (Taproot); v0 tetap Bech32.")),
  ];
}

export function encodingWidget(): HTMLElement {
  const input = h("input", { type: "text", id: "enc-in", autocomplete: "off", spellcheck: false, placeholder: "alamat atau WIF jaringan uji" }) as HTMLInputElement;
  const out = h("div", { "aria-live": "polite" });

  const analyze = () => {
    const t = input.value.trim();
    if (!t) { fill(out); return; }
    try {
      fill(out, ...(/^(tb|bcrt|bc)1/i.test(t) ? analyzeBech32(t) : analyzeBase58(t)));
    } catch (e) {
      if (e instanceof EncodingError) fill(out, h("p", { class: "result bad" }, `Tidak valid (${e.reason}): ${e.message}`));
      else fill(out, h("p", { class: "result bad" }, (e as Error).message));
    }
  };
  input.addEventListener("input", analyze);

  // Contoh dibuat saat runtime dari kunci publik kunci privat 1, yaitu 1·G = G (titik generator; tanpa perkalian titik,
  // jadi tidak memicu tabel prakomputasi secp256k1). Semuanya contoh jaringan uji.
  const G1 = pointToCompressed(SECP256K1.g!);
  const p2pkh = base58CheckEncode(Uint8Array.from([0x6f, ...hexToBytes("751e76e8199196d454941c45d1b3a323f1433bd6")])).encoded;
  const p2sh = "2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2";
  const segwit = p2wpkh(G1, "tb").address;
  const taproot = p2trAddress(G1, TESTNET).address;
  const wif = "cMahea7zqjxrtgAbB7LSGbcQUr1uX1ojuat9jZodMN87JcbXMTcA"; // kunci privat 1: contoh publik testnet
  const swapped = (() => { const d = bech32Decode(segwit); return bech32Encode("tb", d.data, "bech32m"); })();
  const samples: [string, string][] = [
    ["P2PKH (m/n)", p2pkh], ["P2SH (2…)", p2sh], ["P2WPKH (tb1q)", segwit], ["P2TR (tb1p)", taproot], ["WIF testnet", wif],
    ["Rusak: ganti 1 huruf", p2pkh.slice(0, -1) + (p2pkh.endsWith("a") ? "b" : "a")],
    ["Rusak: checksum v0 salah varian", swapped],
    ["Rusak: huruf campur", segwit.slice(0, 8).toUpperCase() + segwit.slice(8)],
    ["Rusak: karakter “0/O/I/l”", p2pkh.slice(0, -2) + "0O"],
    ["Ditolak: mainnet", "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"],
  ];
  const chips = samples.map(([n, v]) => {
    const b = h("button", { type: "button", class: "ghost" }, n);
    b.addEventListener("click", () => { input.value = v; analyze(); });
    return b;
  });
  return h("div", { class: "widget", role: "group", "aria-label": "Penganalisis alamat dan WIF" },
    h("p", { class: "banner-inline" }, "Latihan membaca encoding. Jangan menempelkan WIF atau seed dari dompet yang pernah berisi dana nyata. Alamat/kunci mainnet akan ditolak."),
    h("label", { for: "enc-in" }, "Alamat atau WIF jaringan uji", input),
    h("div", { class: "row" }, ...chips), out);
}

// ---------- Passphrase BIP39 ----------
export function passphraseWidget(): HTMLElement {
  const EXAMPLE = entropyToMnemonic(new Uint8Array(16)).mnemonic; // "abandon … about": mnemonic uji PUBLIK
  const inputs = ["", "rahasia", "Rahasia"].map((v, i) => h("input", { type: "text", id: `pp-${i}`, value: v, autocomplete: "off", spellcheck: false, placeholder: "kosong = tanpa passphrase" }) as HTMLInputElement);
  const out = h("div", { "aria-live": "polite" }, h("p", { class: "note" }, "Menghitung seed (PBKDF2, 2048 putaran)…"));
  // Seed (PBKDF2) dan turunan alamat dihitung di Worker kriptografi bersama (core/cryptoAsync, bagian 20 tahap 5); hasil
  // terakhir tiap kolom diingat agar mengetik di satu kolom tidak menghitung ulang dua kolom lain. Gambar hanya dari
  // permintaan terbaru.
  const last: ({ value: string; seedHex: string; addr: string } | null)[] = inputs.map(() => null);
  let gen = 0;
  const rowOf = async (i: number) => {
    const value = inputs[i].value;
    const hit = last[i];
    if (hit && hit.value === value) return hit;
    const { seedHex, addr } = await calc("passphraseRow", value);
    return (last[i] = { value, seedHex, addr });
  };
  const draw = async () => {
    const my = ++gen;
    const data = [];
    for (let i = 0; i < inputs.length; i++) {
      data.push(await rowOf(i));
      if (my !== gen) return;
    }
    const rows = data.map((d) => h("tr", {}, h("td", {}, d.value === "" ? h("i", {}, "(kosong)") : d.value), h("td", {}, h("code", {}, d.seedHex.slice(0, 16) + "…")), h("td", {}, hex(d.addr))));
    fill(out,
      h("div", { class: "table-scroll" }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, ...["Passphrase", "Seed (16 hex pertama)", "Alamat m/84'/1'/0'/0/0"].map((x) => h("th", {}, x)))), h("tbody", {}, ...rows))),
      h("p", { class: "note" }, "Mnemonic yang sama menghasilkan dompet yang sama sekali berbeda untuk tiap passphrase, termasuk perbedaan huruf besar-kecil (“rahasia” ≠ “Rahasia”). Tidak ada checksum untuk passphrase: passphrase yang salah tidak menghasilkan error, hanya dompet kosong yang lain."),
      behind("mengapa seed berubah", h("p", { class: "note" }, "seed = PBKDF2-HMAC-SHA512(mnemonic, salt = “mnemonic” + passphrase, 2048 putaran). Passphrase ikut ke salt, jadi seluruh pohon BIP32 berubah. Ini bukan enkripsi: tidak ada “dompet asli” yang dibuka."), h("p", { class: "note" }, "Manfaat: lapisan pertahanan kedua jika 12 kata bocor, dan dompet “umpan” (passphrase kosong atau bernilai kecil). Risiko: lupa passphrase = dana hilang permanen; tidak ada cara pemulihan.")),
    );
  };
  const drawSafe = () => draw().catch((e: Error) => fill(out, h("p", { class: "result bad" }, e.message)));
  for (const i of inputs) i.addEventListener("input", () => void drawSafe());
  void drawSafe();
  return h("div", { class: "widget", role: "group", "aria-label": "Demo passphrase BIP39" },
    h("p", { class: "banner-inline" }, "Memakai mnemonic uji PUBLIK “abandon … about” dan alamat jaringan uji. Jangan memasukkan passphrase sungguhan."),
    h("p", { class: "mnemonic" }, EXAMPLE),
    h("div", { class: "grid2" }, ...inputs.map((inp, i) => h("label", { for: `pp-${i}` }, `Passphrase ${i + 1}`, inp))), out);
}
