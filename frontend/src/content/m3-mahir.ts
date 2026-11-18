import type { LevelContent } from "./types";

export const m3Mahir: LevelContent = {
  module: "m3",
  level: "mahir",
  title: "Modul 3 · Mahir: ukuran, fee, coin selection, RBF/CPFP, dan status transaksi",
  intro:
    "Level ini membahas keputusan ekonomi di balik sebuah transaksi: berapa besar ukurannya (vbyte dan weight), berapa fee yang pantas menurut keadaan mempool, koin mana yang sebaiknya dipakai, dan apa yang dilakukan bila transaksi macet (RBF dan CPFP). Anda juga melacak transaksi dari mempool sampai terkonfirmasi. Semua demo kunci memakai koin tiruan; pelacakan dan estimasi fee hanya membaca data publik.",
  sections: [
    {
      id: "ukuran",
      title: "1. Ukuran transaksi: byte, weight, dan vbyte",
      html: `
        <p><b>Analogi:</b> ongkos kirim dihitung dari volume paket, bukan nilai isinya. Fee Bitcoin pun dihitung dari <i>ukuran</i> transaksi, bukan jumlah yang dikirim.</p>
        <p><b>Istilah teknis:</b></p>
        <ul>
          <li><b>weight</b> = 4 × byte tanpa witness + byte witness (satuan WU). Batas blok: 4.000.000 WU.</li>
          <li><b>vsize</b> (vbyte) = ceil(weight / 4). <b>fee = fee rate (sat/vB) × vsize.</b></li>
          <li>Byte witness “didiskon” menjadi ¼, itulah sebabnya SegWit lebih murah: satu input P2PKH ≈ 148 vB, P2SH-P2WPKH ≈ 91 vB, P2WPKH ≈ 68 vB, P2TR (jalur kunci) ≈ 57,5 vB.</li>
          <li>Output: P2WPKH 31 vB, P2PKH 34 vB, P2SH 32 vB, P2WSH dan P2TR 43 vB. Overhead transaksi ≈ 10,5 vB.</li>
        </ul>
        <p><b>Coba:</b> ubah komposisi input dan output, bandingkan jenis input, dan tempelkan hex transaksi nyata untuk membandingkan perkiraan dengan ukuran sebenarnya.</p>`,
      widget: "txsize",
      behindTheScenes: `<p>Perkiraan ini memakai tanda tangan ECDSA terbesar (72 byte); tanda tangan nyata sering 71 byte (selisih 1 WU). Hasilnya dicocokkan dengan transaksi buatan sendiri dari level Menengah (562 WU = 141 vB untuk 1 input + 2 output P2WPKH) dan dengan angka yang dikenal (192 byte untuk 1 input + 1 output P2PKH; 111 vB untuk 1 input + 1 output P2TR).</p>`,
    },
    {
      id: "fee",
      title: "2. Estimasi fee dari mempool",
      html: `
        <p><b>Analogi:</b> lelang tempat di bus yang berangkat tiap ±10 menit. Kursinya terbatas (±1.000.000 vbyte per blok), jadi penumpang yang menawar tertinggi naik duluan.</p>
        <p><b>Istilah teknis:</b> penambang mengisi blok dari transaksi dengan fee rate tertinggi. Explorer menyusun <i>blok proyeksi</i> dari mempool saat ini; batas bawah fee rate tiap blok proyeksi adalah tarif minimum agar masuk blok itu.
        Estimasi (cepat, 30 menit, 1 jam, ekonomi) hanyalah tebakan berdasarkan keadaan sekarang: ia berubah tiap blok dan tidak menjamin apa pun.</p>
        <p><b>Catatan jaringan uji:</b> di signet dan testnet4 koin tidak bernilai, jadi persaingan fee hampir tidak ada dan estimasi biasanya serendah minimum. Gunakan tombol <b>simulasi</b> untuk melihat bagaimana mempool yang sibuk mengubah biaya dan waktu tunggu.</p>
        <p><b>Coba:</b> muat estimasi nyata, lalu lihat simulasi mempool sibuk, dan perhatikan di blok mana fee rate Anda masuk.</p>`,
      widget: "feemarket",
      behindTheScenes: `<p>Data nyata dibaca backend dari API mempool.space (<code>/v1/fees/recommended</code> dan <code>/v1/fees/mempool-blocks</code>) dengan cadangan <code>/fee-estimates</code> bila tidak tersedia, dan diuji terhadap signet dan testnet4. Minimum relay fee: 0,1 sat/vB di Bitcoin Core 30+, 1 sat/vB di versi lama; fee di bawah itu tidak diteruskan node.</p>`,
    },
    {
      id: "koin",
      title: "3. Strategi coin selection dan batas dust",
      html: `
        <p><b>Analogi:</b> memilih lembaran uang untuk membayar. Pakai satu lembaran besar (kembalian banyak), banyak receh (ribet dan mahal), atau pas tanpa kembalian (paling rapi bila ada).</p>
        <p><b>Istilah teknis:</b> memilih koin adalah masalah optimasi: minimalkan fee <i>sekarang</i> dan <i>kelak</i>, jaga privasi, dan hindari debu.</p>
        <ul>
          <li><b>Nilai efektif</b> koin = nilai − fee untuk membelanjakannya. Koin yang nilai efektifnya ≤ 0 tidak layak dipakai pada tarif itu.</li>
          <li><b>Dust (debu)</b>: output yang lebih kecil dari biaya membelanjakannya ditolak node. Batas standar (pada 3 sat/vB): P2WPKH 294 sat, P2PKH 546 sat. Kembalian di bawah batas dijadikan fee.</li>
          <li><b>Waste</b>: ukuran gabungan biaya input (fee sekarang dibanding perkiraan fee jangka panjang) dan biaya kembalian atau kelebihan. Makin kecil makin hemat.</li>
          <li><b>Branch-and-Bound</b> mencari kombinasi yang <i>pas</i> tanpa kembalian; bila tidak ada, dompet memakai strategi lain (mis. undian acak).</li>
        </ul>
        <p><b>Privasi:</b> input yang digabung dianggap milik satu orang, dan output kembalian sering dapat dikenali, jadi strategi juga berdampak pada kerahasiaan.</p>
        <p><b>Coba:</b> jalankan keempat prasetel (fee tinggi, fee rendah, banyak koin kecil, ada kombinasi pas) dan perhatikan strategi mana yang unggul.</p>`,
      widget: "coinselect",
      behindTheScenes: `<p>Implementasi di sini mengikuti ide Branch-and-Bound Murch yang dipakai Bitcoin Core: urutkan koin menurut nilai efektif, telusuri dengan pemangkasan (sisa tidak cukup, melewati jendela biaya kembalian, atau sudah lebih boros dari solusi terbaik), dan pilih waste terkecil. Fee akhir dihitung dari vsize bulat seperti node: fee = ceil(fee rate × vsize). Undian acak memakai generator berbenih agar hasilnya bisa dites.</p>`,
    },
    {
      id: "rbfcpfp",
      title: "4. Transaksi macet: RBF dan CPFP",
      html: `
        <p><b>Analogi:</b> RBF: Anda menarik surat yang tertahan lalu mengirim ulang dengan perangko lebih mahal. CPFP: penerima menambah “bonus” lewat surat kedua yang bergantung pada surat pertama, sehingga kantor pos mengambil keduanya sekaligus.</p>
        <p><b>Istilah teknis:</b></p>
        <ul>
          <li><b>RBF (BIP125)</b>: mengganti transaksi di mempool dengan yang membelanjakan koin yang sama dan fee lebih tinggi. Aturan: fee absolut lebih besar, fee rate lebih tinggi, tambahan fee menutup bandwidth penggantian (incremental relay fee × vsize), tidak menambah input belum terkonfirmasi, dan tidak mengusir lebih dari 100 transaksi. Transaksi memberi sinyal lewat <code>sequence &lt; 0xfffffffe</code>; sejak Bitcoin Core 28 <b>full-RBF</b> aktif bawaan sehingga sinyal tidak lagi diwajibkan di node itu.</li>
          <li><b>CPFP</b>: transaksi anak yang membelanjakan output induk membayar fee tinggi agar <i>paket</i> menarik: fee rate paket = (fee induk + fee anak) / (vsize induk + vsize anak).</li>
        </ul>
        <p><b>Coba:</b> di lab, naikkan fee dengan RBF (lihat tiap aturan lulus), lakukan eksperimen fee naik terlalu kecil dan tanpa sinyal, lalu buat anak CPFP dan lihat fee rate paketnya.</p>`,
      widget: "rbfcpfp",
      behindTheScenes: `<p>Lab ini sungguh menyusun dan menandatangani transaksi asli, pengganti, induk, dan anak (kunci acak sesaat dan koin tiruan, tanpa jaringan). Aturan RBF diuji satu per satu, fee minimum penggantian dan fee anak CPFP dihitung dengan rumus yang sama dengan dokumentasi kebijakan Bitcoin Core. Aturan ini adalah <i>kebijakan relay</i>, bukan konsensus: versi node berbeda bisa berbeda.</p>`,
    },
    {
      id: "status",
      title: "5. Dari mempool sampai terkonfirmasi: melacak status transaksi",
      html: `
        <p><b>Analogi:</b> melacak paket: dikirim, di gudang transit, di kantor tujuan, diterima dan tanda tangan 6 kali.</p>
        <p><b>Istilah teknis:</b> setelah disiarkan, transaksi berada di <b>mempool</b> (0 konfirmasi) sampai penambang memasukkannya ke blok (<b>1 konfirmasi</b>). Tiap blok baru menambah satu. Pelacak membaca tinggi blok dan status transaksi dari explorer, menghitung fee rate (fee / vsize), menampilkan sinyal RBF dan paket CPFP, dan memperkirakan di blok proyeksi mana transaksi yang masih di mempool akan masuk.</p>
        <p>Bila transaksi “tidak ditemukan”, kemungkinannya: belum disiarkan, dibuang dari mempool (fee terlalu rendah atau kedaluwarsa), diganti (RBF), atau jaringan yang dipilih salah (signet vs testnet4).</p>
        <p><b>Latihan akhir:</b> lacak transaksi yang Anda siarkan sendiri di level Menengah sampai terkonfirmasi. Contoh nyata yang sudah terkonfirmasi tersedia lewat tombol contoh.</p>`,
      widget: "txstatus",
      behindTheScenes: `<p>Backend memanggil <code>/tx/{txid}</code>, <code>/blocks/tip/height</code>, dan (opsional) <code>/v1/cpfp/{txid}</code>. Hanya txid dan nama jaringan yang dikirim; log tidak mencatat txid. Pemantauan otomatis tiap 30 detik berhenti pada 6 konfirmasi atau setelah 40 kali cek agar tidak membebani explorer.</p>`,
    },
  ],
  exercises: [
    { id: "e-size", text: "Di kalkulator ukuran, bandingkan 2 input dengan 2 output P2WPKH di jenis input P2PKH, P2SH-P2WPKH, P2WPKH, dan P2TR. Tuliskan vbyte dan fee tiap jenis pada 20 sat/vB dan jelaskan mengapa perbedaannya muncul dari witness." },
    { id: "e-fee", text: "Muat estimasi fee nyata di signet dan di testnet4, lalu nyalakan simulasi mempool sibuk. Bandingkan fee untuk 141 vbyte. Jelaskan mengapa estimasi di jaringan uji berbeda dari simulasi, dan di blok proyeksi mana fee rate 5 sat/vB masuk pada simulasi sibuk." },
    { id: "e-koin", text: "Jalankan prasetel ‘Ada kombinasi pas’, ‘Fee tinggi’, dan ‘Banyak koin kecil’. Untuk tiap kasus tulis strategi dengan waste terkecil, strategi dengan input paling sedikit, dan mengapa keduanya bisa berbeda." },
    { id: "e-rbf", text: "Di lab RBF, naikkan fee dari 1 ke 5 sat/vB lalu jalankan ‘fee naik terlalu kecil’ dan ‘tanpa sinyal RBF’ (dengan full-RBF mati dan menyala). Catat aturan mana yang gagal, dan jelaskan perbedaan incremental relay 0,1 vs 1 sat/vB." },
    { id: "e-cpfp", text: "Di lab CPFP, buat induk 1 sat/vB dengan target paket 10 sat/vB. Catat fee anak, vsize, dan fee rate paket. Lalu naikkan target ke 30 sat/vB dan jelaskan mengapa fee anak naik jauh lebih besar daripada fee induk." },
    { id: "e-lacak", text: "(Anda kerjakan sendiri) Lacak txid transaksi yang Anda siarkan di level Menengah. Catat waktu dari tersiar sampai 1 dan 6 konfirmasi, fee rate, dan apakah ada sinyal RBF. Tulis ringkasan alur ‘dari koin sampai konfirmasi’ dengan kata-kata sendiri." },
  ],
  checklist: [
    { id: "c-vsize", text: "Saya bisa menjelaskan weight, vsize, dan mengapa witness didiskon, serta menghitung fee dari fee rate × vsize." },
    { id: "c-pasar", text: "Saya bisa menjelaskan blok proyeksi mempool dan batas estimasi fee." },
    { id: "c-dust", text: "Saya bisa menjelaskan batas dust dan nilai efektif sebuah koin." },
    { id: "c-select", text: "Saya bisa menjelaskan kelebihan dan kekurangan beberapa strategi coin selection, termasuk waste dan privasi." },
    { id: "c-rbf", text: "Saya bisa menyebutkan aturan penggantian RBF dan perbedaan opt-in RBF dengan full-RBF." },
    { id: "c-cpfp", text: "Saya bisa menghitung fee anak CPFP dan fee rate paket." },
    { id: "c-status", text: "Saya bisa menjelaskan tahap transaksi dari mempool sampai terkonfirmasi dan arti ‘tidak ditemukan’." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Mengapa transaksi SegWit membayar fee lebih sedikit daripada legacy untuk jumlah input sama?",
      options: ["Byte witness dihitung ¼ dalam weight, sehingga vsize lebih kecil", "SegWit tidak memakai tanda tangan", "Penambang mendapat subsidi untuk SegWit", "SegWit memakai fee rate yang lebih rendah"],
      answer: 0,
      why: "weight = 4 × byte non-witness + byte witness. Tanda tangan di witness hanya dihitung ¼, jadi vsize (dan fee) lebih kecil.",
    },
    {
      id: "q2",
      q: "Transaksi 141 vbyte dengan fee rate 5 sat/vB membayar berapa fee?",
      options: ["141 sat", "564 sat", "705 sat", "1.410 sat"],
      answer: 2,
      why: "fee = ceil(5 × 141) = 705 sat.",
    },
    {
      id: "q3",
      q: "Apa arti “blok proyeksi +2” dari batas bawah fee rate 3 sat/vB?",
      options: ["Transaksi di bawah 3 sat/vB pasti ditolak", "Transaksi ≥ 3 sat/vB (tetapi di bawah blok +1) kemungkinan masuk blok kedua dari sekarang, bila mempool tidak berubah", "Blok +2 sudah ditambang", "Fee rate akan turun menjadi 3"],
      answer: 1,
      why: "Proyeksi menyusun mempool saat ini menjadi blok-blok masa depan. Hasilnya perkiraan yang berubah tiap ada transaksi atau blok baru.",
    },
    {
      id: "q4",
      q: "Apa yang dimaksud nilai efektif sebuah koin?",
      options: ["Nilainya dalam rupiah", "Nilai koin dikurangi fee untuk membelanjakannya pada tarif saat ini", "Jumlah konfirmasinya", "Nilai setelah dibagi dua"],
      answer: 1,
      why: "Koin kecil bisa lebih mahal dibelanjakan daripada nilainya pada fee tinggi (nilai efektif ≤ 0).",
    },
    {
      id: "q5",
      q: "Keunggulan Branch-and-Bound bila menemukan kombinasi pas?",
      options: ["Memakai input terbanyak", "Selalu memilih koin tertua", "Tidak memerlukan tanda tangan", "Tidak ada output kembalian: hemat biaya membuat dan membelanjakannya kelak, dan lebih sulit dilacak"],
      answer: 3,
      why: "Tanpa kembalian tidak ada output yang bisa dikenali sebagai ‘sisa’, dan tidak ada biaya kembalian.",
    },
    {
      id: "q6",
      q: "Fee transaksi asli 1.000 sat (200 vB). Penggantian RBF 205 vB dengan fee 1.050 sat ditolak pada incremental relay 1 sat/vB. Mengapa?",
      options: ["Fee kurang dari fee asli", "Tambahan 50 sat < 205 sat yang dibutuhkan untuk membayar bandwidth penggantian", "Penggantian tidak boleh lebih besar", "Sinyal RBF tidak ada"],
      answer: 1,
      why: "Aturan 4: tambahan fee harus ≥ incremental relay fee × vsize pengganti (1 × 205 = 205 sat). Hanya naik 50 sat, jadi ditolak (pada 0,1 sat/vB cukup 21 sat).",
    },
    {
      id: "q7",
      q: "Induk 200 vB berfee 200 sat. Anak 150 vB. Berapa fee anak agar paket mencapai 10 sat/vB?",
      options: ["1.500 sat", "2.000 sat", "3.300 sat", "3.500 sat"],
      answer: 2,
      why: "Total paket = 10 × (200 + 150) = 3.500 sat; dikurangi fee induk 200 sat = 3.300 sat untuk anak.",
    },
    {
      id: "q8",
      q: "Pelacak menjawab “transaksi tidak ditemukan”. Mana yang BUKAN penyebab yang mungkin?",
      options: ["Belum pernah disiarkan", "Dibuang dari mempool karena fee terlalu rendah", "Menggunakan jaringan yang salah (signet vs testnet4)", "Transaksi sudah punya 6 konfirmasi"],
      answer: 3,
      why: "Transaksi terkonfirmasi tetap ditemukan di explorer. Tiga penyebab lainnya adalah alasan umum transaksi tidak tampak.",
    },
  ],
  sources: [
    { label: "BIP141: Segregated Witness (weight dan vsize)", url: "https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki" },
    { label: "BIP125: Opt-in Full Replace-by-Fee Signaling", url: "https://github.com/bitcoin/bips/blob/master/bip-0125.mediawiki" },
    { label: "Bitcoin Core: kebijakan penggantian mempool (mempool-replacements)", url: "https://github.com/bitcoin/bitcoin/blob/master/doc/policy/mempool-replacements.md" },
    { label: "Bitcoin Optech: Replace-by-Fee", url: "https://bitcoinops.org/en/topics/replace-by-fee/" },
    { label: "Bitcoin Optech: Child Pays For Parent (CPFP)", url: "https://bitcoinops.org/en/topics/cpfp/" },
    { label: "Bitcoin Optech: Coin selection", url: "https://bitcoinops.org/en/topics/coin-selection/" },
    { label: "Bitcoin Core 30.0 (minrelaytxfee dan incremental relay 0,1 sat/vB)", url: "https://bitcoincore.org/en/releases/30.0/" },
    { label: "mempool.space REST API (fees dan mempool-blocks)", url: "https://mempool.space/docs/api/rest" },
  ],
};
