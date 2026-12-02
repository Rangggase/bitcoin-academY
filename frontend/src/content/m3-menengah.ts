import type { LevelContent } from "./types";

export const m3Menengah: LevelContent = {
  module: "m3",
  level: "menengah",
  title: "Modul 3 · Menengah: membuat, menandatangani, dan menyiarkan transaksi",
  intro:
    "Sekarang Anda membuat transaksi sendiri: memilih koin (UTXO), menentukan output, menghitung fee dan kembalian, menandatangani, lalu melihat raw transaction dalam hex dengan penjelasan tiap field. Penyiaran ke jaringan uji hanya terjadi setelah konfirmasi eksplisit Anda di layar, dan dimatikan secara bawaan di backend. Kunci dan seed tidak pernah keluar dari tab browser.",
  sections: [
    {
      id: "anatomi",
      title: "1. Anatomi transaksi: field demi field",
      html: `
        <p><b>Analogi:</b> formulir pemindahan uang dengan kolom tetap: dari koin mana, ke siapa, berapa, dan tanda tangan.</p>
        <p><b>Istilah teknis:</b> transaksi SegWit berisi:</p>
        <ol>
          <li><b>version</b> (4 byte): 2 memungkinkan locktime relatif.</li>
          <li><b>marker 00 dan flag 01</b>: menandakan format SegWit.</li>
          <li><b>input</b>: tiap input menunjuk koin lama lewat <i>txid</i> (disimpan terbalik) dan <i>vout</i>, ditambah <i>scriptSig</i> (kosong di SegWit native) dan <i>sequence</i>.</li>
          <li><b>output</b>: nilai dalam satoshi (8 byte little-endian) dan <i>scriptPubKey</i> (syarat membelanjakannya).</li>
          <li><b>witness</b>: per input, tanda tangan dan kunci publik (di luar txid).</li>
          <li><b>locktime</b>: kapan transaksi paling cepat boleh masuk blok.</li>
        </ol>
        <p><b>Coba:</b> urai contoh resmi dari dokumen BIP143, atau tempel hex transaksi apa pun (misalnya dari explorer). Arahkan kursor ke tiap potongan berwarna untuk penjelasan.</p>`,
      widget: "txdecoder",
      behindTheScenes: `<p><b>txid</b> = SHA-256 ganda dari serialisasi <i>tanpa</i> witness (ditampilkan terbalik); <b>wtxid</b> memakai serialisasi lengkap. <b>vsize</b> = ceil(bobot/4) dengan bobot = 3 × ukuran tanpa witness + ukuran penuh, sehingga byte witness “didiskon” menjadi seperempat. Contoh BIP143 di sini adalah vektor resmi yang juga dipakai untuk menguji sighash di Modul 2 Expert.</p>`,
    },
    {
      id: "fee",
      title: "2. Dari koin ke transaksi: input, output, kembalian, dan fee",
      html: `
        <p><b>Analogi:</b> membayar dengan lembaran uang: lembaran dihabiskan utuh, penerima menerima jumlahnya, Anda menerima kembalian, dan sisa kecil menjadi “biaya jasa” untuk penambang.</p>
        <p><b>Istilah teknis:</b></p>
        <ul>
          <li><b>Input</b> menghabiskan UTXO secara utuh. Total input ≥ total output.</li>
          <li><b>Kembalian (change)</b> adalah output ke alamat Anda sendiri senilai <code>input − pembayaran − fee</code>. Dompet yang baik memakai alamat kembalian terpisah (rantai 1 di BIP44/84).</li>
          <li><b>Fee</b> = total input − total output. Ia <i>tidak tertulis</i> di transaksi; penambang mengambil selisihnya.</li>
          <li><b>Fee rate</b> (sat/vbyte) × <b>vsize</b> = fee. Satu input P2WPKH ≈ 68 vB, satu output P2WPKH ≈ 31 vB, overhead ≈ 10,5 vB, jadi 1 input + 2 output ≈ 141 vB.</li>
          <li><b>Batas debu (dust)</b>: output terlalu kecil tidak ekonomis dan ditolak node (P2WPKH 294 sat, P2PKH 546 sat). Kembalian sekecil itu biasanya dijadikan fee.</li>
          <li><b>Minimum relay fee</b>: node menolak fee rate terlalu rendah. Bitcoin Core 30 menurunkannya dari 1 menjadi 0,1 sat/vB, tetapi node yang lebih lama masih meminta 1 sat/vB. Memakai ≥ 1 sat/vB aman di mana-mana.</li>
        </ul>`,
      behindTheScenes: `<p>Penyusun transaksi di sini menghitung fee dari <b>vsize sebenarnya</b> setelah menandatangani (tanda tangan DER panjangnya 70–72 byte, jadi ukuran bisa bergeser 1 byte), lalu mengulang hingga stabil. Tarif efektif selalu ≥ tarif yang diminta. Strategi pemilihan koin yang lebih baik (privasi, biaya jangka panjang) dibahas di level Mahir.</p>`,
    },
    {
      id: "buat",
      title: "3. Membuat, menandatangani, dan memeriksa transaksi",
      html: `
        <p>Widget di bawah memandu seluruh alur. Langkah praktisnya:</p>
        <ol>
          <li><b>Dompet:</b> buat dompet uji baru (atau pulihkan 12 kata uji). Anda mendapat alamat penerimaan <code>tb1q…</code>.</li>
          <li><b>Koin:</b> untuk berlatih tanpa dana, pakai <i>koin simulasi</i>. Untuk transaksi nyata di jaringan uji, minta koin dari faucet (isi hanya alamat), tunggu 1 konfirmasi, lalu muat koin dari explorer.</li>
          <li><b>Output dan fee:</b> isi alamat tujuan, jumlah, dan fee rate. Untuk latihan aman, kirim ke “alamat latihan milik saya”: dana tetap milik Anda.</li>
          <li><b>Susun dan tandatangani:</b> lihat ringkasan, hex berwarna, dan hasil verifikasi tanda tangan.</li>
          <li><b>Mode eksperimen:</b> sengaja membuat fee 0, output debu, jumlah melebihi saldo, alamat mainnet, atau tanda tangan rusak, dan baca error yang dijelaskan.</li>
        </ol>
        <p>Penyiaran adalah langkah <b>terakhir dan terpisah</b>: tombol “Tinjau dan siarkan” membuka layar konfirmasi fokus penuh (jaringan, penerima, jumlah, fee, total). Di sana Anda mencentang “Saya mengerti ini jaringan uji”, mengetik kata konfirmasi, lalu menekan Siarkan. Selain itu penyiaran dimatikan bawaan di backend; Anda yang memutuskan mengaktifkannya.</p>`,
      widget: "txbuilder",
      behindTheScenes: `<p>Tanda tangan memakai ECDSA dengan nonce deterministik RFC 6979 dan bentuk low-S, atas sighash BIP143 (SegWit v0). Tanda tangan buatan sendiri dicocokkan dengan vektor resmi BIP143, diverifikasi ulang secara lokal, dan dengan pustaka noble. Kunci diturunkan dari mnemonic (BIP84, jaringan uji); koin dari alamat penerimaan dan alamat kembalian dapat ditandatangani, masing-masing dengan kuncinya sendiri.</p>`,
    },
    {
      id: "sighash",
      title: "4. Sighash: mengapa tanda tangan mengikat seluruh isi transaksi",
      html: `
        <p><b>Analogi:</b> menandatangani di atas cek yang sudah lengkap terisi. Jika ada yang mengubah jumlah atau penerima setelahnya, tanda tangan itu tidak berlaku lagi.</p>
        <p><b>Istilah teknis:</b> yang ditandatangani bukan hex transaksi itu sendiri, tetapi <i>sighash</i>: hash dari ringkasan versi, semua input (outpoint dan sequence), semua output, <b>nilai koin yang dibelanjakan</b>, scriptCode, locktime, dan jenis sighash. Dengan <code>SIGHASH_ALL</code> (nilai 01 di akhir tanda tangan), semuanya terkunci.
        Memasukkan nilai koin ke sighash (BIP143) mencegah dompet perangkat keras tertipu soal jumlah input.</p>
        <p><b>Coba:</b> di widget, tekan “rusak 1 byte tanda tangan” dan perhatikan: txid tidak berubah (witness tidak masuk txid) tetapi wtxid berubah dan verifikasi gagal.</p>`,
      behindTheScenes: `<p>Jenis sighash lain (NONE, SINGLE, ANYONECANPAY) mengunci lebih sedikit dan dipakai pada kontrak khusus. Vektor resmi BIP143 untuk SIGHASH_SINGLE dan OP_CODESEPARATOR sudah diuji di Modul 2 Expert. Sighash Taproot (BIP341) berbeda dan dibahas di level Expert.</p>`,
    },
    {
      id: "siar",
      title: "5. Menyiarkan dengan aman dan membaca penolakan node",
      html: `
        <p><b>Analogi:</b> mengirim surat tercatat: setelah dikirim tidak bisa ditarik, jadi periksa alamatnya dulu.</p>
        <p><b>Istilah teknis:</b> menyiarkan berarti menyerahkan hex bertanda tangan ke sebuah node; node memeriksa aturan konsensus dan kebijakan relay, lalu meneruskannya bila lolos. Aplikasi ini menyiarkan lewat explorer jaringan uji, hanya setelah konfirmasi eksplisit, dan backend memeriksa ulang bahwa <b>txid yang Anda konfirmasi sama</b> dengan txid transaksi yang dikirim.</p>
        <div class="table-scroll"><table class="grid">
          <thead><tr><th>Pesan node</th><th>Artinya</th><th>Cara memperbaiki</th></tr></thead>
          <tbody>
            <tr><td>min relay fee not met</td><td>Fee rate terlalu rendah</td><td>Naikkan fee rate (≥ 1 sat/vB aman)</td></tr>
            <tr><td>bad-txns-inputs-missingorspent</td><td>Koin tidak ada atau sudah dibelanjakan</td><td>Periksa jaringan dan UTXO; muat ulang koin</td></tr>
            <tr><td>dust</td><td>Ada output di bawah batas debu</td><td>Naikkan jumlah atau gabungkan ke fee</td></tr>
            <tr><td>mandatory-script-verify-flag-failed</td><td>Tanda tangan/skrip tidak valid</td><td>Periksa kunci dan nilai input yang ditandatangani</td></tr>
            <tr><td>txn-already-in-mempool</td><td>Transaksi sama sudah ada</td><td>Tidak perlu menyiarkan lagi</td></tr>
            <tr><td>txn-mempool-conflict</td><td>Koin yang sama dipakai transaksi lain</td><td>Tunggu atau gunakan RBF (Mahir)</td></tr>
          </tbody>
        </table></div>
        <p><b>Latihan akhir level ini:</b> buat transaksi nyata di signet dari koin faucet milik Anda ke alamat latihan Anda sendiri, aktifkan penyiaran di backend atas keputusan Anda, siarkan, lalu pantau sampai 1 konfirmasi di pemeriksa alamat. <b>Anda yang menyiarkannya; saya tidak.</b></p>`,
      behindTheScenes: `<p>Backend tidak pernah menandatangani apa pun dan tidak punya jalur yang menerima kunci. Endpoint penyiaran: dimatikan bawaan (<code>ACADEMY_ALLOW_BROADCAST=1</code> untuk mengaktifkan), menolak mainnet dan testnet3, mewajibkan kata konfirmasi, memeriksa bentuk transaksi dan txid, tidak mengulang permintaan otomatis, dan tidak mencatat hex di log. Penolakan node diterjemahkan ke penjelasan berbahasa Indonesia, dan teks aslinya tetap ditampilkan.</p>`,
    },
  ],
  exercises: [
    { id: "e-decode", text: "Urai contoh P2WPKH BIP143 yang bertanda tangan. Tuliskan fungsi tiap kelompok warna dan jelaskan mengapa txid tidak memuat witness. Lalu ubah satu huruf hex pada bagian witness dan lihat apa yang berubah pada txid dan wtxid." },
    { id: "e-susun", text: "Pakai koin simulasi 100.000 sat, kirim 30.000 sat ke alamat latihan dengan fee rate 2 sat/vB. Catat input, output, kembalian, fee, vsize, dan buktikan: input − output − kembalian = fee." },
    { id: "e-salah", text: "Jalankan semua tombol mode eksperimen (fee 0, fee 0,5, debu, melebihi saldo, mainnet, tanda tangan rusak). Untuk tiap kasus tuliskan pesan error, siapa yang menolak (aplikasi atau node), dan cara memperbaikinya." },
    { id: "e-vsize", text: "Tambah penerima kedua lalu susun ulang. Berapa vbyte yang bertambah dan mengapa? Bandingkan dengan perkiraan 31 vB per output P2WPKH dan 34 vB per output P2PKH." },
    { id: "e-nyata", text: "(Anda kerjakan sendiri) Dari koin faucet signet milik Anda, buat transaksi ke alamat latihan Anda sendiri, periksa ringkasan konfirmasi, lalu siarkan atas keputusan Anda. Catat txid dan waktu sampai 1 konfirmasi, lalu jelaskan seluruh alur dengan kata-kata sendiri." },
  ],
  checklist: [
    { id: "c-field", text: "Saya bisa menyebut field-field transaksi SegWit dan fungsinya." },
    { id: "c-txid", text: "Saya bisa menjelaskan beda txid dan wtxid dan mengapa witness tidak masuk txid." },
    { id: "c-fee", text: "Saya bisa menghitung fee dari input dan output, serta dari fee rate × vsize." },
    { id: "c-change", text: "Saya bisa menjelaskan kembalian, batas debu, dan mengapa kembalian debu dijadikan fee." },
    { id: "c-sighash", text: "Saya bisa menjelaskan apa yang diikat oleh sighash dan mengapa mengubah output membatalkan tanda tangan." },
    { id: "c-siar", text: "Saya bisa menjelaskan mengapa penyiaran butuh konfirmasi eksplisit dan arti beberapa pesan penolakan node." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Bagaimana fee sebuah transaksi ditentukan?",
      options: ["Dituliskan sebagai field di transaksi", "Ditentukan oleh penerima", "Selisih total input dan total output", "Ditetapkan tetap oleh jaringan"],
      answer: 2,
      why: "Fee tidak tertulis eksplisit. Penambang mengambil selisih input − output.",
    },
    {
      id: "q2",
      q: "Anda mengirim 30.000 sat dari satu koin 100.000 sat dengan fee 500 sat. Berapa kembaliannya?",
      options: ["69.500 sat", "70.000 sat", "99.500 sat", "30.500 sat"],
      answer: 0,
      why: "100.000 − 30.000 − 500 = 69.500 sat. Kembalian berupa koin baru di alamat Anda.",
    },
    {
      id: "q3",
      q: "Mengapa txid tidak berubah jika tanda tangan di witness diubah?",
      options: ["Karena txid dihitung dari serialisasi tanpa witness", "Karena tanda tangan tidak penting", "Karena txid memakai kunci publik", "Karena witness tidak dikirim ke node"],
      answer: 0,
      why: "txid = SHA-256 ganda dari serialisasi tanpa witness. wtxid memakai serialisasi lengkap sehingga berubah.",
    },
    {
      id: "q4",
      q: "Output 100 sat ke alamat P2WPKH ditolak node. Alasannya?",
      options: ["Alamat salah", "Fee terlalu besar", "Di bawah batas debu (294 sat untuk P2WPKH)", "Koin belum terkonfirmasi"],
      answer: 2,
      why: "Output yang lebih kecil dari biaya membelanjakannya dianggap debu dan tidak diteruskan node.",
    },
    {
      id: "q5",
      q: "Apa yang terkunci oleh SIGHASH_ALL?",
      options: ["Hanya output pertama", "Hanya kunci publik", "Hanya jumlah fee", "Semua input, semua output, nilai koin yang dibelanjakan, dan locktime"],
      answer: 3,
      why: "SIGHASH_ALL mengikat hampir seluruh isi transaksi, sehingga perubahan apa pun membatalkan tanda tangan.",
    },
    {
      id: "q6",
      q: "Satu input P2WPKH dan dua output P2WPKH kira-kira berapa vbyte?",
      options: ["±60 vB", "±141 vB", "±300 vB", "±1.000 vB"],
      answer: 1,
      why: "Overhead ≈ 10,5 + input ≈ 68 + dua output ≈ 62 = ±141 vbyte.",
    },
    {
      id: "q7",
      q: "Node menjawab “bad-txns-inputs-missingorspent”. Penyebab paling mungkin saat berlatih?",
      options: ["Fee terlalu kecil", "Koin tidak ada di jaringan itu (jaringan salah atau koin simulasi) atau sudah dibelanjakan", "Tanda tangan rusak", "Locktime belum tercapai"],
      answer: 1,
      why: "Input merujuk koin yang tidak ditemukan sebagai UTXO. Cek jaringan (signet vs testnet4) dan apakah koin benar-benar ada.",
    },
    {
      id: "q8",
      q: "Mengapa aplikasi meminta Anda mengetik kata konfirmasi sebelum menyiarkan?",
      options: ["Agar transaksi lebih cepat", "Agar penyiaran tidak terjadi tanpa disengaja karena tidak bisa dibatalkan", "Agar fee lebih murah", "Karena node mewajibkannya"],
      answer: 0,
      why: "Penyiaran tidak bisa ditarik kembali. Konfirmasi eksplisit memastikan Anda sengaja dan sudah memeriksa jaringan, penerima, jumlah, dan fee.",
    },
  ],
  sources: [
    { label: "BIP141: Segregated Witness (Consensus layer)", url: "https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki" },
    { label: "BIP143: Transaction Signature Verification for Version 0 Witness Program", url: "https://github.com/bitcoin/bips/blob/master/bip-0143.mediawiki" },
    { label: "BIP144: Segregated Witness (Peer Services)", url: "https://github.com/bitcoin/bips/blob/master/bip-0144.mediawiki" },
    { label: "BIP125: Opt-in Full Replace-by-Fee Signaling", url: "https://github.com/bitcoin/bips/blob/master/bip-0125.mediawiki" },
    { label: "Bitcoin Core 30.0 (catatan rilis: minrelaytxfee 0,1 sat/vB)", url: "https://bitcoincore.org/en/releases/30.0/" },
    { label: "Bitcoin Developer Guide: Transactions", url: "https://developer.bitcoin.org/devguide/transactions.html" },
    { label: "Bitcoin Core: dokumen kebijakan (policy)", url: "https://github.com/bitcoin/bitcoin/tree/master/doc/policy" },
  ],
};
