import type { LevelContent } from "./types";

export const m3Expert: LevelContent = {
  module: "m3",
  level: "expert",
  title: "Modul 3 · Expert: PSBT, sighash BIP143, multisig, dan node regtest sendiri",
  intro:
    "Level ini menyatukan semuanya: menyusun transaksi multisig dari koin nyata sebagai PSBT, memahami persis apa yang ditandatangani (sighash BIP143), dan, bila Anda mau, menjalankan Bitcoin Core regtest milik sendiri sehingga Anda menambang blok dan melihat konfirmasi instan. Semua pada jaringan uji; penyiaran hanya terjadi bila Anda sendiri mengonfirmasinya, dan hanya ke node regtest di komputer Anda.",
  sections: [
    {
      id: "psbt",
      title: "1. Alur PSBT lengkap: membuat, menandatangani, menggabungkan, memfinalisasi",
      html: `
        <p><b>Analogi:</b> dokumen yang berpindah antar meja. Satu orang menyiapkan formulir (Creator), orang lain melampirkan bukti (Updater), tiap pejabat membubuhkan paraf di salinannya sendiri (Signer), panitia menyatukan semua paraf (Combiner), lalu satu orang mengesahkan dan mengirimnya (Finalizer, Extractor).</p>
        <p><b>Istilah teknis (BIP174):</b> PSBT adalah wadah transaksi <i>belum final</i> yang memuat, per input, UTXO yang dibelanjakan, skrip, dan tanda tangan sebagian. Karena tidak berisi kunci privat, PSBT aman berpindah antar perangkat atau orang. Penanda tangan memeriksa jumlah dan tujuan sendiri sebelum menandatangani.</p>
        <ul>
          <li><b>Creator/Updater:</b> menyusun transaksi tak bertanda tangan dan mengisi <code>witnessUtxo</code> serta <code>witnessScript</code> tiap input.</li>
          <li><b>Signer:</b> menambahkan tanda tangan sebagian per kunci. Tiap penanda tangan bekerja pada <i>salinan</i> PSBT-nya.</li>
          <li><b>Combiner:</b> menggabungkan salinan-salinan itu menjadi satu PSBT.</li>
          <li><b>Finalizer/Extractor:</b> setelah ada m tanda tangan, menyusun witness akhir (<code>0 sig sig witnessScript</code>) dan mencetak transaksi siap siar.</li>
        </ul>
        <p><b>Coba:</b> di studio, buat 3 kunci uji, susun PSBT dari koin, tandatangani di dua salinan terpisah, gabungkan, finalisasi, dan perhatikan ukuran nyata dibanding perkiraan.</p>
        <p><b>Keamanan:</b> kunci uji hanya ada di memori tab dan hilang saat tab ditutup. Mode simulasi memakai koin tiruan; hanya mode “Node regtest lokal” yang bisa menyiarkan, hanya ke node milik Anda, dan hanya setelah Anda mencentang dan mengetik kata konfirmasi.</p>`,
      widget: "msstudio",
      behindTheScenes: `<p>Setiap input P2WSH multisig membawa <code>witnessUtxo</code> (nilai + skrip keluaran) dan <code>witnessScript</code>. Signer menghitung sighash BIP143 dari skrip itu, menandatangani dengan RFC 6979, dan menyimpan <code>PARTIAL_SIG[pubkey]</code>. Finalizer mengurutkan tanda tangan menurut urutan kunci pada skrip (OP_CHECKMULTISIG mencocokkan berurutan) dan menambahkan elemen kosong di awal karena bug off-by-one historis. Fee dihitung dari bobot <i>maksimal</i> (tanda tangan 73 byte), sehingga fee rate efektif setelah ditandatangani ≥ yang diminta; selisih sebenarnya hanya beberapa weight. Diuji dengan vektor resmi BIP174 (14 valid, 20 tidak valid) dan alur lengkap 2-dari-3.</p>`,
    },
    {
      id: "sighash",
      title: "2. Apa yang sebenarnya ditandatangani: sighash dan BIP143",
      html: `
        <p><b>Analogi:</b> menandatangani kontrak. Tanda tangan hanya bermakna untuk halaman yang benar-benar Anda lihat. Jenis sighash menentukan halaman mana yang “terkunci”: seluruhnya, atau hanya sebagian dan sisanya boleh diisi orang lain.</p>
        <p><b>Istilah teknis:</b> Bitcoin tidak menandatangani transaksi mentah, tetapi <i>sighash</i>. Pada SegWit v0 (BIP143) sighash mengikat: versi, hash seluruh outpoint input (<code>hashPrevouts</code>), hash seluruh sequence (<code>hashSequence</code>), outpoint dan skrip input ini, <b>nilai koin yang dibelanjakan</b>, sequence, hash output (<code>hashOutputs</code>), locktime, dan jenis sighash.</p>
        <ul>
          <li><b>ALL</b> (bawaan): mengunci semua input dan output.</li>
          <li><b>NONE</b>: mengunci input saja; siapa pun boleh mengganti output (berbahaya).</li>
          <li><b>SINGLE</b>: mengunci output dengan indeks yang sama dengan input ini.</li>
          <li><b>ANYONECANPAY</b>: hanya mengunci input ini; pihak lain boleh menambah input (dipakai pada pendanaan kolaboratif/crowdfund).</li>
        </ul>
        <p>Karena <b>nilai koin</b> ikut ditandatangani, perangkat keras bisa menolak PSBT yang berbohong tentang jumlah, kelemahan besar pada sighash legacy yang diperbaiki BIP143.</p>
        <p><b>Coba:</b> jalankan lab dan baca matriksnya: jenis mana yang tetap valid setelah output diubah, input ditambah, atau sequence diganti. Periksa bahwa locktime selalu terkunci.</p>`,
      widget: "sighashlab",
      behindTheScenes: `<p>Lab menyusun transaksi 2 input/2 output, menandatangani input 0 dengan keenam jenis, lalu memutasi transaksi dan memverifikasi ulang terhadap sighash baru. Matriks hasil dicocokkan di tes dengan definisi BIP143: mis. <code>hashPrevouts</code> berisi nol bila ANYONECANPAY, <code>hashSequence</code> nol bila ANYONECANPAY/SINGLE/NONE, dan <code>hashOutputs</code> hanya memuat satu output pada SINGLE (nol bila indeks melewati jumlah output) atau nol pada NONE. Vektor resmi BIP143 (P2WPKH dan P2WSH) juga lulus.</p>`,
    },
    {
      id: "multisig",
      title: "3. Transaksi multisig: ukuran, biaya, dan konsekuensinya",
      html: `
        <p><b>Analogi:</b> brankas dengan beberapa kunci. Makin banyak kunci dan syarat, makin berat “paket”-nya, jadi makin mahal ongkos kirimnya.</p>
        <p><b>Istilah teknis:</b> input P2WSH 2-dari-3 membawa dua tanda tangan dan skrip 105 byte di witness: ≈ 105 vB per input, dibanding ≈ 68 vB untuk P2WPKH, dan ≈ 57,5 vB untuk P2TR jalur kunci. Skrip multisig <b>terungkap saat dibelanjakan</b>, sehingga semua kunci dan skema m-dari-n terlihat publik (privasi lebih rendah daripada Taproot/MuSig2).</p>
        <p><b>Praktik baik:</b> simpan semua kunci publik (atau descriptor) dan alamat kembalian; tanpa itu, kehilangan satu kunci bisa membuat dana tak terpulihkan walau kunci lainnya utuh. Pada kembalian, kembalikan ke skema yang sama (studio melakukannya otomatis).</p>
        <p><b>Coba:</b> di kalkulator ukuran, bandingkan input P2WPKH dan P2TR dengan angka 105 vB dari studio; ubah skema 1-, 2-, 3-dari-3 di studio dan lihat ukuran input berubah.</p>`,
      widget: "txsize",
      behindTheScenes: `<p>Witness satu input m-dari-n = 1 (jumlah item) + 1 (elemen kosong) + m × (1 + ≤ 73) + varint(panjang skrip) + skrip. Skrip = 3 + 34n byte (OP_m, n × (push 33 + kunci), OP_n, OP_CHECKMULTISIG). Non-witness 41 byte. Untuk 2-dari-3: 164 + 256 = 420 WU = 105 vB sebagai batas atas. Tes membandingkan perkiraan dengan transaksi yang benar-benar difinalisasi (selisih ≤ 8 WU).</p>`,
    },
    {
      id: "node",
      title: "4. Node milik sendiri dan jaringan regtest",
      html: `
        <p><b>Analogi:</b> sampai sekarang Anda bertanya ke “perpustakaan umum” (explorer). Menjalankan node sendiri berarti memiliki salinan buku dan memeriksa sendiri tiap halamannya.</p>
        <p><b>Istilah teknis:</b> full node mengunduh dan memverifikasi setiap blok dan transaksi menurut aturan konsensus, tanpa mempercayai pihak lain. <b>Regtest</b> adalah jaringan pribadi: Anda menambang blok sendiri (kesulitan hampir nol), sehingga konfirmasi <i>instan</i> dan koin tak bernilai. Cocok untuk bereksperimen dengan transaksi multisig, RBF, dan PSBT tanpa menunggu.</p>
        <ul>
          <li>Alamat regtest berawalan <code>bcrt1…</code>.</li>
          <li>Hadiah blok (coinbase) baru bisa dibelanjakan setelah <b>100 konfirmasi</b>, maka tambang ≥ 101 blok.</li>
          <li>Aplikasi ini hanya bicara ke RPC node di <b>127.0.0.1</b>, menolak node berchain selain regtest, dan kredensial RPC tidak pernah muncul di UI atau log.</li>
        </ul>
        <p><b>Opsional:</b> node tidak wajib untuk menyelesaikan level ini. Panduan memasang dan menjalankan Bitcoin Core regtest di Windows ada di <code>docs\\regtest-windows.md</code> (Anda yang memasangnya; aplikasi tidak mengubah pengaturan sistem). Setelah node berjalan, gunakan studio mode “Node regtest lokal”: tambang blok ke alamat multisig, susun PSBT, tandatangani, finalisasi, siarkan, lalu tambang 1 blok untuk konfirmasi.</p>
        <p><b>Verifikasi sendiri:</b> widget di bawah mengambil header dan daftar txid sebuah blok dari node, lalu <i>menghitung ulang</i> hash blok, memeriksa proof of work, dan membangun akar Merkle di browser; tidak cukup “percaya” jawaban node.</p>`,
      widget: "nodelab",
      behindTheScenes: `<p>Backend memanggil JSON-RPC <code>getblockchaininfo</code> (chain harus <code>regtest</code>, selain itu ditolak), <code>getblockhash</code>, <code>getblockheader</code> (hex), <code>getblock</code> (verbosity 1), <code>scantxoutset</code> untuk mencari koin pada alamat tanpa dompet node, <code>generatetoaddress</code> dan <code>sendrawtransaction</code>. Fungsi dompet node (mis. <code>sendtoaddress</code>, <code>dumpprivkey</code>) tidak pernah dipakai. Operasi tulis dimatikan bawaan (<code>ACADEMY_ALLOW_BROADCAST=1</code>) dan butuh kata konfirmasi; sebelum tiap panggilan chain diperiksa ulang. Diuji dengan node tiruan (transport HTTP tiruan); <b>belum diuji terhadap Bitcoin Core sungguhan</b> karena tidak terpasang di lingkungan pengembangan.</p>`,
    },
  ],
  exercises: [
    { id: "e-psbt", text: "Di studio (mode simulasi), buat kunci 2-dari-3, susun PSBT, tandatangani sebagai penanda tangan 1 dan 3 pada salinan terpisah, gabungkan, finalisasi. Catat txid, ukuran nyata vs perkiraan, dan fee rate efektif. Lalu coba finalisasi dengan hanya 1 tanda tangan dan jelaskan mengapa tombol tidak aktif." },
    { id: "e-skema", text: "Ganti skema ke 1-dari-3 dan 3-dari-3. Catat vsize satu input pada masing-masing dan jelaskan selisihnya dari jumlah tanda tangan di witness. Bandingkan dengan P2WPKH." },
    { id: "e-sighash", text: "Jalankan lab sighash tiga kali. Untuk SIGHASH_NONE dan SIGHASH_SINGLE|ANYONECANPAY tuliskan perubahan mana yang tetap valid dan skenario nyata yang berbahaya atau berguna." },
    { id: "e-bip143", text: "Jelaskan dengan kata sendiri mengapa BIP143 mengikat nilai koin dalam sighash dan apa yang bisa salah pada sighash legacy bagi dompet perangkat keras." },
    { id: "e-regtest", text: "(Opsional, Anda kerjakan sendiri) Pasang Bitcoin Core menurut docs\\regtest-windows.md, jalankan regtest, tambang 101 blok ke alamat multisig dari studio, susun dan siarkan transaksi multisig ke alamat bcrt lain, tambang 1 blok, lalu verifikasi bloknya di widget node. Catat txid dan tinggi blok." },
    { id: "e-node", text: "Tulis (3–5 kalimat) apa yang Anda percayai saat memakai explorer publik dibanding node sendiri, dan hal apa yang tetap Anda percayai pada node (mis. perangkat lunak yang diunduh, peer)." },
  ],
  checklist: [
    { id: "c-roles", text: "Saya bisa menyebutkan peran PSBT (Creator, Updater, Signer, Combiner, Finalizer, Extractor) dan apa yang dilakukan tiap peran." },
    { id: "c-nokey", text: "Saya bisa menjelaskan mengapa PSBT aman dipindahkan antar perangkat dan apa yang harus diperiksa penanda tangan sebelum menandatangani." },
    { id: "c-sighash", text: "Saya bisa menjelaskan isi sighash BIP143 dan perbedaan jenis ALL, NONE, SINGLE, dan ANYONECANPAY." },
    { id: "c-multisig", text: "Saya bisa menghitung perkiraan vsize input multisig m-dari-n dan menjelaskan konsekuensi privasinya." },
    { id: "c-node", text: "Saya bisa menjelaskan apa yang diverifikasi full node dan perbedaan regtest dengan signet/testnet4." },
    { id: "c-verif", text: "Saya bisa menjelaskan cara memeriksa sendiri sebuah blok: hash header, target proof of work, dan akar Merkle." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Mengapa PSBT aman dibagikan ke penanda tangan lain?",
      options: ["Karena dienkripsi", "Karena tidak berisi kunci privat, hanya transaksi, data UTXO, dan tanda tangan sebagian", "Karena hanya berlaku di regtest", "Karena tanda tangannya kedaluwarsa"],
      answer: 1,
      why: "PSBT hanya membawa data publik dan tanda tangan; kunci privat tidak pernah masuk ke dalamnya.",
    },
    {
      id: "q2",
      q: "Dalam alur 2-dari-3, apa tugas Combiner?",
      options: ["Menandatangani dengan semua kunci", "Menggabungkan tanda tangan sebagian dari salinan-salinan PSBT menjadi satu PSBT", "Menyiarkan transaksi", "Menghitung fee"],
      answer: 1,
      why: "Tiap penanda tangan bekerja pada salinannya sendiri; Combiner menyatukan hasilnya sebelum finalisasi.",
    },
    {
      id: "q3",
      q: "Apa yang tambahan di BIP143 dibanding sighash legacy, yang melindungi dompet perangkat keras?",
      options: ["Nilai koin yang dibelanjakan ikut ditandatangani", "Tanda tangan lebih pendek", "Tidak butuh kunci publik", "Fee otomatis"],
      answer: 0,
      why: "Dengan nilai input ikut di sighash, penanda tangan yang diberi nilai palsu menghasilkan tanda tangan tak valid, sehingga fee tak bisa disamarkan.",
    },
    {
      id: "q4",
      q: "Tanda tangan dengan SIGHASH_NONE. Apa yang terjadi bila pihak lain mengganti output?",
      options: ["Tanda tangan batal", "Tanda tangan tetap valid, karena output tidak terkunci", "Transaksi otomatis ditolak oleh pengirim", "Fee berubah menjadi nol"],
      answer: 1,
      why: "NONE hanya mengunci input; output bebas diubah oleh siapa pun yang memegang tanda tangan, maka berbahaya.",
    },
    {
      id: "q5",
      q: "Apa yang dikunci SIGHASH_ALL | ANYONECANPAY?",
      options: ["Semua input dan semua output", "Hanya input ini dan semua output", "Hanya output pertama", "Tidak ada"],
      answer: 1,
      why: "ANYONECANPAY melepas input lain dari komitmen, sementara ALL tetap mengunci semua output. Dipakai pada pendanaan kolaboratif.",
    },
    {
      id: "q6",
      q: "Mengapa witness multisig diawali elemen kosong (OP_0)?",
      options: ["Untuk menyimpan nonce", "Karena bug off-by-one OP_CHECKMULTISIG yang mengambil satu item ekstra dari stack", "Sebagai penanda SegWit", "Untuk mengurangi ukuran"],
      answer: 1,
      why: "OP_CHECKMULTISIG membuang satu elemen berlebih; elemen kosong ini harus disediakan agar skrip valid (BIP147 mewajibkannya kosong).",
    },
    {
      id: "q7",
      q: "Mengapa hadiah blok di regtest tak bisa langsung dibelanjakan setelah satu blok?",
      options: ["Karena kesulitannya rendah", "Karena coinbase butuh 100 konfirmasi sebelum bisa dibelanjakan", "Karena alamatnya bcrt", "Karena fee nol"],
      answer: 1,
      why: "Aturan kematangan coinbase berlaku juga di regtest, maka tambang ≥ 101 blok untuk membuka hadiah pertama.",
    },
    {
      id: "q8",
      q: "Apa yang Anda periksa sendiri saat “memverifikasi blok” di widget node?",
      options: ["Hanya tinggi blok", "Hash header = SHA-256d header, hash ≤ target dari bits, dan akar Merkle dari semua txid cocok dengan header", "Saldo semua alamat", "Alamat penambang"],
      answer: 1,
      why: "Tiga pemeriksaan itu cukup untuk membuktikan header sah dan daftar transaksinya terikat ke header tersebut.",
    },
  ],
  sources: [
    { label: "BIP174: Partially Signed Bitcoin Transaction Format", url: "https://github.com/bitcoin/bips/blob/master/bip-0174.mediawiki" },
    { label: "BIP143: Transaction Signature Verification for Version 0 Witness Program", url: "https://github.com/bitcoin/bips/blob/master/bip-0143.mediawiki" },
    { label: "BIP147: Dealing with dummy stack element malleability", url: "https://github.com/bitcoin/bips/blob/master/bip-0147.mediawiki" },
    { label: "BIP67: Deterministic Pay-to-script-hash multi-signature addresses", url: "https://github.com/bitcoin/bips/blob/master/bip-0067.mediawiki" },
    { label: "Bitcoin Core: docs PSBT", url: "https://github.com/bitcoin/bitcoin/blob/master/doc/psbt.md" },
    { label: "Bitcoin Core: RPC generatetoaddress dan scantxoutset", url: "https://developer.bitcoin.org/reference/rpc/generatetoaddress.html" },
    { label: "Bitcoin Core: rilis dan unduhan resmi", url: "https://bitcoincore.org/en/download/" },
  ],
};
