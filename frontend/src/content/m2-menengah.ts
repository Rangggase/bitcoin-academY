import type { LevelContent } from "./types";

export const m2Menengah: LevelContent = {
  module: "m2",
  level: "menengah",
  title: "Modul 2 · Menengah: dompet hierarkis (BIP32/44/49/84/86), xpub, dan watch-only",
  intro:
    "Di level Pemula satu seed menghasilkan satu alamat. Dompet sungguhan menurunkan ribuan alamat dari satu seed, memisahkan akun, dan bisa dipantau tanpa kunci privat. Di level ini Anda melihat cara kerjanya: pohon kunci BIP32, jalur BIP44/49/84/86 untuk jenis alamat berbeda, dan kunci publik extended (xpub) untuk dompet watch-only. Semua dihitung di browser; kunci tidak keluar dari tab ini.",
  sections: [
    {
      id: "hd",
      title: "1. Mengapa dompet hierarkis (HD)?",
      html: `
        <p><b>Analogi:</b> satu kunci induk membuka lemari arsip raksasa berisi laci bernomor. Setiap laci punya kunci sendiri yang bisa dibuat ulang kapan saja dari kunci induk.
        Anda cukup menyimpan kunci induk (12 kata), bukan ribuan kunci laci.</p>
        <p><b>Istilah teknis:</b> <i>HD wallet</i> (hierarchical deterministic, BIP32) menurunkan pohon kunci dari satu <i>seed</i>. Dua manfaat utama:
        (1) <b>pencadangan sekali</b>: seed memulihkan semua alamat, dan (2) <b>privasi</b>: tiap penerimaan memakai alamat baru, sehingga riwayat tidak mudah dikaitkan satu sama lain.
        Mengulang satu alamat berkali-kali bukan pelanggaran aturan, tetapi bocor privasi.</p>`,
      behindTheScenes: `<p>Tiap node pohon terdiri dari <b>kunci</b> (privat atau publik) dan <b>chain code</b> 32 byte. Chain code adalah “garam rahasia” tambahan sehingga mengetahui satu kunci anak tidak otomatis membuka saudaranya.
      Node dikenali dari kedalaman, sidik jari induk, dan indeks.</p>`,
    },
    {
      id: "bip32",
      title: "2. BIP32: cara kunci anak dibuat",
      html: `
        <p><b>Analogi:</b> mesin pencetak kunci. Masukkan (kunci induk + nomor laci) dan mesin mengeluarkan kunci laci itu. Mesin yang sama selalu memberi hasil yang sama.</p>
        <p><b>Istilah teknis:</b> anak ke-<i>i</i> dihitung dengan <code>HMAC-SHA512(chain code induk, data)</code>. Separuh kiri (IL) ditambahkan ke kunci induk (mod n), separuh kanan menjadi chain code anak.
        Ada dua jenis indeks:</p>
        <ul>
          <li><b>Normal</b> (0 … 2³¹−1): data = <i>kunci publik</i> induk ‖ indeks. Karena hanya butuh kunci publik, <b>xpub dapat menurunkan kunci publik anak</b>.</li>
          <li><b>Hardened</b> (ditulis <code>'</code>, ≥ 2³¹): data = <i>kunci privat</i> induk ‖ indeks. Tanpa kunci privat, anak tidak bisa dihitung. Ini memutus hubungan matematis ke atas.</li>
        </ul>
        <p>Pada bagian 4 Anda akan melihat mengapa perbedaan ini penting bagi keamanan.</p>`,
      behindTheScenes: `<p>Kebenaran diuji dengan vektor resmi BIP32 (vektor 1): xprv/xpub untuk <code>m</code>, <code>m/0'</code>, <code>m/0'/1</code>, <code>m/0'/1/2'</code>, termasuk bahwa derivasi <b>publik</b> dari xpub <code>m/0'</code> ke anak 1 menghasilkan xpub resmi <code>m/0'/1</code> tanpa kunci privat.</p>`,
    },
    {
      id: "jalur",
      title: "3. Jalur BIP43/44/49/84/86 dan jenis alamat",
      html: `
        <p><b>Analogi:</b> alamat gedung: negara / kota / jalan / nomor. Jalur derivasi adalah “alamat” sebuah kunci dalam pohon, dengan format baku agar dompet berbeda bisa membaca seed yang sama.</p>
        <p><b>Istilah teknis:</b> <code>m / purpose' / coin type' / account' / change / index</code></p>
        <ul>
          <li><b>purpose</b> memilih jenis alamat: 44 = P2PKH (legacy), 49 = P2SH-P2WPKH, 84 = P2WPKH (SegWit native), 86 = P2TR (Taproot).</li>
          <li><b>coin type</b> (SLIP-44): <code>1'</code> untuk semua jaringan uji. Aplikasi ini selalu memakai 1'.</li>
          <li><b>account</b>: pemisah dompet logis (hardened), mis. “pribadi” dan “bisnis”.</li>
          <li><b>change</b>: 0 = alamat penerimaan, 1 = alamat kembalian (output sisa).</li>
          <li><b>index</b>: alamat ke-n.</li>
        </ul>
        <p><b>Coba:</b> buat seed (atau pakai mnemonic contoh publik), ganti purpose, akun, dan rantai. Perhatikan awalan alamat tiap skema dan bahwa kunci ikut berubah ketika Anda mengganti jalur.</p>`,
      widget: "hd",
      behindTheScenes: `<p>Hasil dicocokkan dengan vektor resmi: BIP49 (jaringan uji: <code>2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2</code> untuk <code>m/49'/1'/0'/0/0</code>), BIP86 (empat alamat Taproot resmi), dan implementasi Python independen di bitcoin-lab untuk BIP44 dan BIP84 di jaringan uji.
      Alamat “bc1p…” hanya muncul di tes vektor resmi BIP86; UI selalu memakai jaringan uji.</p>
      <p>P2TR: kunci output Q = P + H<sub>TapTweak</sub>(P)·G, tanpa jalur skrip (BIP341/BIP86). Alamat memakai Bech32m (witness versi 1).</p>`,
    },
    {
      id: "xpub",
      title: "4. xpub dan dompet watch-only",
      html: `
        <p><b>Analogi:</b> memberi akuntan salinan buku besar yang bisa dibaca tetapi tidak bisa menandatangani cek. Ia bisa melihat semua penerimaan, tetapi tidak bisa memindahkan dana.</p>
        <p><b>Istilah teknis:</b> <i>xpub</i> (di jaringan uji: <code>tpub</code>, atau label SLIP-132 <code>upub</code>/<code>vpub</code>) adalah kunci publik + chain code pada tingkat <code>account'</code>.
        Dengan derivasi publik normal, siapa pun yang memegang xpub bisa menghitung <b>semua</b> alamat <code>…/0/i</code> dan <code>…/1/i</code>, tanpa kunci privat. Itulah dompet <i>watch-only</i>:
        server toko online bisa membuat alamat baru tiap pesanan, dan perangkat hardware tetap menyimpan kunci privat.</p>
        <p><b>Coba:</b> ambil xpub dari penjelajah, turunkan alamatnya, lalu coba dua eksperimen: minta anak hardened (ditolak), dan simulasi kebocoran (xpub + satu kunci privat anak membuka kunci privat akun).</p>`,
      widget: "watch",
      behindTheScenes: `<p>Rumus kebocoran: <code>kunci_induk = kunci_anak − IL (mod n)</code>. IL dihitung dari xpub, jadi satu kunci privat anak <b>normal</b> + xpub induk = kunci privat induk, lalu semua saudara. Anak hardened tidak punya kelemahan ini karena IL-nya bergantung pada kunci privat induk.
      Itu sebabnya <code>purpose'</code>, <code>coin'</code>, dan <code>account'</code> hardened, sedangkan <code>change</code> dan <code>index</code> normal agar xpub akun bisa memantau alamat.</p>`,
    },
    {
      id: "praktik",
      title: "5. Praktik baik dan risikonya",
      html: `
        <ul>
          <li><b>xpub itu privasi, bukan rahasia kunci.</b> Pemegangnya melihat semua alamat dan saldo akun. Bagikan seperti Anda membagikan seluruh riwayat keuangan.</li>
          <li><b>Jangan bagikan xpub bersama kunci privat anak.</b> Kombinasi itu membuka akun (bagian 4).</li>
          <li><b>Gap limit:</b> dompet memindai alamat ke depan sampai menemukan sejumlah alamat berurutan (umumnya 20) yang belum dipakai. Alamat yang terlalu jauh melewati celah itu bisa “tidak terlihat” saat pemulihan.</li>
          <li><b>Pisahkan jaringan.</b> Coin type 1' untuk jaringan uji, 0' untuk mainnet. Jangan menggabungkan keduanya, dan aplikasi ini menolak xpub mainnet.</li>
          <li><b>Jalur dan jenis alamat harus cocok.</b> Seed yang sama dengan purpose berbeda menghasilkan alamat yang sama sekali berbeda; dompet yang salah memilih skema akan tampak “kosong”.</li>
        </ul>`,
      behindTheScenes: `<p>Di level Expert Anda akan bertemu <i>output descriptor</i>, cara modern menuliskan skrip + kunci + jalur dalam satu teks yang bisa diimpor ke dompet, menggantikan kebutuhan menebak purpose dari awalan xpub.</p>`,
    },
  ],
  exercises: [
    { id: "e-beda", text: "Pakai mnemonic contoh publik. Catat alamat pertama untuk purpose 44, 49, 84, dan 86. Jelaskan mengapa keempatnya berbeda padahal seed-nya sama." },
    { id: "e-akun", text: "Ganti akun dari 0 ke 1 pada purpose 84. Apa yang berubah pada xpub tingkat akun dan alamat? Mengapa akun memakai derivasi hardened?" },
    { id: "e-watch", text: "Ambil xpub dari penjelajah, turunkan 5 alamat penerimaan di widget watch-only, dan pastikan sama dengan penjelajah. Lalu ganti rantai ke kembalian dan amati." },
    { id: "e-leak", text: "Jalankan eksperimen kebocoran. Jelaskan dengan kata-kata sendiri mengapa xpub + satu kunci privat anak normal berbahaya, dan mengapa anak hardened tidak punya masalah ini." },
  ],
  checklist: [
    { id: "c-hd", text: "Saya bisa menjelaskan keuntungan dompet HD dibanding menyimpan kunci acak satu per satu." },
    { id: "c-hard", text: "Saya bisa menjelaskan beda derivasi normal dan hardened, dan mengapa hardened dibutuhkan." },
    { id: "c-path", text: "Saya bisa menguraikan arti tiap lapisan jalur m/purpose'/coin'/account'/change/index." },
    { id: "c-types", text: "Saya bisa menyebut 4 jenis alamat (BIP44/49/84/86) beserta awalannya di jaringan uji." },
    { id: "c-xpub", text: "Saya bisa menjelaskan apa yang bisa dan tidak bisa dilakukan pemegang xpub, dan risikonya." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Apa keuntungan utama dompet HD (BIP32)?",
      options: [
        "Satu seed memulihkan semua kunci dan alamat, dan mudah membuat alamat baru tiap transaksi",
        "Transaksi menjadi lebih murah",
        "Kunci privat tidak perlu dirahasiakan",
        "Alamat tidak bisa dilacak sama sekali",
      ],
      answer: 0,
      why: "HD wallet menurunkan pohon kunci dari satu seed. Pencadangan cukup sekali, dan alamat baru per penerimaan membantu privasi (bukan menjamin anonimitas).",
    },
    {
      id: "q2",
      q: "Apa beda derivasi normal dan hardened?",
      options: [
        "Hardened lebih cepat",
        "Normal memakai kunci publik induk sebagai input HMAC; hardened memakai kunci privat induk",
        "Hardened hanya untuk jaringan uji",
        "Tidak ada bedanya",
      ],
      answer: 1,
      why: "Karena normal hanya butuh kunci publik, xpub bisa menurunkan anak normal. Hardened butuh kunci privat sehingga tidak bisa diturunkan dari xpub.",
    },
    {
      id: "q3",
      q: "Dalam jalur m/84'/1'/0'/0/5, angka 1' berarti…",
      options: ["Jumlah akun", "Coin type jaringan uji (SLIP-44)", "Indeks alamat", "Versi BIP"],
      answer: 1,
      why: "Coin type 1' dipakai untuk semua jaringan uji; mainnet Bitcoin memakai 0'.",
    },
    {
      id: "q4",
      q: "Purpose 86 menghasilkan alamat jenis apa?",
      options: ["P2PKH", "P2SH-P2WPKH", "P2WPKH", "P2TR (Taproot)"],
      answer: 3,
      why: "44 = P2PKH, 49 = P2SH-P2WPKH, 84 = P2WPKH, 86 = P2TR. Di jaringan uji P2TR berawalan tb1p.",
    },
    {
      id: "q5",
      q: "Segmen “change” bernilai 1 dipakai untuk…",
      options: ["Alamat penerimaan yang dibagikan", "Alamat kembalian internal", "Akun kedua", "Jaringan lain"],
      answer: 1,
      why: "0 = alamat penerimaan (eksternal), 1 = alamat kembalian (internal) tempat sisa dana dikembalikan setelah transaksi.",
    },
    {
      id: "q6",
      q: "Apa yang BISA dilakukan pemegang xpub tingkat akun?",
      options: [
        "Membelanjakan dana",
        "Melihat semua alamat dan menghitung alamat baru, tetapi tidak membelanjakan",
        "Memulihkan seed",
        "Tidak bisa melakukan apa pun",
      ],
      answer: 1,
      why: "xpub hanya berisi kunci publik dan chain code: cukup untuk menurunkan alamat (watch-only), tetapi tidak untuk membuat tanda tangan. Risikonya privasi.",
    },
    {
      id: "q7",
      q: "Mengapa berbahaya membagikan xpub bersama SATU kunci privat anak (normal)?",
      options: [
        "Karena xpub akan kedaluwarsa",
        "Karena kunci privat induk bisa dihitung: kunci_induk = kunci_anak − IL",
        "Karena alamat jadi tidak valid",
        "Karena jaringan menolak transaksinya",
      ],
      answer: 1,
      why: "IL bisa dihitung dari xpub. Dengan satu kunci anak normal, seluruh akun (dan semua saudara) terbuka. Karena itu level akun memakai hardened.",
    },
    {
      id: "q8",
      q: "Seed yang sama tetapi purpose berbeda (44 vs 84). Hasilnya?",
      options: [
        "Alamat yang sama",
        "Alamat sama tetapi format berbeda",
        "Kunci dan alamat yang sama sekali berbeda",
        "Seed berubah",
      ],
      answer: 2,
      why: "Purpose adalah bagian dari jalur derivasi, jadi menurunkan kunci berbeda. Dompet yang memilih skema salah akan tampak kosong.",
    },
  ],
  sources: [
    { label: "BIP32: Hierarchical Deterministic Wallets", url: "https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki" },
    { label: "BIP43: Purpose Field for Deterministic Wallets", url: "https://github.com/bitcoin/bips/blob/master/bip-0043.mediawiki" },
    { label: "BIP44: Multi-Account Hierarchy for Deterministic Wallets", url: "https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki" },
    { label: "BIP49: Derivation scheme for P2WPKH-nested-in-P2SH accounts", url: "https://github.com/bitcoin/bips/blob/master/bip-0049.mediawiki" },
    { label: "BIP84: Derivation scheme for P2WPKH accounts", url: "https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki" },
    { label: "BIP86: Key Derivation for Single Key P2TR Outputs", url: "https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki" },
    { label: "SLIP-0044: Registered coin types for BIP-0044", url: "https://github.com/satoshilabs/slips/blob/master/slip-0044.md" },
    { label: "SLIP-0132: Registered HD version bytes for BIP-0032", url: "https://github.com/satoshilabs/slips/blob/master/slip-0132.md" },
  ],
};
