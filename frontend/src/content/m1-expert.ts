import type { LevelContent } from "./types";

export const m1Expert: LevelContent = {
  module: "m1",
  level: "expert",
  title: "Modul 1 · Expert: model keamanan dan batas desain Bitcoin",
  intro:
    "Level Mahir menunjukkan bagaimana node mencapai konsensus. Level Expert bertanya sebaliknya: dalam kondisi apa jaminan itu melemah, dan mengapa Bitcoin dirancang dengan batas-batas tertentu? Kita membahas serangan umum (double spend, selfish mining, dust), celah desain yang diketahui, trade-off skalabilitas, lalu dua soft fork besar (SegWit dan Taproot), dan pengantar Lightning sebagai lapisan di atasnya. Setiap topik merujuk ke BIP, kode Bitcoin Core, atau makalah aslinya. Simulasi diberi label SIMULASI.",
  sections: [
    {
      id: "model-keamanan",
      title: "1. Model keamanan dan double spend",
      html: `
        <p><b>Analogi:</b> menerima cek. Cek yang baru diserahkan (0 konfirmasi) belum tentu cair. Makin lama Anda menunggu kliring (konfirmasi), makin kecil peluang cek itu dibatalkan.</p>
        <p><b>Istilah teknis:</b> Bitcoin menjamin bahwa <b>aturan</b> dipatuhi oleh setiap full node: tidak ada pencetakan berlebih, dan tidak ada pembelanjaan tanpa tanda tangan. Namun <b>urutan</b> transaksi hanya dijamin secara probabilistik oleh proof of work. Tiga bentuk double spend:</p>
        <ul>
          <li><b>Race attack (0 konfirmasi):</b> penyerang menyiarkan pembayaran ke Anda, lalu transaksi lain yang membelanjakan koin yang sama dengan fee lebih tinggi. Sejak Bitcoin Core 28, node bawaan menerima penggantian semacam itu (<i>full-RBF</i>, berbasis BIP125), jadi transaksi 0 konfirmasi praktis tidak bisa diandalkan.</li>
          <li><b>Finney attack:</b> penambang menyimpan blok yang berisi transaksi pembatal, membayar Anda, lalu merilis bloknya.</li>
          <li><b>Reorg / serangan mayoritas:</b> membangun cabang tandingan yang lebih berat (dihitung di level Mahir). Inilah alasan nilai besar menunggu lebih banyak konfirmasi.</li>
        </ul>
        <p>Asumsi keamanannya bersifat ekonomi. Penambang jujur diasumsikan menguasai mayoritas hashrate karena menyerang lebih mahal daripada hadiah menambang. Asumsi ini diuji oleh dua topik berikutnya.</p>`,
      behindTheScenes: `<p>Konfirmasi bukan “finalitas” mutlak. Kedalaman yang cukup bergantung pada nilai transaksi dan perkiraan hashrate yang bisa disewa penyerang. Pihak yang menerima pembayaran besar biasanya menunggu lebih banyak blok dan memeriksa transaksi dengan node miliknya sendiri, bukan dengan explorer pihak ketiga.</p>
      <p>BIP125 mendefinisikan sinyal opt-in RBF (nSequence &lt; 0xfffffffe). Full-RBF bukan BIP, melainkan kebijakan node (<code>-mempoolfullrbf</code>, bawaan <i>true</i> sejak Bitcoin Core 28.0). Kebijakan mempool bukan aturan konsensus: penambang bebas memasukkan transaksi mana pun yang valid.</p>`,
    },
    {
      id: "selfish-mining",
      title: "2. Selfish mining: menyimpan blok untuk keuntungan",
      html: `
        <p><b>Analogi:</b> peserta lomba yang diam-diam menyimpan jawaban dan baru mengumpulkannya tepat ketika peserta lain hampir selesai, sehingga pekerjaan peserta lain terbuang.</p>
        <p><b>Istilah teknis:</b> Eyal &amp; Sirer (2013) menunjukkan bahwa pool dengan porsi hashrate α bisa memperoleh <b>lebih dari α</b> pendapatan bila ia menahan blok temuannya dan merilisnya secara strategis. Strategi ini menyebabkan blok penambang jujur menjadi stale.
        Parameter γ adalah porsi penambang jujur yang ikut menambang di atas blok pool saat terjadi seri; nilainya bergantung pada seberapa cepat pool menyebarkan bloknya. Strategi ini menguntungkan bila <b>α &gt; (1−γ)/(3−2γ)</b>: sepertiga hashrate saat γ = 0, seperempat saat γ = ½. Artinya, keamanan “jujur selama &lt; 50%” bergantung pada asumsi insentif.</p>
        <p><b>Coba:</b> ubah α dan γ, bandingkan rumus tertutup dengan SIMULASI mesin keadaan dari makalahnya, lalu cari ambang ketika pool mulai untung.</p>`,
      widget: "selfish",
      behindTheScenes: `<p>Rumus pendapatan relatif dari makalah: R = [α(1−α)²(4α + γ(1−2α)) − α³] / [1 − α(1 + (2−α)α)]. Simulasi di sini menjalankan mesin keadaan Algoritma 1 makalah, dan hasilnya cocok dengan rumus dalam ±0,4 poin persen pada uji otomatis (2 juta blok).</p>
      <p>Pendapatan <i>relatif</i> naik, tetapi total blok per waktu turun karena banyak blok terbuang. Penyesuaian kesulitan kemudian menurunkan kesulitan, sehingga keuntungan absolut baru terasa setelah periode retarget. Model ini juga mengabaikan jeda jaringan dan biaya reputasi pool yang ketahuan menahan blok.</p>`,
    },
    {
      id: "dust",
      title: "3. Dust dan serangan dust",
      html: `
        <p><b>Analogi:</b> koin receh yang ongkos membawanya ke bank lebih mahal daripada nilainya. Seseorang juga bisa menyelipkan koin receh bertanda ke banyak dompet untuk melacak dompet mana saja yang kelak dipakai bersama.</p>
        <p><b>Istilah teknis:</b> output disebut <b>dust</b> bila nilainya lebih kecil daripada biaya untuk membelanjakannya pada <i>dust relay fee</i> (bawaan 3.000 sat/kvB = 3 sat/vB). Node Bitcoin Core tidak meneruskan transaksi yang membuat output dust. Aturan ini termasuk kebijakan (policy), bukan konsensus.
        Hasilnya 546 sat untuk P2PKH dan 294 sat untuk P2WPKH.</p>
        <p><b>Serangan dust</b> bertujuan pada privasi, bukan pencurian. Penyerang mengirim jumlah kecil (di atas batas dust) ke banyak alamat. Bila dompet korban kemudian membelanjakan koin itu <i>bersama</i> koin lain, penyerang mendapat petunjuk bahwa alamat-alamat itu milik orang yang sama. Pertahanan: jangan belanjakan koin kecil yang tidak dikenal, beri label/bekukan koin tersebut (coin control), dan hindari pemakaian ulang alamat.</p>
        <p><b>Coba:</b> hitung batas dust tiap jenis output, lalu lihat nilai bersih koin kecil ketika fee rate naik.</p>`,
      widget: "dust",
      behindTheScenes: `<p><code>GetDustThreshold</code> (policy.cpp) menjumlahkan ukuran output dan ukuran input minimum untuk membelanjakannya. Untuk witness program, bagian skrip input diberi diskon ¾ (107/4 dibulatkan ke bawah = 26 byte). Hasilnya lalu dikalikan dust relay fee dan dibulatkan ke atas.
      Untuk Taproot dipakai perhitungan yang sama dengan P2WPKH, walau input Taproot sebenarnya lebih kecil, agar batasnya tidak turun.</p>
      <p>Di dompet Bitcoin Core ada flag <code>avoid_reuse</code> yang menandai koin di alamat yang sudah dipakai, sehingga koin itu tidak otomatis ikut dibelanjakan.</p>`,
    },
    {
      id: "batas-desain",
      title: "4. Celah desain yang diketahui: time warp, pohon Merkle, dan anggaran keamanan",
      html: `
        <p><b>Analogi:</b> bangunan tua yang kokoh tetapi punya beberapa retakan yang sudah terpetakan. Perbaikannya butuh kesepakatan seluruh penghuni.</p>
        <ul>
          <li><b>Time warp:</b> retarget mengukur waktu dari blok pertama sampai blok terakhir periode (2015 jarak, lihat level Mahir), dan periode yang berurutan tidak saling terikat. Penambang mayoritas bisa memanipulasi timestamp agar kesulitan terus turun dan blok dicetak jauh lebih cepat. Testnet4 menerapkan perbaikannya (BIP94). Untuk mainnet, perbaikan diusulkan dalam <b>BIP54 (Consensus Cleanup)</b>, yang mewajibkan timestamp blok pertama periode tidak lebih awal dari 2 jam sebelum blok sebelumnya, dan timestamp blok terakhir periode tidak lebih awal dari blok pertamanya. BIP54 belum aktif di mainnet.</li>
          <li><b>Kelemahan pohon Merkle:</b> aturan duplikasi elemen terakhir membuat dua daftar transaksi berbeda bisa menghasilkan root yang sama (CVE-2012-2459). Bitcoin Core menanganinya dengan menolak blok “termutasi” tanpa menandai hash blok aslinya sebagai tidak valid. Selain itu, transaksi berukuran tepat 64 byte bisa disalahartikan sebagai simpul dalam pohon. BIP54 mengusulkan agar transaksi seperti itu dinyatakan tidak valid.</li>
          <li><b>Anggaran keamanan:</b> hadiah penambang = subsidi + fee. Subsidi terus dibelah dua (level Mahir), sehingga dalam jangka panjang keamanan bergantung pada pasar fee. Belum ada jawaban pasti berapa fee yang “cukup”. Ini topik riset dan perdebatan terbuka, bukan fakta yang sudah selesai.</li>
        </ul>`,
      behindTheScenes: `<p>BIP54 juga mengusulkan batas operasi signature (sigops) pada skrip legacy untuk membatasi waktu validasi blok terburuk, serta mewajibkan coinbase mengikat tinggi bloknya lewat nLockTime agar tidak ada transaksi duplikat tanpa pemeriksaan BIP30.
      Proposal soft fork perlu diaktifkan lewat mekanisme yang disepakati luas. Sampai saat itu, aturan ini tidak berlaku di mainnet.</p>`,
    },
    {
      id: "skalabilitas",
      title: "5. Trade-off skalabilitas",
      html: `
        <p><b>Analogi:</b> jalan desa yang bisa dilewati siapa saja dengan sepeda. Melebarkannya menjadi jalan tol menambah kapasitas, tetapi hanya sedikit orang yang sanggup memeliharanya.</p>
        <p><b>Istilah teknis:</b> sejak SegWit, batas blok adalah <b>4 juta weight unit</b> (BIP141). Kapasitas on-chain dihitung dari ruang blok dibagi ukuran transaksi rata-rata. Hasilnya hanya beberapa transaksi per detik.
        Menaikkan kapasitas berarti blok lebih besar. Akibatnya, propagasi lebih lambat dan blok stale lebih banyak (level Mahir), sementara biaya penyimpanan, bandwidth, dan verifikasi untuk menjalankan full node naik. Makin mahal full node, makin sedikit orang yang memverifikasi aturan sendiri.</p>
        <p>Pilihan desain Bitcoin: lapisan dasar dibuat kecil dan mudah diverifikasi, sedangkan transaksi kecil yang sering dipindahkan ke lapisan di atasnya (misalnya Lightning). Lapisan atas punya trade-off sendiri.</p>
        <p><b>Coba:</b> hitung transaksi per detik untuk beberapa jenis transaksi, pertumbuhan penyimpanan per tahun, dan berapa orang yang bisa memakai rantai bila tiap orang bertransaksi on-chain beberapa kali sebulan.</p>`,
      widget: "throughput",
      behindTheScenes: `<p>Weight = 3 × ukuran tanpa witness + ukuran penuh. Ukuran blok terserialisasi sebenarnya bergantung pada porsi data witness: blok penuh tanpa witness kira-kira 1 MB, sedangkan batas teoretisnya mendekati 4 MB.
      Angka “tx/detik” di sini adalah batas atas kasar dengan asumsi semua blok penuh dan semua transaksi berukuran sama. Transaksi nyata bervariasi, dan ruang blok juga dipakai data lain.</p>`,
    },
    {
      id: "segwit",
      title: "6. SegWit: memisahkan witness",
      html: `
        <p><b>Analogi:</b> memindahkan tanda tangan dari badan surat ke lampiran. Isi surat (yang di-hash untuk nomor surat) tidak lagi berubah meski cara menandatanganinya diubah.</p>
        <p><b>Istilah teknis:</b> Segregated Witness (BIP141, aktif Agustus 2017 di blok 481.824) memindahkan data tanda tangan ke struktur <i>witness</i> yang tidak ikut dihitung dalam txid. Manfaatnya:</p>
        <ul>
          <li><b>Memperbaiki malleability pihak ketiga.</b> Mengubah encoding tanda tangan tidak lagi mengubah txid, sehingga transaksi anak yang belum disiarkan (misalnya di kanal Lightning) bisa dibangun dengan aman.</li>
          <li><b>Weight dan diskon witness.</b> Data witness dihitung ¼, sehingga kapasitas efektif naik tanpa hard fork dan node lama tetap kompatibel.</li>
          <li><b>Sighash baru (BIP143).</b> Sighash mengikat nilai input dan menghilangkan hashing kuadratik.</li>
          <li><b>Versi skrip.</b> Versi witness membuka jalan bagi upgrade berikutnya (Taproot = versi 1). Alamatnya memakai Bech32 (BIP173), lalu Bech32m untuk versi 1 ke atas (BIP350).</li>
        </ul>`,
      behindTheScenes: `<p>SegWit adalah soft fork: node lama melihat output SegWit sebagai “siapa pun bisa membelanjakan” dan menerima blok baru, sementara node yang sudah upgrade menegakkan aturan witness. Komitmen witness (hash semua wtxid) ditaruh di output coinbase (BIP141).
      Struktur byte transaksi SegWit (marker, flag, witness) dibahas di Modul 3, dan sighash BIP143 di Modul 3 Expert.</p>`,
    },
    {
      id: "taproot",
      title: "7. Taproot: privasi dan efisiensi skrip",
      html: `
        <p><b>Analogi:</b> brankas dengan satu kunci utama. Rencana cadangannya (misalnya dua dari tiga tanda tangan setelah satu tahun) disegel dan hanya dibuka bila benar-benar dipakai.</p>
        <p><b>Istilah teknis:</b> Taproot (BIP340/341/342, aktif November 2021 di blok 709.632) menambahkan tanda tangan <b>Schnorr</b> dan output SegWit versi 1. Satu kunci publik bisa sekaligus mengikat <i>pohon skrip</i> (MAST):</p>
        <ul>
          <li><b>Jalur kunci:</b> pembelanjaan biasa, termasuk multisig gabungan (MuSig2), tampak identik dengan pembayaran satu kunci.</li>
          <li><b>Jalur skrip:</b> hanya cabang yang dipakai yang diungkap, beserta bukti Merkle. Cabang lain tetap rahasia.</li>
          <li><b>Efisiensi:</b> tanda tangan 64 byte, verifikasi batch, dan batas sigops yang lebih rasional. BIP342 (Tapscript) juga menyiapkan upgrade berikutnya lewat <i>OP_SUCCESSx</i>.</li>
        </ul>
        <p>Batas desainnya: privasi Taproot hanya terasa bila banyak orang memakainya, dan pembelanjaan lewat jalur skrip tetap mengungkap bahwa ada rencana cadangan.</p>`,
      behindTheScenes: `<p>Penggabungan kunci dan pohon skrip Taproot dipraktikkan di Modul 2 Expert (tweak kunci internal, control block). Aktivasinya memakai <i>Speedy Trial</i>, yaitu periode sinyal penambang yang singkat.
      Alamat Taproot berawalan <code>bc1p</code> di mainnet, atau <code>tb1p</code>/<code>bcrt1p</code> di jaringan uji, dan memakai Bech32m (BIP350) karena Bech32 punya kelemahan pada perubahan panjang tertentu.</p>`,
    },
    {
      id: "lightning",
      title: "8. Pengantar Lightning: kanal pembayaran",
      html: `
        <p><b>Analogi:</b> membuka tab di kedai. Anda menitipkan deposit sekali, lalu setiap pesanan hanya mencatat saldo baru yang ditandatangani berdua. Kasir dan bank hanya terlibat saat tab dibuka dan ditutup.</p>
        <p><b>Istilah teknis:</b> dua pihak mengunci dana di output multisig 2-dari-2 (transaksi pembukaan, on-chain). Setiap pembayaran menghasilkan <b>commitment transaction</b> baru yang ditandatangani berdua tetapi <b>tidak disiarkan</b>, dan keadaan lama <b>dicabut</b> dengan menyerahkan kunci pencabutan.
        Siapa pun bisa menutup kanal kapan saja dengan menyiarkan commitment terakhirnya. Dananya sendiri baru cair setelah <code>to_self_delay</code> blok, dan masa tunggu ini memberi kesempatan bagi pihak lain untuk menghukum kecurangan.</p>
        <p>Pembayaran antar-kanal diteruskan lewat <b>HTLC</b> (hash time-locked contract) tanpa perlu memercayai perantara. Trade-off-nya: Anda harus online atau memakai <i>watchtower</i>, perlu likuiditas di kanal, rute bisa gagal, dan setiap pembukaan/penutupan tetap butuh ruang blok.</p>
        <p><b>Coba (SIMULASI):</b> buka kanal, lakukan beberapa pembayaran, lalu coba tutup secara kooperatif, paksa, atau curang dengan keadaan lama, dengan dan tanpa pengawas.</p>`,
      widget: "channel",
      behindTheScenes: `<p>Spesifikasi Lightning adalah kumpulan dokumen <b>BOLT</b> (Basis of Lightning Technology). BOLT #2 mengatur protokol peer (buka/ubah/tutup kanal), BOLT #3 format transaksi (commitment, kunci pencabutan, <code>to_self_delay</code> dengan OP_CHECKSEQUENCEVERIFY), dan BOLT #5 penanganan on-chain termasuk transaksi hukuman.</p>
      <p>Simulasi ini sangat disederhanakan: tanpa fee, tanpa HTLC, tanpa anchor output, satu kanal. Tidak ada transaksi nyata yang dibuat. Lightning bergantung pada SegWit karena commitment yang belum disiarkan merujuk txid transaksi pembukaan, sehingga txid itu tidak boleh berubah (malleability).</p>`,
    },
  ],
  exercises: [
    { id: "e-0conf", text: "Jelaskan dengan kata-kata sendiri mengapa toko daring tidak boleh mengirim barang mahal setelah 0 konfirmasi, dengan merujuk ke full-RBF dan race attack." },
    { id: "e-selfish", text: "Dengan widget selfish mining, cari ambang α untuk γ = 0 dan γ = 0,5. Jalankan simulasi untuk α = 0,35, γ = 0 dan catat berapa blok jujur yang terbuang." },
    { id: "e-dust", text: "Hitung batas dust untuk P2PKH, P2WPKH, dan P2TR. Lalu tentukan nilai bersih koin 600 sat (P2WPKH) pada fee 10 sat/vB, dan jelaskan mengapa koin tak dikenal sebaiknya dibekukan." },
    { id: "e-skala", text: "Dengan kalkulator kapasitas, hitung transaksi per detik untuk transaksi P2WPKH dan P2PKH 1→2. Jelaskan dua alasan mengapa batas blok tidak sekadar dinaikkan 100 kali." },
    { id: "e-kanal", text: "Di simulasi kanal: lakukan tiga pembayaran, lalu coba tutup curang dengan keadaan lama, sekali dengan pengawas dan sekali tanpa pengawas. Catat siapa yang mendapat dana dan mengapa ada to_self_delay." },
  ],
  checklist: [
    { id: "c-ds", text: "Saya bisa membedakan race attack, Finney attack, dan double spend lewat reorg, serta kaitannya dengan jumlah konfirmasi." },
    { id: "c-selfish", text: "Saya bisa menjelaskan selfish mining, arti α dan γ, dan mengapa ambangnya bisa di bawah 50%." },
    { id: "c-dust", text: "Saya bisa menjelaskan batas dust, cara menghitungnya, dan tujuan serangan dust terhadap privasi." },
    { id: "c-cacat", text: "Saya bisa menjelaskan time warp, kelemahan pohon Merkle, dan isu anggaran keamanan, beserta status perbaikannya (BIP94/BIP54)." },
    { id: "c-skala", text: "Saya bisa menjelaskan trade-off antara kapasitas on-chain dan biaya menjalankan full node." },
    { id: "c-sf", text: "Saya bisa menjelaskan apa yang diperbaiki SegWit dan apa yang ditambahkan Taproot, serta merujuk BIP-nya." },
    { id: "c-ln", text: "Saya bisa menjelaskan cara kerja kanal Lightning, kunci pencabutan, to_self_delay, dan trade-off-nya." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Mengapa transaksi 0 konfirmasi tidak aman dijadikan bukti pembayaran?",
      options: ["Karena belum ditandatangani", "Karena bisa diganti transaksi lain yang membelanjakan koin sama dengan fee lebih tinggi (full-RBF)", "Karena mempool menghapusnya setelah 10 menit", "Karena alamatnya belum valid"],
      answer: 1,
      why: "Sebelum masuk blok, node bawaan Bitcoin Core 28+ menerima transaksi pengganti berfee lebih tinggi, dan penambang memilih yang paling menguntungkan.",
    },
    {
      id: "q2",
      q: "Dalam model Eyal & Sirer, apa arti γ?",
      options: ["Porsi hashrate pool egois", "Fee rata-rata", "Porsi penambang jujur yang menambang di atas blok pool saat terjadi seri", "Peluang reorg 6 blok"],
      answer: 2,
      why: "γ menggambarkan keunggulan jaringan pool. Makin besar γ, makin rendah ambang α agar selfish mining menguntungkan.",
    },
    {
      id: "q3",
      q: "Bila γ = 0, selfish mining mulai menguntungkan pada porsi hashrate…",
      options: ["Di atas 1/3", "Di atas 1/2", "Di atas 1/4", "Tidak pernah"],
      answer: 0,
      why: "Ambang (1−γ)/(3−2γ) = 1/3 untuk γ = 0, dan turun menjadi 1/4 untuk γ = 1/2.",
    },
    {
      id: "q4",
      q: "Batas dust bawaan untuk output P2WPKH di Bitcoin Core adalah…",
      options: ["546 sat", "1 sat", "330 sat", "294 sat"],
      answer: 3,
      why: "(31 byte output + 67 byte input berdiskon) × 3 sat/vB = 294 sat. Untuk P2PKH: (34 + 148) × 3 = 546 sat.",
    },
    {
      id: "q5",
      q: "Apa tujuan utama serangan dust?",
      options: ["Mencuri koin korban", "Menghubungkan alamat-alamat korban saat koin dust dibelanjakan bersama koin lain", "Memperlambat jaringan", "Menaikkan fee seluruh jaringan"],
      answer: 1,
      why: "Serangan dust adalah serangan privasi. Membelanjakan beberapa input bersama memberi petunjuk bahwa pemiliknya sama.",
    },
    {
      id: "q6",
      q: "Apa yang diperbaiki serangan “time warp” bila BIP54 diaktifkan?",
      options: ["Penambang mayoritas tidak lagi bisa memanipulasi timestamp untuk menurunkan kesulitan terus-menerus", "Blok menjadi lebih besar", "Subsidi tidak lagi dibelah dua", "Alamat Taproot menjadi lebih pendek"],
      answer: 0,
      why: "BIP54 membatasi timestamp blok pertama setiap periode (≥ timestamp blok sebelumnya − 7200 dtk). Perbaikan serupa sudah ada di testnet4 (BIP94); di mainnet belum aktif.",
    },
    {
      id: "q7",
      q: "Masalah utama apa yang diperbaiki SegWit dan penting bagi Lightning?",
      options: ["Ukuran kunci privat", "Malleability txid: tanda tangan tidak lagi memengaruhi txid", "Kecepatan penambangan", "Waktu antarblok"],
      answer: 1,
      why: "Commitment Lightning merujuk txid transaksi pembukaan yang belum terkonfirmasi. Txid itu harus stabil, dan SegWit memisahkan witness dari perhitungan txid.",
    },
    {
      id: "q8",
      q: "Pada Taproot, pembelanjaan lewat jalur kunci…",
      options: ["Mengungkap seluruh pohon skrip", "Butuh 3 tanda tangan", "Tampak seperti pembayaran satu kunci biasa, sehingga skrip cadangan tetap rahasia", "Tidak bisa memakai multisig"],
      answer: 2,
      why: "Jalur kunci hanya menunjukkan satu tanda tangan Schnorr 64 byte. Multisig gabungan (MuSig2) pun tampak sama, dan cabang skrip tidak diungkap.",
    },
    {
      id: "q9",
      q: "Alice menyiarkan commitment lama yang menguntungkannya, sementara Bob (atau watchtower-nya) memantau. Apa yang terjadi?",
      options: ["Alice mendapat saldo lama", "Kanal dibuka kembali", "Dana dibagi rata", "Bob memakai kunci pencabutan dan mengambil seluruh dana kanal selama masa to_self_delay"],
      answer: 3,
      why: "Output milik Alice tertahan to_self_delay blok. Selama masa itu Bob bisa membelanjakannya dengan kunci pencabutan yang dulu diberikan Alice.",
    },
    {
      id: "q10",
      q: "Mengapa batas blok tidak dinaikkan saja agar muat ribuan transaksi per detik?",
      options: ["Karena dilarang paten", "Blok besar memperlambat propagasi (lebih banyak blok stale) dan menaikkan biaya full node, sehingga makin sedikit orang yang bisa memverifikasi sendiri", "Karena SHA-256 tidak mendukung blok besar", "Karena penambang tidak mau fee"],
      answer: 1,
      why: "Kapasitas, desentralisasi verifikasi, dan keamanan saling tarik-menarik. Bitcoin memilih lapisan dasar yang mudah diverifikasi, dengan skala di lapisan atas.",
    },
  ],
  sources: [
    { label: "Whitepaper Bitcoin (model keamanan, bagian 11)", url: "https://bitcoin.org/bitcoin.pdf" },
    { label: "Eyal & Sirer (2013): Majority is not Enough: Bitcoin Mining is Vulnerable", url: "https://arxiv.org/abs/1311.0243" },
    { label: "BIP125: Opt-in Full Replace-by-Fee Signaling", url: "https://github.com/bitcoin/bips/blob/master/bip-0125.mediawiki" },
    { label: "Bitcoin Core: policy.cpp (GetDustThreshold)", url: "https://github.com/bitcoin/bitcoin/blob/master/src/policy/policy.cpp" },
    { label: "BIP54: Consensus Cleanup (time warp, transaksi 64 byte)", url: "https://github.com/bitcoin/bips/blob/master/bip-0054.md" },
    { label: "BIP94: Testnet 4 (perbaikan time warp di jaringan uji)", url: "https://github.com/bitcoin/bips/blob/master/bip-0094.mediawiki" },
    { label: "Bitcoin Wiki: Common Vulnerabilities and Exposures (CVE-2012-2459)", url: "https://en.bitcoin.it/wiki/Common_Vulnerabilities_and_Exposures" },
    { label: "BIP141: Segregated Witness (Consensus layer)", url: "https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki" },
    { label: "BIP143: Transaction Signature Verification for Version 0 Witness Program", url: "https://github.com/bitcoin/bips/blob/master/bip-0143.mediawiki" },
    { label: "BIP340: Schnorr Signatures for secp256k1", url: "https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki" },
    { label: "BIP341: Taproot: SegWit version 1 spending rules", url: "https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki" },
    { label: "BIP350: Bech32m format for v1+ witness addresses", url: "https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki" },
    { label: "BOLT #3: Bitcoin Transaction and Script Formats (Lightning)", url: "https://github.com/lightning/bolts/blob/master/03-transactions.md" },
    { label: "BOLT #2: Peer Protocol for Channel Management (Lightning)", url: "https://github.com/lightning/bolts/blob/master/02-peer-protocol.md" },
  ],
};
