import type { LevelContent } from "./types";

export const m1Mahir: LevelContent = {
  module: "m1",
  level: "mahir",
  title: "Modul 1 · Mahir: konsensus dan jaringan",
  intro:
    "Di level Menengah Anda menambang dan merusak rantai di satu komputer. Bitcoin sesungguhnya adalah ribuan node yang tidak saling percaya, tersebar di seluruh dunia, dan menerima blok dengan jeda. Level ini membahas bagaimana mereka tetap sepakat: mempool tiap node, blok yang “kalah” (stale/orphan), reorganisasi rantai, aturan kerja terbanyak dan batas serangan 51%, penyesuaian kesulitan, serta halving. Simulasi di sini berjalan di browser Anda dan diberi label SIMULASI. Rumus retarget dan subsidi diuji dengan vektor resmi Bitcoin Core.",
  sections: [
    {
      id: "mempool-propagasi",
      title: "1. Mempool dan propagasi: tidak ada “satu” jaringan yang serentak",
      html: `
        <p><b>Analogi:</b> kabar yang menyebar dari mulut ke mulut. Setiap orang mendengar berita di waktu yang sedikit berbeda, dan dua kabar yang bertentangan bisa beredar bersamaan sebelum semua orang tahu mana yang lebih dulu.</p>
        <p><b>Istilah teknis:</b> setiap node menyimpan <i>mempool</i>-nya sendiri: daftar transaksi valid yang belum masuk blok. Tidak ada mempool global. Isinya bisa berbeda antar node karena transaksi menyebar dengan jeda, batas ukuran mempool bisa diatur (bawaan Bitcoin Core 300 MB), dan kebijakan relay (misalnya fee minimum) tidak sama di semua node.
        Blok baru juga menyebar dengan jeda. Bila dua penambang menemukan blok pada tinggi yang sama sebelum blok pertama sampai ke penambang kedua, terjadilah <b>fork sementara</b>.</p>
        <p><b>Coba (SIMULASI):</b> naikkan jeda propagasi dan lihat berapa banyak fork yang muncul dari ribuan blok. Bandingkan dengan perkiraan rumus.</p>`,
      widget: "stalesim",
      behindTheScenes: `<p>Model simulasi: waktu antarblok mengikuti distribusi eksponensial dengan rata-rata 600 detik, seperti proses Poisson. Fork terjadi bila blok berikutnya ditemukan oleh kelompok penambang <i>lain</i> dalam d detik. Perkiraannya ≈ 2·s·(1−s)·(1 − e<sup>−d/600</sup>).
      Model ini sengaja sederhana: jaringan asli punya banyak penambang, topologi peer yang rumit, dan jeda yang berbeda-beda.</p>
      <p>Jeda propagasi blok di jaringan nyata sudah jauh dipangkas oleh <i>compact block relay</i> (BIP152). Node hanya mengirim ringkasan blok, karena sebagian besar transaksinya sudah ada di mempool penerima. Inilah salah satu alasan mempool penting bagi kecepatan jaringan, bukan hanya bagi fee. Mempool dan pasar fee dibahas lebih rinci di Modul 3.</p>`,
    },
    {
      id: "fork-reorg",
      title: "2. Blok stale, orphan, dan reorganisasi rantai",
      html: `
        <p><b>Analogi:</b> dua regu memperpanjang dua cabang jalan. Begitu salah satu cabang lebih panjang, semua orang pindah ke cabang itu, dan pekerjaan di cabang yang ditinggalkan tidak terpakai.</p>
        <p><b>Istilah teknis:</b> setiap node mengikuti rantai valid dengan <b>total kerja terbanyak</b> (<i>most cumulative work</i>, bukan sekadar “terpanjang”). Bila dua ujung punya kerja sama, node tetap pada ujung yang <b>lebih dulu diterima</b> (first-seen).
        Saat cabang lain menjadi lebih berat, node melakukan <b>reorganisasi (reorg)</b>: melepas blok-blok di cabang lama, lalu menyambung blok cabang baru.</p>
        <ul>
          <li><b>Blok stale:</b> blok valid yang akhirnya tidak berada di rantai utama. Orang sering menyebutnya “orphan”, tetapi istilah itu kurang tepat.</li>
          <li><b>Blok orphan (arti sempit):</b> blok yang induknya belum diketahui node. Sejak Bitcoin Core 0.10 node mengunduh header lebih dulu (<i>headers-first</i>), sehingga kasus ini hampir tidak terjadi.</li>
          <li><b>Efek pada transaksi:</b> transaksi di blok yang dilepas kembali ke mempool, kecuali sudah ada di cabang baru. Transaksi coinbase blok stale <b>hilang</b>. Karena itulah hadiah blok baru boleh dibelanjakan setelah 100 konfirmasi (<i>coinbase maturity</i>).</li>
        </ul>
        <p><b>Coba (SIMULASI):</b> matikan siaran otomatis, siarkan pembayaran, lalu buat Penambang A dan B menemukan blok bersamaan. Atau jalankan skenario reorg 1 blok, lalu sebarkan blok <b>satu per satu</b> dan perhatikan konfirmasi pembayaran naik ke 1 lalu turun lagi ke 0.</p>`,
      widget: "forkrace",
      behindTheScenes: `<p>Di Bitcoin Core, pemilihan ujung rantai ada di <code>ActivateBestChain</code>. Blok dilepas dengan <code>DisconnectTip</code> dan transaksinya dikembalikan ke mempool bila masih valid, lalu blok cabang baru disambung dengan <code>ConnectTip</code>.
      Yang dibandingkan adalah <code>nChainWork</code>, yaitu jumlah kerja semua header (kira-kira 2<sup>256</sup>/(target+1) per blok). Di demo ini setiap blok bernilai kerja yang sama, jadi “terberat” sama dengan “terpanjang”.</p>
      <p>Satu konfirmasi berarti transaksi ada di blok ujung, dan blok itu masih bisa digantikan. Makin banyak blok menumpuk di atasnya, makin kecil peluang reorg sedalam itu terjadi secara alami.</p>`,
    },
    {
      id: "serangan-51",
      title: "3. Aturan kerja terbanyak dan batas serangan 51%",
      html: `
        <p><b>Analogi:</b> lomba lari estafet melawan seluruh dunia. Penyerang yang mulai tertinggal z blok hanya bisa menyusul bila ia berlari lebih cepat daripada gabungan semua pelari jujur.</p>
        <p><b>Istilah teknis:</b> penerima menunggu <i>z</i> konfirmasi. Penyerang dengan porsi hashrate <i>q</i> diam-diam menambang cabang tandingan yang tidak memuat pembayaran itu. Whitepaper bagian 11 menghitung peluang penyerang pernah menyusul: peluangnya turun <b>eksponensial</b> terhadap z selama q &lt; 50%. Bila q ≥ 50%, penyerang <b>pasti</b> menyusul cepat atau lambat. Itulah “serangan 51%”.</p>
        <p>Apa yang <b>bisa</b> dilakukan penyerang mayoritas: membatalkan (double spend) transaksinya sendiri, menolak memasukkan transaksi tertentu (sensor), dan membuat blok penambang lain menjadi stale.
        Apa yang <b>tidak bisa</b>: mencuri koin orang lain (tetap butuh tanda tangan), mencetak koin melebihi subsidi, atau mengubah aturan. Full node menolak blok yang tidak valid, berapa pun kerjanya.</p>
        <p><b>Coba:</b> hitung peluang untuk q = 10% dan q = 30% pada beberapa z, lalu bandingkan dengan simulasi Monte Carlo.</p>`,
      widget: "attack51",
      behindTheScenes: `<p>Rumus Nakamoto memakai dua langkah. Pertama, kemajuan penyerang selama z blok jujur didekati dengan distribusi Poisson λ = z·q/p. Kedua, peluang menyusul defisit sisa memakai rumus <i>gambler's ruin</i> (q/p)<sup>defisit</sup>.
      Hasil kalkulator ini dicocokkan dengan dua tabel di whitepaper sampai 7 desimal. Simulasi Monte Carlo memakai model yang sedikit berbeda (kemajuan per blok, binomial negatif), jadi hasilnya bisa sedikit berbeda dari rumus. Analisis lanjutan, misalnya Rosenfeld (2012), menunjukkan pendekatan Poisson agak meremehkan peluang penyerang.</p>
      <p>Model ini juga mengabaikan jeda jaringan, selfish mining, dan sewa hashrate. Topik-topik itu dibahas di level Expert.</p>`,
    },
    {
      id: "difficulty",
      title: "4. Penyesuaian kesulitan (difficulty adjustment)",
      html: `
        <p><b>Analogi:</b> termostat. Bila ruangan terlalu panas (blok terlalu cepat), termostat menaikkan kesulitan. Bila terlalu dingin (blok terlalu lambat), kesulitan diturunkan.</p>
        <p><b>Istilah teknis:</b> setiap <b>2016 blok</b>, setiap node menghitung sendiri target baru dari blok-blok yang sudah ia verifikasi:
        <code>target_baru = target_lama × waktu_aktual / 1.209.600 dtk</code> (14 hari = 2016 × 10 menit). Waktu aktual dibatasi ke rentang <b>¼ sampai 4×</b> 14 hari, sehingga satu penyesuaian maksimal mengubah kesulitan 4 kali lipat. Target juga tidak boleh melewati batas termudah, <code>powLimit</code> (bits <code>0x1d00ffff</code>).</p>
        <p>Akibatnya, kenaikan hashrate tidak mempercepat penerbitan koin dalam jangka panjang. Blok hanya lebih cepat sampai penyesuaian berikutnya.</p>
        <p><b>Coba:</b> muat contoh dari sejarah mainnet (vektor uji Bitcoin Core), lalu ubah hashrate atau durasi periode dan lihat kapan batas ×4 dan ÷4 berlaku.</p>`,
      widget: "retarget",
      behindTheScenes: `<p>Kode aslinya ada di <code>CalculateNextWorkRequired</code> (pow.cpp). Ada keanehan bersejarah: waktu aktual diukur dari blok <i>pertama</i> sampai blok <i>terakhir</i> periode, jadi hanya 2015 jarak antarblok, bukan 2016 (galat “off-by-one”). Celah ini terkait serangan <i>time warp</i> yang dibahas di level Expert.</p>
      <p>Waktu di header tidak harus akurat. Waktu itu cukup lebih besar dari median 11 blok sebelumnya dan tidak lebih dari 2 jam di depan waktu jaringan, sehingga rentang aktual bisa bernilai negatif. Batas ¼ menanganinya.</p>
      <p>Aturan jaringan uji berbeda. Regtest tidak pernah menyesuaikan kesulitan. Testnet3 punya aturan “blok kesulitan minimum” bila 20 menit tanpa blok, yang menimbulkan badai blok. Testnet4 (BIP94) memperbaikinya.</p>`,
    },
    {
      id: "halving",
      title: "5. Subsidi blok, halving, dan batas pasokan",
      html: `
        <p><b>Analogi:</b> keran air yang debitnya dikurangi separuh setiap empat tahun. Airnya tidak pernah berhenti mendadak, tetapi total air yang keluar mendekati batas tertentu.</p>
        <p><b>Istilah teknis:</b> setiap blok boleh mencetak <b>subsidi</b>, yaitu koin baru di transaksi coinbase, ditambah semua fee. Subsidi awal 50 BTC dan dibelah dua setiap <b>210.000 blok</b> (sekitar 4 tahun).
        Di kode, subsidi dihitung dalam satoshi dengan geser-kanan bit, sehingga pecahan di bawah 1 sat terbuang. Setelah 33 era, subsidi menjadi 0. Total pasokan maksimum adalah <b>20.999.999,9769 BTC</b>, sedikit di bawah 21 juta.</p>
        <p>Halving yang sudah terjadi: blok 210.000 (28 Nov 2012), 420.000 (9 Jul 2016), 630.000 (11 Mei 2020), dan 840.000 (20 Apr 2024). Tanggal halving berikutnya hanya perkiraan, karena waktu blok bersifat acak.</p>
        <p><b>Coba:</b> masukkan tinggi blok dan lihat subsidi, era, serta total koin yang sudah dicetak sampai blok itu.</p>`,
      widget: "halving",
      behindTheScenes: `<p><code>GetBlockSubsidy</code> di Bitcoin Core: <code>halvings = tinggi / 210000; jika halvings ≥ 64 → 0; subsidi = 50 BTC &gt;&gt; halvings</code>. Pemeriksaan ≥ 64 ada karena geser-kanan sejauh 64 bit pada bilangan 64-bit tidak terdefinisi di C++.
      Node menolak blok yang coinbase-nya meminta lebih dari subsidi + fee. Meminta <i>kurang</i> boleh, dan koin yang tidak diklaim hilang selamanya.</p>
      <p>Pasokan yang benar-benar beredar sedikit lebih kecil dari angka teoretis. Coinbase blok genesis tidak bisa dibelanjakan, beberapa penambang pernah mengklaim kurang dari haknya, dan ada koin yang hilang karena kunci hilang.
      Ketika subsidi mengecil, keamanan jaringan makin bergantung pada fee. Pertanyaan “anggaran keamanan” ini dibahas di level Expert.</p>`,
    },
  ],
  exercises: [
    { id: "e-stale", text: "Di simulasi propagasi, jalankan jeda 2, 10, dan 60 detik untuk 52.560 blok (±1 tahun). Catat persentase fork tiap jeda dan jelaskan mengapa jaringan berusaha memperkecil jeda propagasi." },
    { id: "e-reorg", text: "Jalankan skenario reorg 1 blok, lalu sebarkan blok satu per satu. Tulis urutan kejadian di Node Anda: blok mana yang diterima lebih dulu, kapan konfirmasi pembayaran 1, mengapa kembali ke 0, dan apa yang terjadi pada coinbase A1." },
    { id: "e-51", text: "Dengan kalkulator serangan, cari konfirmasi minimum agar peluang di bawah 0,1% untuk q = 10%, 25%, dan 40%. Lalu jelaskan mengapa tidak ada angka yang cukup untuk q = 50%." },
    { id: "e-retarget", text: "Muat contoh blok #32256 lalu contoh batas bawah. Jelaskan mengapa contoh kedua menghasilkan kenaikan tepat 4× meski periodenya jauh lebih singkat dari 3,5 hari." },
    { id: "e-halving", text: "Hitung dengan widget halving: subsidi di blok 840.000 dan 1.050.000, serta berapa persen pasokan maksimum yang sudah dicetak di blok 840.000." },
  ],
  checklist: [
    { id: "c-mempool", text: "Saya bisa menjelaskan mengapa tiap node punya mempool sendiri dan mengapa jeda propagasi menimbulkan fork sementara." },
    { id: "c-reorg", text: "Saya bisa menjelaskan aturan kerja terbanyak, first-seen, dan apa yang terjadi pada transaksi saat reorg." },
    { id: "c-stale", text: "Saya bisa membedakan blok stale dan blok orphan, serta alasan coinbase maturity 100 blok." },
    { id: "c-51", text: "Saya bisa menjelaskan apa yang bisa dan tidak bisa dilakukan penyerang 51%, dan mengapa konfirmasi menurunkan peluang double spend." },
    { id: "c-retarget", text: "Saya bisa menjelaskan rumus penyesuaian kesulitan, periode 2016 blok, dan batas ×4." },
    { id: "c-halving", text: "Saya bisa menjelaskan halving dan mengapa total pasokan sedikit di bawah 21 juta BTC." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Dua blok valid ditemukan pada tinggi yang sama hampir bersamaan. Blok mana yang diikuti node Anda untuk sementara?",
      options: ["Blok dengan hash terkecil", "Blok yang lebih dulu diterima node itu (first-seen), sampai salah satu cabang lebih berat", "Blok dari penambang terbesar", "Node berhenti sampai ada voting"],
      answer: 1,
      why: "Pada kerja yang sama node tetap di ujung yang pertama diterima. Seri pecah saat blok berikutnya membuat salah satu cabang lebih berat.",
    },
    {
      id: "q2",
      q: "Aturan rantai yang diikuti full node adalah…",
      options: ["Rantai dengan blok terbanyak", "Rantai dengan transaksi terbanyak", "Rantai yang dipilih developer", "Rantai VALID dengan total kerja (chainwork) terbanyak"],
      answer: 3,
      why: "Yang dibandingkan adalah jumlah kerja semua header, dan hanya untuk blok yang lolos semua aturan konsensus. Rantai panjang dengan kesulitan rendah bisa kalah dari rantai pendek yang lebih berat.",
    },
    {
      id: "q3",
      q: "Saat reorg, apa yang terjadi pada transaksi biasa di blok yang dilepas, jika transaksi itu tidak ada di cabang baru?",
      options: ["Kembali ke mempool (bila masih valid) dan bisa masuk blok berikutnya", "Hilang selamanya", "Otomatis dikembalikan ke pengirim sebagai transaksi baru", "Tetap terkonfirmasi"],
      answer: 0,
      why: "Node mengembalikannya ke mempool. Konfirmasinya kembali ke 0 sampai masuk blok lagi, kecuali cabang baru memuat transaksi lain yang membelanjakan koin yang sama.",
    },
    {
      id: "q4",
      q: "Mengapa hadiah coinbase baru bisa dibelanjakan setelah 100 konfirmasi?",
      options: ["Agar penambang tidak menjual terlalu cepat", "Karena aturan pajak", "Karena coinbase blok yang menjadi stale lenyap, beserta semua transaksi yang membelanjakannya", "Karena coinbase belum ditandatangani"],
      answer: 2,
      why: "Coinbase hanya ada di bloknya sendiri. Jika blok itu terlepas saat reorg, koinnya tidak pernah ada. Masa tunggu 100 blok membuat risiko ini praktis nol.",
    },
    {
      id: "q5",
      q: "Penyerang memiliki 60% hashrate. Mana yang TIDAK bisa ia lakukan?",
      options: ["Membatalkan transaksinya sendiri (double spend)", "Mencuri koin dari alamat orang lain tanpa kunci privatnya", "Menolak memasukkan transaksi tertentu", "Membuat blok penambang lain menjadi stale"],
      answer: 1,
      why: "Membelanjakan koin orang lain butuh tanda tangan yang valid. Full node menolak blok berisi transaksi tidak valid, berapa pun hashrate penyerang.",
    },
    {
      id: "q6",
      q: "Periode 2016 blok selesai dalam 7 hari, bukan 14. Apa yang terjadi pada kesulitan?",
      options: ["Kesulitan kira-kira dua kali lipat (target dibagi dua)", "Kesulitan turun separuh", "Tidak berubah sampai 4 tahun", "Naik 4 kali lipat"],
      answer: 0,
      why: "target_baru = target_lama × 7/14, jadi target separuhnya dan kesulitan dua kali lipat. Batas 4× hanya berlaku bila periodenya kurang dari 3,5 hari.",
    },
    {
      id: "q7",
      q: "Berapa subsidi blok di tinggi 840.000?",
      options: ["6,25 BTC", "1,5625 BTC", "3,125 BTC", "12,5 BTC"],
      answer: 2,
      why: "840.000 / 210.000 = 4 halving, jadi 50 / 2⁴ = 3,125 BTC.",
    },
    {
      id: "q8",
      q: "Mengapa total pasokan maksimum Bitcoin 20.999.999,9769 BTC, bukan tepat 21 juta?",
      options: ["Karena koin hilang", "Karena halving tidak tepat 4 tahun", "Karena fee dibakar", "Karena subsidi dihitung dalam satoshi bulat dan sisa pecahan saat dibelah dua terbuang"],
      answer: 3,
      why: "Subsidi dibelah dua dengan geser-kanan bit pada bilangan satoshi. Saat hasil bagi tidak bulat, pecahannya dibuang, sehingga totalnya sedikit di bawah 21 juta.",
    },
  ],
  sources: [
    { label: "Whitepaper Bitcoin, bagian 5 (Network) dan 11 (Calculations)", url: "https://bitcoin.org/bitcoin.pdf" },
    { label: "Bitcoin Developer Guide: Block Chain (forks, aturan konsensus)", url: "https://developer.bitcoin.org/devguide/block_chain.html" },
    { label: "Bitcoin Developer Guide: P2P Network (headers-first, orphan blocks)", url: "https://developer.bitcoin.org/devguide/p2p_network.html" },
    { label: "Bitcoin Core: pow.cpp (CalculateNextWorkRequired)", url: "https://github.com/bitcoin/bitcoin/blob/master/src/pow.cpp" },
    { label: "Bitcoin Core: pow_tests.cpp (vektor uji retarget yang dipakai di sini)", url: "https://github.com/bitcoin/bitcoin/blob/master/src/test/pow_tests.cpp" },
    { label: "Bitcoin Core: validation.cpp (GetBlockSubsidy, ActivateBestChain)", url: "https://github.com/bitcoin/bitcoin/blob/master/src/validation.cpp" },
    { label: "BIP152: Compact Block Relay", url: "https://github.com/bitcoin/bips/blob/master/bip-0152.mediawiki" },
    { label: "BIP94: Testnet 4 (aturan kesulitan jaringan uji)", url: "https://github.com/bitcoin/bips/blob/master/bip-0094.mediawiki" },
    { label: "Bitcoin Wiki: Controlled supply", url: "https://en.bitcoin.it/wiki/Controlled_supply" },
    { label: "Bitcoin Wiki: Majority attack", url: "https://en.bitcoin.it/wiki/Majority_attack" },
  ],
};
