import type { LevelContent } from "./types";

export const m2Pemula: LevelContent = {
  module: "m2",
  level: "pemula",
  title: "Modul 2 · Pemula: seed phrase, kunci, dan alamat",
  intro:
    "Dompet Bitcoin bukan tempat menyimpan koin. Dompet adalah penyimpan rahasia yang bisa membuktikan kepemilikan. Di level ini Anda membuat dompet jaringan uji dan melihat setiap langkahnya: entropi → checksum → mnemonic → seed → kunci → alamat. Semuanya dihitung di browser Anda; tidak ada yang dikirim ke server.",
  sections: [
    {
      id: "dompet",
      title: "1. Dompet = kunci, bukan koin",
      html: `
        <p><b>Analogi:</b> dompet Bitcoin seperti gantungan kunci. Koin tidak “berada di” gantungan itu; koin tercatat di blockchain. Gantungan kunci hanya
        membuktikan Anda berhak membuka brankas tertentu. Kehilangan gantungan kunci berarti kehilangan akses, walau brankasnya masih ada.</p>
        <p><b>Istilah teknis:</b> aplikasi dompet menyimpan <i>seed</i> (rahasia induk). Dari seed diturunkan banyak <i>kunci privat</i>, tiap kunci
        punya <i>kunci publik</i> dan <i>alamat</i>. Cukup mencadangkan seed (dalam bentuk 12 kata) untuk memulihkan semuanya.</p>`,
      behindTheScenes: `<p>Alurnya satu arah: entropi → mnemonic → seed → kunci privat → kunci publik → alamat. Tidak ada panah balik: alamat tidak bisa dipakai untuk menghitung kunci privat.</p>`,
    },
    {
      id: "entropi",
      title: "2. Entropi: sumber keacakan",
      html: `
        <p><b>Analogi:</b> melempar koin 128 kali dan mencatat hasilnya. Jika setiap lemparan benar-benar tak terduga, hasil akhirnya tidak mungkin ditebak siapa pun.</p>
        <p><b>Istilah teknis:</b> <i>entropi</i> adalah deretan bit acak. Untuk 12 kata dipakai 128 bit; ada 2<sup>128</sup> kemungkinan (≈ 3,4 × 10<sup>38</sup>),
        terlalu banyak untuk ditebak satu per satu. Browser menyediakan generator acak aman secara kriptografis (<code>crypto.getRandomValues</code>).
        Entropi yang <b>bisa ditebak</b> (misalnya angka yang Anda pilih sendiri, atau <code>Math.random()</code>) membuat dompet bisa dibobol.</p>`,
      behindTheScenes: `<p>Di widget bagian 4 Anda bisa mencoba mode eksperimen dengan entropi buatan sendiri, misalnya semua nol, lalu melihat bahwa hasilnya selalu sama untuk semua orang.</p>`,
    },
    {
      id: "mnemonic",
      title: "3. Mnemonic BIP39 dan checksum",
      html: `
        <p><b>Analogi:</b> 128 bit angka sulit disalin tanpa salah. Maka angka itu dipecah menjadi 12 potongan, tiap potongan diganti satu kata dari daftar baku.
        Di ujung ditambahkan “angka kontrol” seperti digit terakhir pada nomor kartu, agar salah ketik langsung ketahuan.</p>
        <p><b>Istilah teknis:</b> BIP39 menghitung <i>checksum</i> = bit-bit pertama dari SHA-256(entropi). Untuk 128 bit entropi, checksum 4 bit, sehingga total 132 bit = 12 grup × 11 bit.
        Tiap grup (0–2047) memilih satu kata dari daftar 2048 kata. Checksum <b>bukan</b> menambah keamanan; ia hanya mendeteksi salah ketik.</p>
        <p>Coba di <b>laboratorium mnemonic</b> di bawah: masukkan mnemonic yang salah dan baca penjelasan errornya. Salah itu boleh.</p>`,
      widget: "mnemonic-lab",
      behindTheScenes: `<p>Contoh: entropi 16 byte nol punya SHA-256 yang diawali <code>0x37</code> (<code>0011 0111…</code>), jadi checksum-nya <code>0011</code>. Grup ke-12 adalah 7 bit nol + <code>0011</code> = indeks 3 = kata “about”. Itu sebabnya mnemonic entropi nol berakhir dengan “about”, bukan “abandon”.</p>`,
    },
    {
      id: "alur",
      title: "4. Dari seed ke kunci ke alamat (praktik)",
      html: `
        <p>Sekarang jalankan seluruh alurnya. Tekan <b>Buat dompet testnet baru</b>, lalu buka tiap langkah dan panel “Lihat di balik layar”.</p>
        <ul>
          <li><b>Seed</b> = PBKDF2-HMAC-SHA512 atas mnemonic (2048 putaran). <i>Passphrase</i> opsional membuat dompet yang sama sekali berbeda.</li>
          <li><b>Kunci master</b> dan <b>kunci anak</b> diturunkan dengan BIP32. Jalur <code>m/84'/1'/0'/0/0</code> (BIP84, coin type 1 = jaringan uji) menghasilkan alamat SegWit.</li>
          <li><b>Alamat</b> berawalan <code>tb1q…</code>: hash160 dari kunci publik, dikodekan Bech32. “tb” menandakan jaringan uji.</li>
        </ul>`,
      widget: "wallet",
      behindTheScenes: `<p>Implementasi diuji dengan vektor resmi BIP39 (Trezor), BIP32 (vektor 1), dan BIP173, serta dibandingkan dengan implementasi Python independen di proyek bitcoin-lab untuk jalur BIP84 testnet.
      Kriptografi memakai pustaka teraudit <code>@noble</code>; logika BIP39/BIP32 ditulis sendiri agar prosesnya terlihat.</p>`,
    },
    {
      id: "aman",
      title: "5. Aturan keamanan",
      html: `
        <ul>
          <li><b>Seed = kunci semua dana.</b> Siapa pun yang punya 12 kata Anda mengendalikan dompetnya. Jangan difoto, diketik di situs, atau dikirim lewat chat.</li>
          <li><b>Jaringan uji saja di sini.</b> Seed dari aplikasi ini jangan pernah dipakai untuk dana nyata, dan seed dompet sungguhan jangan pernah dimasukkan ke aplikasi ini.</li>
          <li>Aplikasi ini menjaga kunci hanya di memori tab: tidak dikirim, tidak disimpan, tidak ada di URL. Menutup atau memuat ulang tab menghapusnya.</li>
          <li>Pencadangan sungguhan dilakukan offline (tulis di kertas). Pelajari ini sebagai kebiasaan, walau koin testnet tidak bernilai.</li>
        </ul>`,
      behindTheScenes: `<p>Aturan tegas aplikasi: modul kripto tidak memanggil <code>fetch</code>, tidak memakai <code>localStorage</code>, dan tidak ada endpoint backend yang menerima kunci. Hal ini dijaga oleh tes otomatis.</p>`,
    },
  ],
  exercises: [
    { id: "e-buat", text: "Buat dompet testnet baru, lalu tulis (di kertas, bukan di aplikasi) 12 kata dan alamatnya. Muat ulang halaman dan pastikan semuanya hilang dari layar." },
    { id: "e-nol", text: "Di mode eksperimen, pakai entropi 32 karakter nol. Bandingkan alamat yang Anda dapat dengan teman/catatan: mengapa selalu sama, dan mengapa itu berbahaya?" },
    { id: "e-salah", text: "Di laboratorium mnemonic, ganti satu kata pada mnemonic valid. Catat pesan error dan bit checksum yang diharapkan, lalu jelaskan mengapa error terdeteksi." },
    { id: "e-pass", text: "Buat dompet dengan passphrase kosong lalu dengan passphrase “rahasia” dari entropi yang sama (mode eksperimen). Bandingkan alamat dan jelaskan hasilnya." },
  ],
  checklist: [
    { id: "c-alur", text: "Saya bisa menyebut urutan: entropi, checksum, mnemonic, seed, kunci privat, kunci publik, alamat." },
    { id: "c-cs", text: "Saya bisa menjelaskan apa yang dilakukan checksum BIP39 dan apa yang tidak dilakukannya." },
    { id: "c-rand", text: "Saya bisa menjelaskan mengapa keacakan entropi sangat penting." },
    { id: "c-pass", text: "Saya bisa menjelaskan apa yang berubah ketika passphrase ditambahkan." },
    { id: "c-tb", text: "Saya bisa menjelaskan arti awalan “tb1q” dan mengapa hanya jaringan uji yang dipakai." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Apa urutan yang benar dalam pembuatan dompet BIP39/BIP32?",
      options: [
        "Alamat → kunci publik → kunci privat → mnemonic",
        "Entropi → mnemonic → seed → kunci privat → kunci publik → alamat",
        "Seed → entropi → alamat → kunci privat",
        "Kunci publik → seed → mnemonic → entropi",
      ],
      answer: 1,
      why: "Setiap langkah adalah fungsi satu arah; tidak ada jalan balik dari alamat ke kunci privat.",
    },
    {
      id: "q2",
      q: "Berapa bit entropi yang dipakai untuk mnemonic 12 kata, dan berapa bit checksum-nya?",
      options: ["128 bit dan 4 bit", "132 bit dan 12 bit", "256 bit dan 8 bit", "64 bit dan 4 bit"],
      answer: 0,
      why: "128 bit entropi + 4 bit checksum = 132 bit = 12 grup × 11 bit.",
    },
    {
      id: "q3",
      q: "Apa fungsi checksum pada mnemonic BIP39?",
      options: [
        "Menambah keamanan sehingga seed tak bisa ditebak",
        "Mendeteksi kesalahan penulisan atau salah urutan kata",
        "Menentukan jaringan (testnet atau mainnet)",
        "Mengenkripsi seed phrase",
      ],
      answer: 1,
      why: "Checksum hanya pemeriksa kesalahan. Keamanan berasal dari besarnya ruang kemungkinan entropi.",
    },
    {
      id: "q4",
      q: "Mengapa entropi yang diketik sendiri (misalnya semua angka nol) berbahaya?",
      options: [
        "Karena kuncinya terlalu panjang",
        "Karena siapa pun bisa menghitung ulang kunci yang sama",
        "Karena checksum menjadi salah",
        "Karena alamatnya tidak valid",
      ],
      answer: 1,
      why: "Prosesnya deterministik: entropi yang sama selalu menghasilkan dompet yang sama, jadi entropi yang bisa ditebak membuat dompet bisa diambil orang lain.",
    },
    {
      id: "q5",
      q: "Apa efek menambah passphrase BIP39?",
      options: [
        "Tidak ada; hanya mengganti nama dompet",
        "Menghasilkan seed dan dompet yang sama sekali berbeda",
        "Mempercepat pembuatan alamat",
        "Menambah jumlah kata menjadi 13",
      ],
      answer: 1,
      why: "Passphrase masuk ke salt PBKDF2, sehingga seed berbeda total. Lupa passphrase = tidak bisa memulihkan dompet itu.",
    },
    {
      id: "q6",
      q: "Alamat yang diawali “tb1q” menunjukkan apa?",
      options: [
        "Alamat mainnet SegWit",
        "Alamat jaringan uji (testnet/signet) bertipe P2WPKH",
        "Alamat P2PKH lama",
        "Alamat multisig",
      ],
      answer: 1,
      why: "“tb” adalah awalan Bech32 untuk jaringan uji; “q” menandai witness versi 0 dengan data 20 byte (hash kunci publik).",
    },
    {
      id: "q7",
      q: "Siapa yang boleh mengetahui seed phrase Anda?",
      options: ["Teman dekat", "Layanan dukungan dompet", "Tidak seorang pun selain Anda", "Siapa pun yang meminta lewat email"],
      answer: 2,
      why: "Seed phrase memberi kendali penuh. Tidak ada layanan sah yang memintanya.",
    },
    {
      id: "q8",
      q: "Di aplikasi ini, ke mana seed dan kunci privat dikirim?",
      options: ["Ke server backend untuk disimpan", "Ke explorer testnet", "Ke mana pun: tidak dikirim, hanya ada di memori tab", "Ke localStorage agar tidak hilang"],
      answer: 2,
      why: "Aturan keras aplikasi: kunci tidak keluar dari browser, tidak disimpan, dan tidak dicatat.",
    },
  ],
  sources: [
    { label: "BIP39: Mnemonic code for generating deterministic keys", url: "https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki" },
    { label: "BIP32: Hierarchical Deterministic Wallets", url: "https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki" },
    { label: "BIP84: Derivation scheme for P2WPKH", url: "https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki" },
    { label: "BIP173: Base32 address format for native v0-16 witness outputs", url: "https://github.com/bitcoin/bips/blob/master/bip-0173.mediawiki" },
    { label: "Mastering Bitcoin, bab Keys and Addresses", url: "https://github.com/bitcoinbook/bitcoinbook" },
  ],
};
