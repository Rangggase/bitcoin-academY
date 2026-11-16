import type { LevelContent } from "./types";

export const m2Mahir: LevelContent = {
  module: "m2",
  level: "mahir",
  title: "Modul 2 · Mahir: kurva secp256k1, ECDSA, nonce, dan encoding alamat",
  intro:
    "Di level ini Anda membuka matematika di balik kunci dan tanda tangan: penjumlahan titik pada kurva, perkalian skalar, ECDSA langkah demi langkah, bahaya nonce yang dipakai ulang, serta cara Base58Check, WIF, Bech32, dan Bech32m mengodekan alamat. Semua dihitung dengan implementasi BigInt buatan sendiri yang dibandingkan dengan pustaka teraudit dan vektor resmi BIP. Kunci demo hanya ada di memori tab dan hanya untuk latihan jaringan uji.",
  sections: [
    {
      id: "kurva",
      title: "1. Kurva eliptik: penjumlahan titik dan perkalian skalar",
      html: `
        <p><b>Analogi:</b> sebuah “kalkulator satu arah”. Menjumlahkan titik di kurva itu mudah (tarik garis, cari perpotongan, pantulkan). Mengulanginya <i>k</i> kali pun cepat. Tetapi, diberi hasilnya, menemukan <i>k</i> praktisnya mustahil.</p>
        <p><b>Istilah teknis:</b> Bitcoin memakai kurva <code>secp256k1</code>: <code>y² = x³ + 7</code> atas bilangan modulo <i>p</i> (prima 256-bit). Titik-titiknya membentuk <i>grup</i>: ada titik identitas <b>O</b> (tak hingga),
        setiap titik punya invers (−P), dan penjumlahan tertutup serta asosiatif. Titik dasar <b>G</b> berorde <i>n</i> (n·G = O). Kunci publik adalah <code>Q = k·G</code>.</p>
        <p>Perkalian skalar memakai <i>double-and-add</i>: baca bit <i>k</i>, gandakan, dan tambahkan G bila bit = 1: sekitar 384 operasi untuk 256 bit. Kebalikannya (mencari <i>k</i> dari Q) disebut masalah logaritma diskret dan tidak punya jalan pintas yang efisien.</p>
        <p><b>Coba:</b> di kurva mainan (mod 17) pilih dua titik dan lihat rumus λ; lalu hitung <i>k·G</i> pada secp256k1 asli dan bandingkan dengan pustaka.</p>`,
      widget: "curve",
      behindTheScenes: `<p>Rumus: untuk P ≠ Q, λ = (y₂ − y₁)/(x₂ − x₁); untuk P = Q (menggandakan), λ = 3x²/2y (karena a = 0). Lalu x₃ = λ² − x₁ − x₂ dan y₃ = λ(x₁ − x₃) − y₁, semuanya mod p. “Pembagian” berarti kali invers modular (algoritma Euclid yang diperluas).
      Implementasi di sini tidak konstan-waktu dan tidak untuk dana nyata; pustaka produksi memakai koordinat Jacobian dan perlindungan side-channel. Mengapa secp256k1? Konstanta sederhana (a = 0, b = 7) tanpa parameter “misterius”, dan efisien dihitung.</p>`,
    },
    {
      id: "ecdsa",
      title: "2. ECDSA langkah demi langkah",
      html: `
        <p><b>Analogi:</b> segel yang hanya bisa dibuat pemegang cap rahasia, tetapi siapa pun bisa memeriksanya dengan cetakan publik. Pemeriksa tidak pernah melihat cap rahasia.</p>
        <p><b>Istilah teknis:</b> tanda tangan atas hash <i>z</i> dengan kunci privat <i>d</i> dan nonce acak <i>k</i>:
        <code>R = k·G</code>, <code>r = x(R) mod n</code>, <code>s = k⁻¹(z + r·d) mod n</code>. Hasilnya pasangan (r, s). Verifikasi hanya memakai kunci publik Q:
        <code>w = s⁻¹</code>, <code>u₁ = z·w</code>, <code>u₂ = r·w</code>, <code>X = u₁·G + u₂·Q</code>, sah jika <code>x(X) mod n = r</code>.
        Bitcoin menormalkan <i>s</i> ke bentuk “low-S” (≤ n/2) dan mengodekan (r, s) dalam DER.</p>
        <p><b>Coba:</b> tandatangani pesan, lalu verifikasi dengan skenario berbeda: pesan diubah, satu bit s diubah, atau kunci publik orang lain. Pilih juga nonce manual.</p>`,
      widget: "ecdsa",
      behindTheScenes: `<p>Hasil dibandingkan dengan <code>@noble/curves</code>: dengan nonce RFC 6979, tanda tangan DER kita <b>identik byte-per-byte</b> dengan pustaka, dan tanda tangan masing-masing diterima oleh yang lain.
      Karena (r, s) dan (r, n−s) sama-sama lolos verifikasi, transaksi dulu bisa “dimutasi” oleh pihak ketiga (malleability); aturan low-S menutup salah satu celahnya. Pada transaksi nyata yang di-hash adalah sighash (BIP143/341), dibahas di Modul 3.</p>`,
    },
    {
      id: "nonce",
      title: "3. Bahaya nonce yang dipakai ulang",
      html: `
        <p><b>Analogi:</b> memakai satu pita tinta rahasia yang sama untuk dua dokumen. Dengan membandingkan keduanya, orang bisa menghitung ulang rahasia di balik pita itu.</p>
        <p><b>Istilah teknis:</b> jika dua tanda tangan memakai <i>k</i> yang sama, nilai <i>r</i> keduanya sama, dan <code>k = (z₁ − z₂)/(s₁ − s₂)</code>, lalu <code>d = (s₁·k − z₁)/r</code>. Kunci privat bocor hanya dari data publik (dua tanda tangan di blockchain dan kunci publik).
        Dompet yang benar memakai nonce <b>deterministik RFC 6979</b>: <i>k</i> diturunkan dari kunci privat dan hash pesan lewat HMAC-DRBG, sehingga pesan berbeda pasti memberi <i>k</i> berbeda, tanpa bergantung pada generator acak yang bisa cacat.</p>
        <p><b>Coba:</b> bandingkan “dompet ceroboh” dan “dompet benar”, dan lihat apakah serangan berhasil.</p>`,
      widget: "nonce",
      behindTheScenes: `<p>Kebocoran akibat nonce lemah atau berulang pernah terjadi di dunia nyata (misalnya kunci tanda tangan sebuah konsol game, dan dompet Android lama dengan acak yang cacat). Bahkan bias kecil pada <i>k</i> (beberapa bit) cukup untuk serangan lattice. Pelajaran: jangan menulis kriptografi sendiri untuk produksi; pakai pustaka teraudit dan nonce deterministik.</p>`,
    },
    {
      id: "encoding",
      title: "4. Base58Check, WIF, Bech32, dan Bech32m",
      html: `
        <p><b>Analogi:</b> digit kontrol pada nomor rekening, tetapi jauh lebih kuat: salah ketik hampir pasti ketahuan.</p>
        <p><b>Istilah teknis:</b></p>
        <ul>
          <li><b>Base58Check</b> (alamat legacy dan WIF): data + 4 byte checksum (SHA-256 ganda), diubah ke basis 58 tanpa karakter yang mudah tertukar (0, O, I, l). Byte 0x00 di depan menjadi “1”.</li>
          <li><b>WIF</b> (wallet import format): kunci privat dengan awalan versi (0xEF untuk jaringan uji) dan penanda 0x01 bila kunci publiknya terkompresi.</li>
          <li><b>Bech32</b> (BIP173, witness v0): huruf kecil, alfabet 32 karakter, checksum 6 karakter dari polinomial BCH yang dapat <i>mendeteksi</i> kesalahan (dan memberi tahu letaknya).</li>
          <li><b>Bech32m</b> (BIP350, witness v1+ seperti Taproot): sama, tetapi konstanta checksum berbeda untuk menutup kelemahan Bech32 asli. v0 tetap Bech32, v1+ wajib Bech32m.</li>
        </ul>
        <p><b>Coba:</b> tekan contoh valid, lalu contoh rusak: ganti satu huruf, salah varian, huruf besar-kecil campur, dan alamat mainnet (ditolak).</p>`,
      widget: "encoding",
      behindTheScenes: `<p>Implementasi Base58Check dan Bech32/Bech32m di sini ditulis sendiri dan diuji dengan <b>seluruh daftar vektor valid dan tidak valid dari BIP173 dan BIP350</b> (termasuk HRP di luar rentang, panjang melebihi 90 karakter, padding bukan nol, dan varian checksum yang salah), serta dibandingkan dengan <code>@scure/base</code>.</p>`,
    },
    {
      id: "jenis",
      title: "5. Jenis alamat dan passphrase BIP39",
      html: `
        <table class="grid">
          <thead><tr><th>Jenis</th><th>Awalan (uji)</th><th>scriptPubKey</th><th>≈ ukuran input</th><th>Catatan</th></tr></thead>
          <tbody>
            <tr><td>P2PKH</td><td>m / n</td><td><code>76a914‹20›88ac</code></td><td>148 vB</td><td>Legacy; tanda tangan di scriptSig</td></tr>
            <tr><td>P2SH-P2WPKH</td><td>2…</td><td><code>a914‹20›87</code></td><td>91 vB</td><td>SegWit “terbungkus”, kompatibel pengirim lama</td></tr>
            <tr><td>P2WPKH</td><td>tb1q…</td><td><code>0014‹20›</code></td><td>68 vB</td><td>SegWit v0, Bech32</td></tr>
            <tr><td>P2TR</td><td>tb1p…</td><td><code>5120‹32›</code></td><td>57,5 vB</td><td>Taproot, Schnorr, Bech32m (jalur kunci)</td></tr>
          </tbody>
        </table>
        <p class="note">Ukuran adalah perkiraan umum (satu input, tanda tangan tunggal). Fee ∝ ukuran, jadi jenis alamat memengaruhi biaya.</p>
        <p><b>Passphrase BIP39 (“kata ke-25”)</b> masuk ke salt PBKDF2 sehingga seed berubah total. Ini bukan enkripsi dan tidak punya checksum: passphrase yang salah menghasilkan dompet lain yang kosong, bukan error.</p>
        <p><b>Coba:</b> ubah passphrase (termasuk huruf besar-kecil) dan lihat alamatnya berubah.</p>`,
      widget: "passphrase",
      behindTheScenes: `<p>Manfaat: lapisan pertahanan jika 12 kata bocor, dan dompet “umpan”. Risiko: lupa passphrase = dana hilang tanpa jalan pulih, dan dompet perangkat keras berbeda dalam menormalkan/menyimpan passphrase. Taproot memakai tanda tangan Schnorr (BIP340) yang dibahas lebih lanjut di level Expert.</p>`,
    },
  ],
  exercises: [
    { id: "e-toy", text: "Di kurva mainan, pilih P = (1, 5) dan Q = (1, 12) (titik yang segaris tegak). Berapa P + Q dan mengapa? Lalu hitung 2P dan cocokkan dengan rumus λ = 3x²/2y." },
    { id: "e-kg", text: "Hitung k·G untuk k = 1, 2, 3 pada secp256k1. Cek bahwa 2·G sama dengan G + G, dan jelaskan mengapa mencari k dari Q tidak bisa dilakukan dengan cara yang sama cepatnya." },
    { id: "e-sign", text: "Tandatangani pesan dengan RFC 6979, ubah satu huruf pesan lalu tandatangani lagi. Bandingkan nilai k dan r. Lalu verifikasi dengan skenario ‘ubah 1 bit pada s’ dan jelaskan mengapa gagal." },
    { id: "e-nonce", text: "Jalankan demo nonce pada kedua mode. Jelaskan dengan kata-kata sendiri langkah penghitungan k lalu d, dan mengapa RFC 6979 mencegahnya." },
    { id: "e-enc", text: "Di penganalisis alamat, coba semua contoh rusak. Tuliskan untuk tiap kasus alasan penolakannya dan bagaimana checksum menangkapnya." },
  ],
  checklist: [
    { id: "c-grup", text: "Saya bisa menjelaskan penjumlahan titik pada kurva dan mengapa perkalian skalar mudah tetapi kebalikannya sulit." },
    { id: "c-sign", text: "Saya bisa menuliskan langkah penandatanganan dan verifikasi ECDSA dan menjelaskan mengapa verifikator tidak perlu kunci privat." },
    { id: "c-lows", text: "Saya bisa menjelaskan low-S dan malleability tanda tangan." },
    { id: "c-nonce", text: "Saya bisa menjelaskan bagaimana nonce yang dipakai ulang membocorkan kunci privat, dan bagaimana RFC 6979 mencegahnya." },
    { id: "c-enc", text: "Saya bisa menjelaskan beda Base58Check, Bech32, dan Bech32m beserta kapan masing-masing dipakai." },
    { id: "c-pass", text: "Saya bisa menjelaskan apa yang dilakukan passphrase BIP39 dan risikonya." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Apa hasil P + (−P) pada kurva eliptik?",
      options: ["P", "2P", "O, titik di tak hingga (elemen identitas)", "−P"],
      answer: 2,
      why: "−P adalah pantulan P terhadap sumbu x; garis lewat keduanya tegak lurus dan tidak memotong kurva lagi, sehingga hasilnya titik identitas O.",
    },
    {
      id: "q2",
      q: "Mengapa k·G mudah dihitung tetapi mencari k dari Q = k·G sulit?",
      options: [
        "Double-and-add butuh sekitar 384 operasi, sedangkan kebalikannya tidak punya jalan pintas efisien (logaritma diskret)",
        "Karena k disimpan di server",
        "Karena G rahasia",
        "Karena kurva berubah tiap hari",
      ],
      answer: 0,
      why: "Perkalian skalar efisien lewat gandakan dan tambah. Tidak diketahui algoritma efisien untuk logaritma diskret pada kurva ini.",
    },
    {
      id: "q3",
      q: "Pada verifikasi ECDSA, apa yang dibandingkan di akhir?",
      options: ["s dengan z", "Kunci publik dengan alamat", "d dengan k", "x(X) mod n dengan r, dengan X = u₁·G + u₂·Q"],
      answer: 3,
      why: "Jika s dihitung dengan kunci privat yang benar, X = k·G sehingga x(X) mod n sama dengan r.",
    },
    {
      id: "q4",
      q: "Dua tanda tangan dari kunci yang sama memiliki r yang SAMA. Apa artinya?",
      options: ["Pesannya identik", "Nonce k dipakai ulang, sehingga kunci privat bisa dihitung", "Kunci publiknya sama dengan alamat", "Tanda tangan itu valid"],
      answer: 1,
      why: "r = x(k·G) hanya bergantung pada k. r sama berarti k sama; dengan dua pesan berbeda, k lalu d dapat dipulihkan.",
    },
    {
      id: "q5",
      q: "Mengapa RFC 6979 aman terhadap nonce berulang?",
      options: [
        "Karena memakai nonce yang selalu sama",
        "Karena nonce dikirim ke server",
        "Karena k diturunkan secara deterministik dari kunci privat dan hash pesan, jadi pesan berbeda memberi k berbeda",
        "Karena k tidak dipakai sama sekali",
      ],
      answer: 2,
      why: "k = HMAC-DRBG(d, z). Pesan sama → k sama (aman, tanda tangan identik); pesan beda → k beda. Tidak bergantung pada kualitas generator acak.",
    },
    {
      id: "q6",
      q: "Karakter mana yang TIDAK ada di alfabet Base58?",
      options: ["A, B, C", "0 (nol), O, I, dan l", "1 dan 2", "a, b, c"],
      answer: 1,
      why: "Karakter yang mudah tertukar (0/O dan I/l) dibuang agar alamat lebih mudah dibaca dan disalin.",
    },
    {
      id: "q7",
      q: "Alamat Taproot (witness v1) memakai checksum…",
      options: ["Base58Check", "Bech32 asli", "Tidak ada checksum", "Bech32m"],
      answer: 3,
      why: "BIP350: witness v0 memakai Bech32, v1 ke atas memakai Bech32m. Mengirim ke v1 dengan checksum Bech32 harus ditolak.",
    },
    {
      id: "q8",
      q: "Anda salah mengetik passphrase BIP39. Apa yang terjadi?",
      options: ["Muncul error checksum", "Dompet asli tetap terbuka", "Dompet lain yang berbeda dan kosong terbuka, tanpa error", "Seed phrase berubah"],
      answer: 2,
      why: "Passphrase tidak punya checksum. Setiap passphrase menghasilkan seed dan dompet yang valid; hanya yang benar yang berisi dana Anda.",
    },
  ],
  sources: [
    { label: "SEC 2: Recommended Elliptic Curve Domain Parameters (secp256k1)", url: "https://www.secg.org/sec2-v2.pdf" },
    { label: "RFC 6979: Deterministic Usage of DSA and ECDSA", url: "https://www.rfc-editor.org/rfc/rfc6979" },
    { label: "BIP146: Dealing with signature encoding malleability (low-S)", url: "https://github.com/bitcoin/bips/blob/master/bip-0146.mediawiki" },
    { label: "BIP173: Base32 address format for native v0-16 witness outputs (Bech32)", url: "https://github.com/bitcoin/bips/blob/master/bip-0173.mediawiki" },
    { label: "BIP350: Bech32m format for v1+ witness addresses", url: "https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki" },
    { label: "BIP39: Mnemonic code (bagian passphrase)", url: "https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki" },
    { label: "Bitcoin Wiki: Base58Check encoding", url: "https://en.bitcoin.it/wiki/Base58Check_encoding" },
    { label: "Bitcoin Wiki: Wallet import format", url: "https://en.bitcoin.it/wiki/Wallet_import_format" },
  ],
};
