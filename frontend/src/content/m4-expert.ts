import type { LevelContent } from "./types";

// Angka data nyata di teks ini dihitung per 2 Des 2026 dari data backend lokal (harga BTC mempool.space; statistik penambangan
// mempool.space /api/v1/mining) dengan fungsi di core/montecarlo.ts, core/sensitivity.ts, dan core/risk.ts.
// Widget selalu menghitung ulang dari data terbaru; angka di teks hanya contoh bertanggal.
export const m4Expert: LevelContent = {
  module: "m4",
  level: "expert",
  title: "Modul 4 · Expert: Monte Carlo, sensitivitas, overfitting, dan data on-chain",
  intro:
    "Level ini bertanya: seberapa yakin kita pada angka dari masa lalu? Anda menjalankan simulasi Monte Carlo dari return historis, menguji seberapa besar hasil DCA bergantung pada tanggal mulai dan interval, melihat sendiri bagaimana overfitting terjadi, lalu membaca data on-chain (hashrate, difficulty, fee) dari jaringan utama secara baca-saja. Batasan setiap metode wajib ditulis. Semua hasil adalah simulasi edukatif: bukan prediksi, bukan saran investasi, bukan sinyal beli atau jual.",
  sections: [
    {
      id: "monte-carlo",
      title: "1. Monte Carlo: dari satu sejarah ke ribuan jalur",
      html: `
        <p><b>Analogi:</b> sejarah harga hanya satu kali lemparan. Monte Carlo bertanya, “kalau urutan minggu-minggu yang sama dikocok ulang, seberapa berbeda hasilnya?” Jawabannya bukan satu angka, melainkan sebaran.</p>
        <p><b>Cara kerja:</b> ambil log return MINGGUAN BTC dari periode sampel. Untuk tiap jalur, susun <i>H</i> minggu (horizon) dengan mengambil return secara acak dari sampel (<i>bootstrap</i>), lalu jalankan DCA 1 unit per minggu dan lump sum di awal. Ulangi ribuan kali. Tiga metode tersedia:</p>
        <ul>
          <li><b>Bootstrap</b>: setiap minggu diambil acak dengan pengembalian. Ekor gemuk ikut terbawa, tetapi urutan (pekan buruk yang beruntun) hilang.</li>
          <li><b>Bootstrap blok</b>: mengambil potongan 8 minggu berturut-turut, sehingga sebagian pola beruntun tetap ada.</li>
          <li><b>Normal</b>: return dibangkitkan dari kurva normal dengan rata-rata dan simpangan baku sampel. Paling sederhana, dan ekor gemuknya hilang.</li>
        </ul>
        <p><b>Benih acak:</b> generator acak di sini deterministik (mulberry32). Benih yang sama selalu memberi hasil yang sama, sehingga siapa pun bisa mengulang angkanya. Ganti benih untuk melihat seberapa banyak hasil berubah hanya karena keacakan simulasi.</p>`,
      widget: "montecarlo",
      behindTheScenes: `<pre><code>// satu jalur DCA (1 unit per minggu, beli sebelum return minggu itu)
units = 0; invested = 0; price = 1
for k in 1..H:
  units += 1 / price; invested += 1
  price *= exp(r[acak])          // r dari sampel; drift "nol": r − rata-rata(r)
ratio = units × price / invested  // 1 = impas
// persentil: kuantil linear (metode 7) atas ratio yang diurutkan</code></pre>
      <p>Lump sum menyetor jumlah yang sama di minggu pertama, jadi rasionya = exp(Σ r). Peluang rugi = bagian jalur dengan rasio &lt; 1.</p>`,
    },
    {
      id: "asumsi-tren",
      title: "2. Asumsi tren menentukan hampir segalanya",
      html: `
        <p>Pilihan terpenting di widget bukan metode, melainkan <b>asumsi tren</b>. Pilihan “historis” memakai rata-rata return sampel apa adanya: masa lalu dianggap akan berulang. Pilihan “nol” (bawaan) mengurangi rata-rata dari setiap return, sehingga simulasi hanya membawa <i>volatilitas</i>, tanpa tren.</p>
        <p>Data nyata, sampel return mingguan sejak 2014 (673 minggu), horizon 3 tahun, 5.000 jalur, benih 2026, bootstrap:</p>
        <ul>
          <li><b>Tren nol:</b> DCA persentil 5 / median / persentil 95 = −61,8% / +6,9% / +269,0%; peluang rugi 46,0%. Lump sum: −86,0% / 0,0% / +572,8%; peluang rugi 50,0%.</li>
          <li><b>Tren historis</b> (rata-rata sampel ≈ 33,9% per tahun dalam log): DCA −41,6% / +86,4% / +621,1%; peluang rugi 19,3%.</li>
          <li>Sampel sejak 2022 dengan tren historis (≈ 6,4% per tahun): median DCA turun ke +16,4% dan peluang rugi naik ke 38,9%.</li>
        </ul>
        <p>Volatilitas tahunan sampel sejak 2014 sekitar 67%, sejak 2022 sekitar 51%. Satu-satunya yang berubah di antara baris-baris di atas adalah asumsi, bukan Bitcoin. Karena itu angka Monte Carlo selalu harus ditulis bersama periode sampel, metode, asumsi tren, horizon, jumlah jalur, dan benih.</p>
        <p><b>Grafik kipas:</b> garis paling tegas = median, garis lebih pudar = persentil 25 dan 75, garis paling pudar = persentil 5 dan 95, garis putus-putus = impas. Lebar pita bertambah dengan horizon. Persentil 5 bukan “kasus terburuk”: 5% jalur simulasi lebih buruk lagi, dan dunia nyata bisa lebih buruk daripada semua jalur karena simulasi hanya memakai return yang pernah terjadi.</p>
        <p>Dengan tren nol pun median DCA sedikit di atas 0. Itu efek matematis: nilai akhir adalah jumlah beberapa pembelian, dan tiap pembelian bisa naik lebih dari 100% tetapi turun paling banyak 100%. Ini bukan keunggulan yang bisa diandalkan.</p>`,
      behindTheScenes: `<p>Bootstrap mengandaikan return antarminggu saling independen dan berasal dari sebaran yang sama di seluruh periode. Kedua asumsi itu tidak sepenuhnya benar untuk BTC: volatilitas berkelompok (minggu bergejolak cenderung beruntun) dan rezim pasar berubah. Bootstrap blok hanya mengurangi masalah pertama. Mengganti benih (misalnya 2027) menggeser persentil hanya sekitar satu poin persen; mengganti asumsi tren menggesernya puluhan poin.</p>`,
    },
    {
      id: "sensitivitas",
      title: "3. Sensitivitas: tanggal mulai lawan interval",
      html: `
        <p>Pertanyaan yang sering muncul: “lebih baik DCA harian, mingguan, atau bulanan?” Widget ini menjawab dengan menjalankan DCA yang sama dari setiap awal bulan, dengan <b>anggaran bulanan yang sama</b> (US$300) untuk ketiga interval, lalu membandingkan dua sumber perbedaan:</p>
        <ul>
          <li><b>Rentang karena tanggal mulai:</b> selisih hasil terbaik dan terburuk di antara semua tanggal mulai (median dari tiga interval).</li>
          <li><b>Rentang karena interval:</b> pada tanggal mulai yang sama, selisih hasil terbaik dan terburuk di antara harian, mingguan, dan bulanan (median dari semua tanggal mulai).</li>
        </ul>
        <p>Data nyata dengan tanggal mulai sejak 2014 (tanpa biaya):</p>
        <ul>
          <li><b>Horizon 1 tahun</b> (144 tanggal mulai): hasil berkisar sekitar −52% sampai +706%; rentang karena tanggal mulai sekitar 733 poin persentase, rentang karena interval hanya sekitar 2,5 poin. Sekitar 29–30% tanggal mulai berakhir rugi.</li>
          <li><b>Horizon 3 tahun</b> (120 tanggal mulai, Jan 2014 – Des 2023): median sekitar +155% sampai +157% untuk ketiga interval; terburuk sekitar −17% sampai −19%; 4–6% tanggal mulai berakhir rugi. Rentang karena tanggal mulai sekitar 3.133 poin persentase, karena interval sekitar 3,5 poin.</li>
          <li><b>Horizon 5 tahun</b> (96 tanggal mulai): tidak ada yang berakhir rugi di periode ini; terburuk sekitar +38%.</li>
        </ul>
        <p><b>Bacaan yang jujur:</b> di data ini, kapan mulai jauh lebih menentukan daripada interval. Tetapi tanggal mulai tidak bisa dipilih dengan pengetahuan tentang masa depan. Angka “tidak ada yang rugi dalam 5 tahun” hanya berlaku untuk satu aset yang kebetulan bertahan dan naik di satu periode; aset yang gagal tidak muncul di data mana pun (<i>survivorship bias</i>).</p>`,
      widget: "sensitivity",
      behindTheScenes: `<p>Jendela-jendela ini saling tumpang tindih: 120 tanggal mulai dengan horizon 3 tahun hanya memuat sekitar 4 periode 3 tahun yang benar-benar terpisah. Karena itu “6% dari 120 jendela” jauh lebih tidak pasti daripada kelihatannya. Data harga sebelum Februari 2022 hanya mingguan, jadi pembelian harian di periode itu memakai harga mingguan terakhir yang diketahui; widget menampilkan celah data terbesar agar keterbatasan ini terlihat.</p>`,
    },
    {
      id: "overfitting",
      title: "4. Overfitting: mencari pola sampai pola itu “ditemukan”",
      html: `
        <p><b>Analogi:</b> lempar tujuh koin seratus kali, pasti ada satu yang paling sering muncul angka. Itu bukan koin ajaib.</p>
        <p><b>Data snooping</b> (atau <i>multiple testing</i>) terjadi saat kita mencoba banyak varian aturan pada data yang sama lalu melaporkan yang terbaik. Makin banyak varian dicoba, makin besar peluang “pemenang” hanya kebetulan. Pertahanan dasarnya: tetapkan aturan di data <b>in-sample</b> (paruh pertama), lalu uji SEKALI di data <b>out-of-sample</b> (paruh kedua) yang belum pernah dilihat.</p>
        <p>Widget mencari “hari beli terbaik” untuk DCA mingguan pada data harian sejak 24 Februari 2022, dibagi dua pada 14 Juli 2024. Hasil per 2 Des 2026: hari termurah in-sample adalah Minggu (rata-rata biaya −0,23% dibanding rata-rata semua hari), dan out-of-sample Minggu kebetulan tetap termurah (−0,25%). Ukuran efeknya hanya sekitar 0,2%, lebih kecil dari fee satu pembelian di banyak layanan.</p>
        <p>Lalu tombol <b>uji acak</b> mengulang studi yang sama 200 kali pada return yang dikocok (tidak ada pola hari sama sekali). Hasilnya dengan benih 2026: hari terbaik in-sample tetap terbaik out-of-sample hanya 14% dari percobaan (sekitar 1/7, persis tebakan acak), dan keunggulan rata-ratanya menyusut dari −0,32% (in-sample) menjadi +0,02% (out-of-sample). Jadi “keunggulan” −0,23% di data nyata berukuran seperti yang biasa dihasilkan kebetulan saja.</p>`,
      widget: "overfit",
      behindTheScenes: `<pre><code>// rata-rata biaya per koin untuk hari w = rata-rata harmonik harga di hari w
avgCost(w) = n / Σ (1 / P_t)  untuk t di hari w
rel(w) = avgCost(w) / rata-rata avgCost semua hari − 1
// uji acak: kocok return harian → bangun harga sintetis → ulangi studi</code></pre>
      <p>Satu pengujian out-of-sample juga bisa “lolos” karena kebetulan (peluangnya sekitar 1 dari 7 di sini). Bila Anda mengulang-ulang pencarian sampai lolos out-of-sample, data out-of-sample itu pun ikut ter-overfit.</p>`,
    },
    {
      id: "on-chain",
      title: "5. Data on-chain: hashrate, difficulty, dan fee",
      html: `
        <p>Data on-chain berasal dari blok-blok Bitcoin itu sendiri, bukan dari bursa. Widget membaca statistik publik <b>jaringan utama</b> dari mempool.space melalui backend kita, <b>baca-saja</b>: tidak ada alamat, transaksi, atau dompet yang disentuh, sama seperti data harga.</p>
        <ul>
          <li><b>Hashrate</b> tidak bisa diukur langsung. Yang tersedia adalah <i>estimasi</i> dari difficulty dan waktu antar blok (Bitcoin Core: <code>getnetworkhashps</code>, “estimated network hashes per second”). Estimasi harian ini berisik karena jumlah blok per hari sendiri acak.</li>
          <li><b>Difficulty</b> disesuaikan setiap 2.016 blok supaya rata-rata waktu blok kembali ke sekitar 10 menit. Perubahannya dibatasi faktor 4 per penyesuaian. Hubungan perkiraannya: hashrate ≈ difficulty × 2<sup>32</sup> ÷ 600 detik.</li>
          <li><b>Fee</b> = rata-rata total fee per blok per hari. Imbalan blok = subsidi (sekarang 3,125 BTC, turun setengah setiap 210.000 blok) + fee.</li>
        </ul>
        <p>Data per 2 Des 2026: estimasi hashrate harian naik dari sekitar 10,9 PH/s (1 Jan 2014) ke sekitar 1,01 ZH/s. Penyesuaian terakhir (27 Nov 2026, blok 977.760) menaikkan difficulty 7,61% ke sekitar 145,09 T; dengan rumus di atas itu setara ±1,04 ZH/s, sedangkan estimasi hashrate saat ini ±0,97 ZH/s, selisih sekitar 7% karena keduanya mengukur jendela waktu yang berbeda. Dari 470 penyesuaian, 111 menurunkan difficulty; penurunan terbesar −27,94% pada 3 Juli 2021 (blok 689.472) setelah larangan penambangan di Tiongkok, kenaikan terbesar +300% (batas faktor 4) pada 16 Juli 2010.</p>
        <p>Rata-rata fee per blok pada 2 Des 2026 sekitar 0,022 BTC, kira-kira 0,7% dari imbalan blok (rata-rata setahun terakhir sekitar 0,6%). Puncak harian porsi fee terjadi pada 20 April 2024, hari halving: sekitar 9,7 BTC per blok, 75,6% dari imbalan blok.</p>`,
      widget: "onchain",
      behindTheScenes: `<p>Backend memanggil <code>/api/v1/mining/hashrate/all</code> dan <code>/api/v1/mining/blocks/fees/all</code> (cadangan: periode 3 tahun), menormalkan data ke satu baris per hari UTC, menyimpannya di SQLite, dan menyajikannya lewat <code>GET /api/onchain/mining</code> dengan pipeline yang sama seperti harga: cache → single-flight → sumber → SQLite → data basi berlabel. Browser tidak pernah memanggil mempool.space secara langsung. Hari dengan hashrate 0 di awal 2009 dibuang agar skala log tidak rusak. Porsi fee dihitung di browser: fee ÷ (subsidi menurut tinggi blok + fee).</p>`,
    },
    {
      id: "korelasi-palsu",
      title: "6. Korelasi level lawan korelasi perubahan",
      html: `
        <p>Harga BTC dan hashrate sama-sama naik selama bertahun-tahun. Korelasi antara <b>level</b> keduanya (ln harga dengan ln hashrate, mingguan sejak 2014) sekitar <b>0,95</b>. Korelasi antara <b>perubahan</b> mingguannya sekitar <b>0,00</b>.</p>
        <p>Dua deret yang sama-sama punya tren hampir selalu berkorelasi tinggi pada levelnya, walaupun tidak ada hubungan apa pun (<i>korelasi palsu</i>). Itulah sebabnya Level Mahir menghitung korelasi dari return, bukan dari harga. Korelasi level 0,95 tidak berarti hashrate menggerakkan harga, atau sebaliknya; dan korelasi perubahan 0,00 juga tidak membuktikan keduanya tidak berhubungan sama sekali, misalnya dengan jeda waktu.</p>
        <p>Data on-chain di modul ini adalah konteks tentang keamanan dan ekonomi jaringan. Modul ini tidak memakainya sebagai indikator harga, dan tidak ada aturan beli atau jual yang dibangun darinya.</p>`,
      behindTheScenes: `<p>Widget mengambil hashrate pada tanggal yang sama dengan tiap titik return mingguan BTC, lalu menghitung korelasi Pearson dua kali: atas ln(level) dan atas selisih ln mingguan. Menguji banyak indikator on-chain terhadap harga lalu melaporkan yang “paling berkorelasi” adalah contoh data snooping dari bagian 4.</p>`,
    },
    {
      id: "batasan",
      title: "7. Batasan wajib",
      html: `
        <ul>
          <li><b>Data historis tidak menjamin masa depan.</b> Monte Carlo dan bootstrap hanya mengocok ulang return yang pernah terjadi. Kejadian yang belum pernah ada di sampel tidak akan muncul di simulasi mana pun.</li>
          <li><b>Asumsi lebih menentukan daripada jumlah jalur.</b> 5.000 jalur dengan asumsi tren yang keliru tetap keliru; jumlah jalur hanya mengurangi keacakan simulasi, bukan ketidakpastian dunia nyata.</li>
          <li><b>Risiko overfitting.</b> Setiap parameter yang dipilih setelah melihat data (periode sampel, horizon, hari beli, interval) membuat hasil tampak lebih baik daripada yang bisa diharapkan. Hitung berapa varian yang sudah dicoba, dan simpan data out-of-sample untuk satu pengujian akhir.</li>
          <li><b>Survivorship bias.</b> Kita mempelajari Bitcoin karena ia masih ada. Aset yang gagal tidak ikut dihitung.</li>
          <li><b>Jendela tumpang tindih tidak independen.</b> Ratusan tanggal mulai bukan ratusan bukti terpisah.</li>
          <li><b>Data on-chain adalah estimasi.</b> Hashrate diperkirakan dari waktu blok; sumber lain bisa memberi angka sedikit berbeda.</li>
          <li><b>Bukan sinyal.</b> Tidak ada hasil di halaman ini yang memberi tahu kapan atau berapa harus membeli atau menjual. Ini simulasi edukatif.</li>
        </ul>`,
      behindTheScenes: `<p>Cara melaporkan hasil simulasi dengan jujur: sebutkan sumber dan tanggal data, frekuensi (harian atau mingguan), periode sampel, metode, asumsi tren, horizon, jumlah jalur, benih, dan berapa varian yang sudah dicoba sebelum hasil ini dipilih. Tanpa daftar itu, angka tidak bisa diperiksa ulang oleh orang lain.</p>`,
    },
  ],
  exercises: [
    { id: "e-mc-tangan", text: "Hitung dengan tangan: DCA 1 unit per minggu selama 2 minggu, return log minggu 1 = +ln 2 dan minggu 2 = −ln 2. Berapa rasio nilai ÷ disetor untuk DCA dan untuk lump sum? Ulangi dengan urutan return dibalik." },
    { id: "e-mc-tren", text: "Di widget Monte Carlo, catat median dan peluang rugi DCA dengan tren nol dan tren historis untuk sampel 2014 dan 2022. Tulis dalam satu kalimat apa yang sebenarnya diubah oleh pilihan tren." },
    { id: "e-mc-benih", text: "Jalankan Monte Carlo dengan tiga benih berbeda dan 1.000 lalu 5.000 jalur. Catat persentil 5 dan 95. Mana yang lebih menggeser angka: benih atau asumsi tren?" },
    { id: "e-sens", text: "Di widget sensitivitas, bandingkan horizon 1 dan 3 tahun. Catat rentang karena tanggal mulai, rentang karena interval, dan bagian tanggal mulai yang rugi. Jelaskan mengapa 120 jendela yang tumpang tindih bukan 120 bukti terpisah." },
    { id: "e-overfit", text: "Jalankan uji acak di widget overfitting. Catat berapa persen hari terbaik in-sample tetap terbaik out-of-sample, lalu bandingkan dengan 1/7. Tuliskan apa artinya bagi klaim “hari X paling murah untuk membeli”." },
    { id: "e-onchain", text: "Ambil difficulty penyesuaian terakhir di tabel widget on-chain, hitung difficulty × 2^32 ÷ 600, lalu bandingkan dengan estimasi hashrate terakhir di grafik. Jelaskan dari mana selisihnya." },
  ],
  checklist: [
    { id: "c-mc", text: "Saya bisa menjelaskan cara kerja Monte Carlo bootstrap, bootstrap blok, dan normal, beserta asumsi masing-masing." },
    { id: "c-tren", text: "Saya bisa menjelaskan mengapa asumsi tren lebih menentukan hasil daripada jumlah jalur atau benih acak." },
    { id: "c-kipas", text: "Saya bisa membaca grafik kipas (persentil 5, 25, 50, 75, 95) tanpa menyebut persentil 5 sebagai “kasus terburuk”." },
    { id: "c-sens", text: "Saya bisa membandingkan pengaruh tanggal mulai dan interval pada DCA dan menyebut keterbatasan jendela yang tumpang tindih." },
    { id: "c-snoop", text: "Saya bisa menjelaskan data snooping, pemisahan in-sample/out-of-sample, dan mengapa “pemenang” dari banyak percobaan cenderung mengecewakan." },
    { id: "c-onchain", text: "Saya bisa menjelaskan hashrate (estimasi), penyesuaian difficulty setiap 2.016 blok, porsi fee dari imbalan blok, dan beda korelasi level dengan korelasi perubahan." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Monte Carlo bootstrap dengan sampel return sejak 2014 memberi median DCA 3 tahun +86% dengan tren historis dan +7% dengan tren nol. Apa yang paling tepat?",
      options: ["Bitcoin pasti naik 86% dalam 3 tahun", "Selisihnya berasal dari asumsi tren yang dimasukkan, bukan dari pengetahuan tentang masa depan", "Tren nol selalu benar", "Jumlah jalur kurang banyak"],
      answer: 1,
      why: "Tren historis mengandaikan rata-rata return masa lalu berulang; tren nol menghapusnya. Data yang sama memberi jawaban sangat berbeda karena asumsi, bukan karena simulasi tahu masa depan.",
    },
    {
      id: "q2",
      q: "Mengapa simulasi memakai benih acak yang bisa diatur?",
      options: ["Supaya hasil lebih tinggi", "Supaya jalur menjadi nyata", "Supaya hasil dapat diulang dan diperiksa orang lain dengan angka yang sama persis", "Karena komputer tidak bisa membuat angka acak sama sekali"],
      answer: 2,
      why: "Generator deterministik dengan benih yang sama memberi urutan yang sama. Mengganti benih memperlihatkan seberapa besar hasil berubah karena keacakan simulasi saja.",
    },
    {
      id: "q3",
      q: "Pada grafik kipas, persentil 5 nilai DCA di minggu 156 adalah −62%. Pernyataan yang benar?",
      options: ["Kerugian paling buruk yang mungkin adalah −62%", "5% jalur simulasi berakhir lebih buruk dari −62%, dan kenyataan bisa lebih buruk dari semua jalur", "95% investor akan rugi 62%", "Persentil 5 adalah prediksi tahun depan"],
      answer: 1,
      why: "Persentil 5 bukan batas bawah. Simulasi hanya mengocok return yang pernah terjadi, sehingga kejadian di luar sampel tidak terwakili.",
    },
    {
      id: "q4",
      q: "Apa kelebihan bootstrap blok dibanding bootstrap biasa?",
      options: ["Mempertahankan sebagian urutan return (misalnya pekan buruk yang beruntun)", "Menghapus ekor gemuk", "Membuat simulasi bisa meramal", "Tidak butuh data historis"],
      answer: 0,
      why: "Bootstrap biasa mengambil tiap minggu secara independen, sehingga pengelompokan volatilitas hilang. Blok 8 minggu mempertahankan sebagian pola itu, walau tetap tidak sempurna.",
    },
    {
      id: "q5",
      q: "Di data DCA 3 tahun sejak 2014, rentang hasil karena tanggal mulai sekitar 3.133 poin persentase, karena interval sekitar 3,5 poin. Kesimpulan yang jujur?",
      options: ["DCA harian pasti lebih baik", "Interval adalah keputusan terpenting", "Hasil ini membuktikan kapan harus mulai membeli", "Di periode ini tanggal mulai jauh lebih berpengaruh daripada interval, padahal tanggal mulai tidak bisa dipilih dengan pengetahuan masa depan"],
      answer: 3,
      why: "Perbandingan ini deskripsi data masa lalu. Ia menunjukkan sumber ketidakpastian terbesar, bukan cara memilih waktu.",
    },
    {
      id: "q6",
      q: "Anda mencoba 7 hari beli pada 1 tahun data dan menemukan Kamis paling murah 0,3%. Apa risiko utamanya?",
      options: ["Tidak ada, data tidak bisa berbohong", "Data snooping: dari 7 percobaan pasti ada satu yang tampak terbaik karena kebetulan", "Kamis memang selalu lebih murah", "Satu tahun data terlalu banyak"],
      answer: 1,
      why: "Pada return acak tanpa pola, hari terbaik in-sample hanya tetap terbaik sekitar 1/7 kali, dan keunggulannya menyusut mendekati nol di out-of-sample.",
    },
    {
      id: "q7",
      q: "Mengapa data out-of-sample harus disimpan dan dipakai hanya sekali?",
      options: ["Karena memakai berulang-ulang sambil mengubah aturan membuatnya ikut ter-overfit", "Karena data out-of-sample selalu lebih akurat", "Karena aturan hukum", "Supaya grafik lebih rapi"],
      answer: 0,
      why: "Setiap kali aturan diubah setelah melihat hasil out-of-sample, data itu berubah fungsi menjadi data penyetelan.",
    },
    {
      id: "q8",
      q: "Difficulty terakhir 145,09 × 10¹² (T). Perkiraan hashrate yang sesuai (difficulty × 2³² ÷ 600)?",
      options: ["Sekitar 145 TH/s", "Sekitar 1,04 EH/s", "Sekitar 1,04 ZH/s", "Sekitar 600 PH/s"],
      answer: 2,
      why: "145,09 × 10¹² × 4,295 × 10⁹ ÷ 600 ≈ 1,04 × 10²¹ H/s = 1,04 ZH/s. Estimasi hashrate harian bisa berbeda beberapa persen karena jendela waktunya berbeda.",
    },
    {
      id: "q9",
      q: "Mengapa porsi fee dari imbalan blok melonjak ke ±75% pada 20 April 2024?",
      options: ["Subsidi blok dihapus", "Hari halving bersamaan dengan lonjakan permintaan ruang blok, sehingga fee per blok sangat tinggi untuk sementara", "Difficulty turun 75%", "Mempool.space mengganti satuan"],
      answer: 1,
      why: "Subsidi turun dari 6,25 ke 3,125 BTC di blok 840.000 dan pada hari yang sama fee per blok rata-rata sekitar 9,7 BTC. Porsinya kembali di bawah beberapa persen setelahnya.",
    },
    {
      id: "q10",
      q: "Korelasi level ln(harga) dan ln(hashrate) sejak 2014 sekitar 0,95, korelasi perubahan mingguannya sekitar 0,00. Apa yang tepat?",
      options: ["Hashrate menggerakkan harga", "Harga menggerakkan hashrate minggu yang sama", "Hashrate adalah sinyal beli", "Dua deret yang sama-sama bertren hampir selalu berkorelasi tinggi pada levelnya; korelasi level ini tidak menunjukkan sebab-akibat"],
      answer: 3,
      why: "Korelasi level antar deret bertren sering palsu. Korelasi perubahan yang mendekati nol juga belum membuktikan tidak ada hubungan dengan jeda waktu; yang pasti, tidak ada sinyal di sini.",
    },
  ],
  sources: [
    { label: "mempool.space: REST API (statistik penambangan, fee blok)", url: "https://mempool.space/docs/api/rest" },
    { label: "Bitcoin Core 30.0.0 RPC: getnetworkhashps", url: "https://bitcoincore.org/en/doc/30.0.0/rpc/mining/getnetworkhashps/" },
    { label: "Bitcoin Core: src/pow.cpp (penyesuaian difficulty, batas faktor 4)", url: "https://github.com/bitcoin/bitcoin/blob/master/src/pow.cpp" },
    { label: "Bitcoin Wiki: Difficulty", url: "https://en.bitcoin.it/wiki/Difficulty" },
    { label: "Bitcoin Developer Reference: Block chain (target, nBits)", url: "https://developer.bitcoin.org/reference/block_chain.html" },
    { label: "NIST/SEMATECH e-Handbook: Bootstrap Plot", url: "https://www.itl.nist.gov/div898/handbook/eda/section3/bootplot.htm" },
    { label: "NIST/SEMATECH e-Handbook: What do we do when data are non-normal", url: "https://www.itl.nist.gov/div898/handbook/pmc/section5/pmc52.htm" },
  ],
};
