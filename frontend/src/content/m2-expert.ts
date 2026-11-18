import type { LevelContent } from "./types";

export const m2Expert: LevelContent = {
  module: "m2",
  level: "expert",
  title: "Modul 2 · Expert: multisig, PSBT, Schnorr, Taproot, dan output descriptor",
  intro:
    "Level ini menyatukan seluruh Modul 2 menjadi praktik dompet tingkat lanjut: dana yang butuh beberapa penanda tangan (multisig P2WSH), alur penandatanganan lintas perangkat (PSBT), tanda tangan Schnorr (BIP340), output Taproot (BIP341), dan cara menuliskan semuanya dalam satu teks yang bisa diimpor (output descriptor). Setiap bagian dibuktikan dengan vektor resmi BIP, bukan hanya dengan demo. Semua kunci tiruan, jaringan uji, tanpa dana, dan tanpa broadcast.",
  sections: [
    {
      id: "multisig",
      title: "1. Multisig P2WSH 2-dari-3",
      html: `
        <p><b>Analogi:</b> brankas yang butuh dua dari tiga kunci. Tidak ada satu orang pun yang bisa membukanya sendirian, dan kehilangan satu kunci tidak mengunci dana.</p>
        <p><b>Istilah teknis:</b> <i>witnessScript</i> = <code>OP_2 ‹pk1› ‹pk2› ‹pk3› OP_3 OP_CHECKMULTISIG</code>. Alamat P2WSH adalah Bech32 dari <b>SHA-256(witnessScript)</b> (program 32 byte). Saat membelanjakan, witness berisi
        <code>[item kosong, sig, sig, witnessScript]</code>; item kosong wajib karena bug off-by-one di <code>OP_CHECKMULTISIG</code>, dan tanda tangan harus <b>berurutan sesuai urutan kunci</b> di skrip.
        <b>BIP67</b> mengurutkan kunci secara leksikografis agar alamat sama siapa pun yang menyusunnya. Mendefinisikan kunci “di luar urutan” menghasilkan alamat berbeda.</p>
        <p><b>Coba:</b> perhatikan skrip dan alamat untuk 2-dari-3, ubah menjadi 1-dari-3 atau 3-dari-3, dan buat kunci baru. Lanjutkan ke alur PSBT di bawahnya pada widget yang sama.</p>`,
      widget: "multisig-psbt",
      behindTheScenes: `<p>Diuji dengan vektor resmi: BIP67 (4 vektor pengurutan dan skrip), alamat P2WSH testnet dari BIP173, dan sighash BIP143 (P2WPKH dan P2WSH dengan SIGHASH_SINGLE di luar rentang dan OP_CODESEPARATOR). Trade-off: multisig P2WSH mengungkap skrip 2-dari-3 dan semua kunci saat dibelanjakan (privasi dan fee lebih buruk dibanding Taproot), tetapi didukung luas.</p>`,
    },
    {
      id: "psbt",
      title: "2. PSBT (BIP174): menandatangani lintas perangkat",
      html: `
        <p><b>Analogi:</b> formulir yang diedarkan antar-pihak. Satu orang menyusun, yang lain melengkapi data, tiap penanda tangan membubuhkan tanda tangan di salinannya, lalu semua salinan digabung.</p>
        <p><b>Istilah teknis:</b> <i>Partially Signed Bitcoin Transaction</i> adalah format biner (magic <code>70736274ff</code>) berisi peta key-value: transaksi tak bertanda tangan + informasi tiap input/output. Enam peran:</p>
        <ol>
          <li><b>Creator</b>: membuat PSBT dari transaksi tanpa tanda tangan.</li>
          <li><b>Updater</b>: menambah UTXO, skrip, dan jalur derivasi yang dibutuhkan penanda tangan.</li>
          <li><b>Signer</b>: menambah tanda tangan sebagian; kunci privat tidak pernah masuk PSBT.</li>
          <li><b>Combiner</b>: menggabungkan salinan dari banyak penanda tangan.</li>
          <li><b>Finalizer</b>: mengubah tanda tangan sebagian menjadi witness akhir (gagal bila belum cukup).</li>
          <li><b>Extractor</b>: mengeluarkan transaksi siap siar.</li>
        </ol>
        <p>Gunakan widget di bagian 1: jalankan peran 1–6, coba finalisasi dengan hanya satu tanda tangan, dan coba “ubah jumlah output setelah ditandatangani”.</p>`,
      behindTheScenes: `<p>Parser PSBT di sini diuji dengan <b>seluruh vektor resmi BIP174</b>: 14 PSBT valid (diurai lalu diserialisasi ulang menghasilkan byte yang sama persis) dan 20 PSBT tidak valid (magic salah, output hilang, scriptSig terisi, kunci ganda, panjang kunci bertipe salah, serialisasi witness di transaksi global, ukuran nilai tidak sesuai, dan seterusnya) yang semuanya ditolak. Tanda tangan sebagian diverifikasi dengan sighash BIP143 dan dibandingkan dengan <code>@noble/curves</code>.</p>
      <p>PSBT versi 2 (BIP370) mengubah struktur global, dan penyiaran transaksi hasil ekstraksi dibahas di Modul 3.</p>`,
    },
    {
      id: "schnorr",
      title: "3. Tanda tangan Schnorr (BIP340)",
      html: `
        <p><b>Analogi:</b> ECDSA seperti resep yang butuh langkah pembagian rumit; Schnorr seperti resep yang hanya butuh penjumlahan, sehingga bisa digabungkan antar-koki.</p>
        <p><b>Istilah teknis:</b> kunci publik x-only (32 byte), tanda tangan <code>(R.x, s)</code> 64 byte tetap. <code>e = H(R.x ‖ P ‖ m)</code>, <code>s = k + e·d</code>, dan verifikasi memeriksa <code>s·G − e·P = R</code> (dengan y genap).
        Persamaannya <b>linear</b>, sehingga: (1) beberapa kunci bisa diagregasi menjadi satu (MuSig2, BIP327) sehingga multisig n-dari-n tampak seperti satu tanda tangan, (2) banyak tanda tangan bisa diverifikasi sekaligus (batch), dan (3) tidak ada malleability (r, s) vs (r, −s).</p>
        <p><b>Coba:</b> tanda tangani, lalu verifikasi dengan skenario pesan/tanda tangan/kunci yang diubah. Bandingkan ukurannya dengan ECDSA.</p>`,
      widget: "schnorr",
      behindTheScenes: `<p>Implementasi diuji dengan <b>seluruh 19 vektor CSV resmi BIP340</b> (kunci, nonce deterministik, tanda tangan persis sama; vektor verifikasi gagal untuk r ≥ p, s ≥ n, kunci tidak di kurva, R berkoordinat y ganjil, dan pesan berbagai panjang) dan dibandingkan dengan noble.
      Penjumlahan kunci secara naif (P₁ + P₂) rentan serangan <i>rogue-key</i>; MuSig2 menambahkan koefisien agregasi dan nonce dua-bagian. Untuk ambang k-dari-n pada Schnorr dibutuhkan skema seperti FROST.</p>`,
    },
    {
      id: "taproot",
      title: "4. Taproot (BIP341/342): jalur kunci dan jalur skrip",
      html: `
        <p><b>Analogi:</b> brankas dengan pintu depan yang rapi (satu kunci) dan banyak pintu samping tersembunyi. Orang biasa hanya melihat pintu depan; pintu samping hanya terlihat bagi yang memakainya, dan pintu samping lain tetap rahasia.</p>
        <p><b>Istilah teknis:</b> output P2TR berisi satu kunci x-only <code>Q = P + t·G</code>, dengan <code>t = H_TapTweak(P ‖ merkleRoot)</code>. Dua cara membelanjakan:</p>
        <ul>
          <li><b>Jalur kunci</b>: satu tanda tangan Schnorr atas Q (kunci privat terkoreksi). Tidak ada skrip yang terungkap.</li>
          <li><b>Jalur skrip</b>: tunjukkan satu skrip daun beserta <i>control block</i> (kunci internal, paritas, jalur Merkle) yang membuktikan skrip itu terkomit di Q. Daun lain tetap tersembunyi (MAST).</li>
        </ul>
        <p>Taproot aktif di jaringan utama sejak November 2021; di Tapscript (BIP342) <code>OP_CHECKMULTISIG</code> diganti <code>OP_CHECKSIGADD</code> agar kompatibel dengan verifikasi batch.</p>
        <p><b>Coba:</b> bandingkan alamat dengan dan tanpa pohon skrip dari kunci internal yang sama, dan perhatikan ukuran witness di tiap jalur.</p>`,
      widget: "taproot",
      behindTheScenes: `<p>Diuji dengan <b>7 kasus resmi BIP341 (wallet-test-vectors, bagian scriptPubKey)</b>: kunci internal, pohon skrip (1 sampai banyak daun, bertingkat), hash daun, Merkle root, tweak, kunci output, scriptPubKey, alamat Bech32m, dan semua control block cocok persis. Verifikasi control block juga diuji gagal untuk skrip atau kunci output yang salah.
      Alamat “bc1p…” hanya muncul di tes vektor resmi; UI memakai “tb1p”. Pembahasan sighash BIP341 untuk penandatanganan transaksi Taproot sungguhan masuk Modul 3.</p>`,
    },
    {
      id: "descriptor",
      title: "5. Output descriptor (BIP380–386)",
      html: `
        <p><b>Analogi:</b> resep lengkap dompet dalam satu baris: jenis alamat, kunci, jalur, dan kata sandi pemeriksa agar tidak salah salin.</p>
        <p><b>Istilah teknis:</b> descriptor menuliskan skrip dan kunci secara deklaratif, misalnya <code>wpkh([fp/84h/1h/0h]tpub…/0/*)#checksum</code>.
        <i>Origin</i> <code>[fp/jalur]</code> memberi tahu penanda tangan asal kunci, <code>/*</code> menandai rentang alamat, dan <code>#checksum</code> (8 karakter, kode BCH BIP380) menangkap salah salin.
        Descriptor menggantikan kebiasaan menebak jenis alamat dari awalan xpub dan menjadi cara standar mengimpor dompet watch-only dan multisig (<code>wsh(sortedmulti(2,…))</code>).</p>
        <p><b>Coba:</b> muat tiap contoh, tambahkan checksum, rusak checksum, dan coba menempelkan kunci privat atau hardened dari xpub (ditolak).</p>`,
      widget: "descriptor",
      behindTheScenes: `<p>Checksum diuji dengan vektor resmi BIP380 (valid, hilang, terlalu pendek/panjang, kesalahan payload, karakter tidak valid). Derivasi dari descriptor dicocokkan dengan jalur BIP44/49/84/86 yang sudah terbukti (termasuk vektor BIP49 resmi dan silang Python), dan <code>sortedmulti</code> dengan skrip BIP67. Subset yang didukung: pkh, wpkh, sh(wpkh), tr (hanya kunci), wsh(multi/sortedmulti). Pohon skrip di <code>tr()</code> dan miniscript belum didukung.</p>`,
    },
  ],
  exercises: [
    { id: "e-ms", text: "Buat multisig 2-dari-3 dan salin witnessScript-nya. Jelaskan setiap bagian disassembly (OP_2, tiga kunci, OP_3, OP_CHECKMULTISIG) dan mengapa alamatnya 62 karakter." },
    { id: "e-psbt", text: "Jalankan alur PSBT dengan Alice dan Carol. Lalu ulangi dengan hanya Bob dan baca pesan error Finalizer. Terakhir, centang ‘ubah jumlah output’ dan jelaskan mengapa tanda tangan jadi tidak valid." },
    { id: "e-sch", text: "Tandatangani pesan dengan Schnorr dan verifikasi di semua skenario. Jelaskan perbedaan langkah s antara Schnorr dan ECDSA, dan mengapa Schnorr bisa diagregasi." },
    { id: "e-tap", text: "Di demo Taproot, matikan pohon skrip lalu nyalakan lagi. Bandingkan alamat dan jelaskan peran Merkle root dalam tweak. Hitung selisih ukuran witness antara jalur kunci dan jalur skrip." },
    { id: "e-desc", text: "Muat contoh wsh(sortedmulti). Ubah urutan kunci dan pastikan alamat tidak berubah; ganti sortedmulti menjadi multi dan amati. Rusak satu karakter dan baca pesan checksum." },
  ],
  checklist: [
    { id: "c-ms", text: "Saya bisa menjelaskan skrip multisig, struktur witness-nya, dan mengapa urutan serta item kosong penting." },
    { id: "c-psbt", text: "Saya bisa menyebut enam peran PSBT dan menjelaskan mengapa kunci privat tidak pernah ada di PSBT." },
    { id: "c-sch", text: "Saya bisa menjelaskan persamaan Schnorr dan keuntungan linearitasnya dibanding ECDSA." },
    { id: "c-tap", text: "Saya bisa menjelaskan tweak Taproot, jalur kunci vs jalur skrip, dan fungsi control block." },
    { id: "c-musig", text: "Saya bisa menjelaskan mengapa agregasi kunci Schnorr butuh MuSig2 dan bukan sekadar penjumlahan kunci." },
    { id: "c-desc", text: "Saya bisa membaca output descriptor (origin, jalur, rentang, checksum) dan menjelaskan manfaatnya." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Apa isi witness untuk membelanjakan output P2WSH 2-dari-3?",
      options: ["Dua kunci publik", "Item kosong, dua tanda tangan (berurutan sesuai skrip), lalu witnessScript", "Satu tanda tangan Schnorr", "Hanya witnessScript"],
      answer: 1,
      why: "Item kosong menutupi bug off-by-one OP_CHECKMULTISIG. Tanda tangan harus mengikuti urutan kunci di skrip, dan witnessScript terungkap di akhir.",
    },
    {
      id: "q2",
      q: "Apa fungsi BIP67?",
      options: ["Mengganti ECDSA dengan Schnorr", "Mengenkripsi PSBT", "Menentukan jalur derivasi akun", "Mengurutkan kunci publik multisig agar alamat tidak bergantung urutan penyusun"],
      answer: 3,
      why: "Urutan kunci memengaruhi skrip dan karenanya alamat. BIP67 mengurutkan secara leksikografis.",
    },
    {
      id: "q3",
      q: "Peran PSBT mana yang mengubah tanda tangan sebagian menjadi witness akhir?",
      options: ["Creator", "Combiner", "Finalizer", "Updater"],
      answer: 2,
      why: "Finalizer membentuk scriptWitness/scriptSig akhir dan gagal bila tanda tangan belum cukup. Extractor lalu mengeluarkan transaksi.",
    },
    {
      id: "q4",
      q: "Mengapa kunci privat tidak ada di dalam PSBT?",
      options: ["PSBT dienkripsi", "PSBT hanya memuat data publik dan tanda tangan; penanda tangan menghitung tanda tangan di perangkatnya sendiri", "Kunci privat dikirim ke server", "PSBT tidak berisi tanda tangan"],
      answer: 1,
      why: "Tanda tangan sebagian dihitung secara lokal dari kunci privat; yang dibagikan hanya hasilnya (dan data publik seperti UTXO dan skrip).",
    },
    {
      id: "q5",
      q: "Keuntungan utama persamaan Schnorr dibanding ECDSA?",
      options: ["Tanda tangan lebih panjang", "Tidak butuh kunci publik", "Persamaannya linear: kunci/tanda tangan bisa diagregasi dan diverifikasi batch", "Tidak memakai kurva eliptik"],
      answer: 2,
      why: "Linearitas (s = k + e·d) memungkinkan MuSig2, verifikasi batch, dan menghilangkan malleability (r, s) vs (r, −s).",
    },
    {
      id: "q6",
      q: "Mengapa kunci Schnorr tidak boleh dijumlahkan secara naif untuk membuat kunci gabungan?",
      options: ["Karena hasilnya selalu nol", "Karena Bitcoin tidak mengizinkannya", "Karena ukuran kunci berubah", "Karena penyerang bisa memilih kunci yang membuatnya mengendalikan kunci gabungan (rogue-key); MuSig2 memakai koefisien agregasi"],
      answer: 3,
      why: "Peserta terakhir dapat memilih P₂ = X − P₁ sehingga kunci gabungan sepenuhnya miliknya. MuSig2 menambahkan koefisien agregasi untuk mencegahnya.",
    },
    {
      id: "q7",
      q: "Pada output Taproot, apa yang terungkap saat dibelanjakan lewat jalur kunci?",
      options: ["Hanya satu tanda tangan Schnorr; tidak ada skrip atau pohon yang terungkap", "Seluruh pohon skrip", "Semua kunci internal peserta", "witnessScript lengkap"],
      answer: 0,
      why: "Jalur kunci hanya menampilkan tanda tangan 64 byte atas kunci output Q, sehingga tampak seperti pembayaran biasa. Jalur skrip hanya membuka satu daun.",
    },
    {
      id: "q8",
      q: "Apa gunanya bagian #checksum pada output descriptor?",
      options: ["Mengenkripsi descriptor", "Menentukan jaringan", "Menangkap kesalahan penyalinan (kode BCH 8 karakter) saat mengimpor", "Menambah keamanan kunci"],
      answer: 2,
      why: "Checksum BIP380 mendeteksi salah ketik pada isi descriptor. Ia tidak mengenkripsi apa pun dan bukan lapisan keamanan kunci.",
    },
  ],
  sources: [
    { label: "BIP67: Deterministic Pay-to-script-hash multi-signature addresses through public key sorting", url: "https://github.com/bitcoin/bips/blob/master/bip-0067.mediawiki" },
    { label: "BIP143: Transaction Signature Verification for Version 0 Witness Program", url: "https://github.com/bitcoin/bips/blob/master/bip-0143.mediawiki" },
    { label: "BIP174: Partially Signed Bitcoin Transaction Format", url: "https://github.com/bitcoin/bips/blob/master/bip-0174.mediawiki" },
    { label: "BIP340: Schnorr Signatures for secp256k1", url: "https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki" },
    { label: "BIP341: Taproot: SegWit version 1 spending rules", url: "https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki" },
    { label: "BIP342: Validation of Taproot Scripts", url: "https://github.com/bitcoin/bips/blob/master/bip-0342.mediawiki" },
    { label: "BIP327: MuSig2 for BIP340-compatible Multi-Signatures", url: "https://github.com/bitcoin/bips/blob/master/bip-0327.mediawiki" },
    { label: "BIP380: Output Script Descriptors General Operation", url: "https://github.com/bitcoin/bips/blob/master/bip-0380.mediawiki" },
    { label: "BIP386: tr() Output Script Descriptors", url: "https://github.com/bitcoin/bips/blob/master/bip-0386.mediawiki" },
  ],
};
