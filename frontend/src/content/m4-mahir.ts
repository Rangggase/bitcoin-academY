import type { LevelContent } from "./types";

// Angka data nyata di teks ini dihitung dari data backend lokal (mempool.space, NBP lewat Frankfurter, ECB) per 2 Des 2026
// dengan fungsi di core/risk.ts dan core/backtest.ts. Halaman tetap menghitung ulang dari data terbaru di widget.
export const m4Mahir: LevelContent = {
  module: "m4",
  level: "mahir",
  title: "Modul 4 · Mahir: metrik risiko, korelasi, dan backtest yang jujur",
  intro:
    "Level ini mengukur risiko dari data harga: log return, volatilitas, max drawdown, rata-rata biaya per koin, rasio Sharpe sederhana, dan korelasi dengan emas serta Rupiah. Lalu Anda membuat backtest yang dijaga dari look-ahead bias dan menghitung dampak fee serta slippage. Semua angka adalah deskripsi data masa lalu untuk belajar: bukan prediksi, bukan saran investasi, bukan sinyal beli atau jual.",
  sections: [
    {
      id: "log-return",
      title: "1. Log return: cara menjumlahkan perubahan harga",
      html: `
        <p><b>Analogi:</b> naik 10% lalu turun 10% tidak kembali ke titik awal. Dari 100 menjadi 110, lalu 99. Menjumlahkan “+10% − 10% = 0%” memberi jawaban yang salah.</p>
        <p><b>Istilah teknis:</b> <i>return sederhana</i> adalah P<sub>t</sub>/P<sub>t−1</sub> − 1. <i>Log return</i> adalah ln(P<sub>t</sub>/P<sub>t−1</sub>). Log return dapat dijumlahkan: jumlah semua log return dalam satu rentang sama dengan ln(P<sub>akhir</sub>/P<sub>awal</sub>). Contoh di atas: ln(1,1) + ln(0,9) = −0,01005, dan e<sup>−0,01005</sup> − 1 = −1%, persis 100 → 99.</p>
        <p>Naik 100% lalu turun 50% juga kembali ke titik awal. Dalam log return keduanya simetris: +0,693 dan −0,693.</p>
        <p><b>Ekor gemuk:</b> histogram di bawah membandingkan sebaran return nyata dengan kurva normal yang punya rata-rata dan simpangan baku sama. Pada return harian BTC sejak Februari 2022, <i>kurtosis berlebih</i> sekitar 4,3 (kurva normal = 0): hari-hari ekstrem jauh lebih sering daripada yang diperkirakan kurva normal. Hari terburuk di periode itu −15,4% (log) pada 9 November 2022.</p>`,
      widget: "returns",
      behindTheScenes: `<pre><code>logReturns = pts.slice(1).map((p, i) => Math.log(p.p / pts[i].p))
// kurtosis berlebih (momen): m4 / m2² − 3,  m_k = rata-rata (r − r̄)^k</code></pre>
      <p>Data harga BTC sebelum sekitar 24 Februari 2022 hanya mingguan. Karena itu periode panjang memakai return MINGGUAN pada grid tetap yang dijangkarkan ke tanggal data; mencampur return harian dan mingguan dalam satu hitungan akan menghasilkan statistik yang keliru (banyak return 0 palsu, lalu lompatan besar).</p>`,
    },
    {
      id: "volatilitas-drawdown",
      title: "2. Volatilitas dan max drawdown",
      html: `
        <p><b>Volatilitas tahunan</b> = simpangan baku log return per periode × √(jumlah periode per tahun). Bitcoin diperdagangkan setiap hari, jadi untuk data harian dipakai 365 (bukan 252 hari bursa saham); untuk mingguan 365/7. Rumus ini mengandaikan return antar periode independen, sehingga hasilnya perkiraan kasar.</p>
        <p><b>Max drawdown</b> adalah penurunan terdalam dari puncak sebelumnya ke lembah berikutnya: min(P<sub>t</sub> / puncak sejauh ini − 1). Contoh dengan tangan: harga 100, 120, 90, 130, 65, 70. Puncak tertinggi sebelum lembah 65 adalah 130, jadi max drawdown = 65/130 − 1 = −50%. Penurunan 120 → 90 (−25%) bukan yang terdalam.</p>
        <p>Dalam data nyata: dari puncak mingguan 21 Oktober 2021 (sekitar US$66.000) ke lembah 21 November 2022 (sekitar US$15.800) BTC turun sekitar 76%. Pada grafik drawdown, penurunan seperti itu tampak sebagai <b>lembah</b>; garis kembali ke 0% saat harga kembali ke puncak lama.</p>
        <p>Widget di bawah membandingkan BTC dengan emas (USD per troy ounce, data harian NBP). Perbandingan ini hanya menunjukkan perbedaan besarnya fluktuasi di masa lalu, bukan aset mana yang “lebih baik”.</p>`,
      widget: "risk",
      behindTheScenes: `<pre><code>let puncak = pts[0].p, mdd = 0
for (const p of pts) {
  puncak = Math.max(puncak, p.p)
  mdd = Math.min(mdd, p.p / puncak - 1)
}</code></pre>
      <p>Emas hanya punya harga pada hari kerja di Polandia. Pada grid harian, akhir pekan memakai harga Jumat (return 0); jumlah kuadrat return setahun tidak berubah, sehingga volatilitas tahunan tetap sebanding.</p>`,
    },
    {
      id: "sharpe",
      title: "3. Rasio Sharpe sederhana",
      html: `
        <p><b>Analogi:</b> dua jalan menuju tempat yang sama. Yang satu mulus, yang lain penuh lubang. Rasio Sharpe mengukur “jarak tempuh per guncangan”.</p>
        <p><b>Istilah teknis:</b> rasio Sharpe ex post (Sharpe, 1994) = rata-rata return selisih ÷ simpangan baku return selisih, dengan return selisih = return periode − return bebas risiko periode itu. Hasil per periode dikalikan √(periode per tahun).</p>
        <p><b>Contoh dengan tangan:</b> return per kuartal 10%, −5%, 2%, 3%, bebas risiko 0. Rata-rata 2,5%; simpangan baku sampel 6,14%; per kuartal 0,407; disetahunkan × √4 = <b>0,81</b>.</p>
        <p>Batasannya penting: Sharpe memperlakukan naik dan turun sebagai “guncangan” yang sama, mengandaikan sebaran return cukup normal (padahal ekor BTC gemuk), dan sangat bergantung pada periode yang dipilih. Pada data harian 365 hari terakhir (per 2 Desember 2026) Sharpe BTC negatif, sedangkan pada data mingguan sejak 2014 positif. Angka yang sama tidak berlaku untuk periode lain.</p>`,
      behindTheScenes: `<pre><code>rfPeriode = (1 + rfTahunan) ** (1 / periodePerTahun) - 1
selisih = returnSederhana.map(r => r - rfPeriode)
sharpe = mean(selisih) / stdev(selisih) * Math.sqrt(periodePerTahun)</code></pre>
      <p>Sharpe memakai return sederhana (sesuai definisi aslinya), sedangkan volatilitas di halaman ini memakai log return. Coba ubah suku bunga bebas risiko di widget bagian 2: Sharpe turun karena tolok ukurnya naik.</p>`,
    },
    {
      id: "rata-rata-biaya",
      title: "4. Rata-rata biaya per koin",
      html: `
        <p><b>Rata-rata biaya per koin</b> = total uang yang keluar (termasuk fee) ÷ jumlah BTC yang didapat. Untuk DCA dengan nominal tetap tanpa biaya, nilainya sama dengan <i>rata-rata harmonik</i> harga beli, yang selalu ≤ rata-rata biasa.</p>
        <p><b>Contoh dengan tangan:</b> beli US$100 di harga 50 (2 BTC) dan US$100 di harga 100 (1 BTC). Rata-rata biaya = 200 ÷ 3 = 66,67, bukan (50 + 100)/2 = 75. Nominal tetap membeli lebih banyak koin saat harga rendah.</p>
        <p>Rata-rata biaya yang lebih rendah <b>tidak otomatis</b> berarti hasil lebih baik. Aturan yang menyetor lebih banyak saat harga turun memang bisa menurunkan rata-rata biaya, tetapi juga menaruh lebih banyak uang ke aset yang sedang turun. Di backtest (bagian 6), lihat juga total disetor dan laba/rugi dalam USD, bukan hanya rata-rata biaya.</p>`,
      behindTheScenes: `<pre><code>rataBiaya = totalDisetorTermasukFee / totalBTC
// tanpa biaya: n × A / Σ(A / harga_i) = n / Σ(1 / harga_i)  → rata-rata harmonik</code></pre>`,
    },
    {
      id: "korelasi",
      title: "5. Korelasi: emas dan Rupiah",
      html: `
        <p><b>Istilah teknis:</b> koefisien korelasi Pearson (r) mengukur seberapa kuat dua deret bergerak searah secara linear, dari −1 (selalu berlawanan) lewat 0 (tidak berhubungan linear) sampai +1 (selalu searah). Yang dikorelasikan adalah <b>return</b>, bukan harga: dua harga yang sama-sama naik bertahun-tahun bisa tampak “berkorelasi” padahal gerak mingguannya tidak berhubungan.</p>
        <p>Pada log return mingguan sejak 2014 (data sampai Desember 2026), korelasi BTC dengan emas sekitar +0,13, dan dengan kurs USD/IDR sekitar −0,16. Keduanya sangat lemah. Korelasi bergulir 52 minggu BTC–emas berkisar dari sekitar −0,24 (awal 2016) sampai +0,60 (November 2020): korelasi berubah dari waktu ke waktu, jadi satu angka untuk seluruh periode bisa menyesatkan.</p>
        <p><b>Ingat:</b> korelasi bukan sebab-akibat, dan korelasi masa lalu tidak menjamin hubungan yang sama di masa depan.</p>`,
      widget: "correlation",
      behindTheScenes: `<pre><code>r = Σ(x − x̄)(y − ȳ) / √(Σ(x − x̄)² · Σ(y − ȳ)²)</code></pre>
      <p>Pasangan tanggal hanya dipakai bila KEDUA deret punya harga segar (paling lama 3 hari) pada tanggal grid; return dihitung antar tanggal yang lolos, sehingga periode keduanya selalu sejajar. Grafik korelasi memakai skala tetap −1 sampai +1 dan diagram pencar memakai satuan simpangan baku (z) dengan skala X dan Y yang sama, agar hubungan lemah tidak terlihat kuat.</p>`,
    },
    {
      id: "backtest-lookahead",
      title: "6. Backtest dan look-ahead bias",
      html: `
        <p><b>Analogi:</b> mengerjakan ujian dengan kunci jawaban di sebelah. Nilainya sempurna, tetapi tidak mengatakan apa pun tentang kemampuan Anda.</p>
        <p><b>Istilah teknis:</b> <i>backtest</i> menjalankan aturan pada data masa lalu seolah-olah waktu berjalan maju. <i>Look-ahead bias</i> terjadi bila keputusan pada hari t memakai data yang baru diketahui setelah t. Contoh yang sering tidak disadari: memakai harga penutupan hari ini untuk memutuskan, lalu membeli di harga yang sama (off-by-one).</p>
        <p>Mesin backtest di sini memberi aturan sebuah <code>PastView</code>: keputusan untuk hari t hanya boleh membaca harga sampai t−1, eksekusi di harga hari t. Membaca lebih jauh menghentikan backtest dengan <code>LookAheadError</code>. Penjaga bisa dimatikan untuk demonstrasi; hasilnya diberi label <b>MUSTAHIL</b> beserta jumlah intipan ke masa depan.</p>
        <p>Yang bisa Anda amati (data sampai 2 Desember 2026, mingguan, sejak September 2022): aturan “beli di harga terendah 7 hari ke depan” menurunkan rata-rata biaya sekitar 3% dibanding DCA tetap, hasil yang tidak mungkin dicapai. Versi bocor dari aturan rata-rata 200 hari justru memberi angka yang hampir sama dengan versi jujur. Itulah bahayanya: kebocoran kecil sering tidak terlihat dari hasilnya, jadi harus dicegah oleh kode, bukan ditebak dari angka.</p>
        <p><b>Tentang aturan contoh:</b> aturan rata-rata 200 hari (setor 2× bila harga kemarin di bawah rata-rata, 0,5× bila tidak) hanya bahan latihan. Pada 28 jendela 1 tahun sejak 2012, rata-rata biayanya lebih rendah dari DCA tetap di 19 jendela, sama di 6, dan lebih tinggi di 3 (saat harga naik tajam). Tetapi modal yang disetor sangat berbeda (US$2.650 sampai US$10.600 per tahun, DCA tetap sekitar US$5.200), dan pada jendela 2018 rugi dalam USD-nya lebih besar (sekitar −US$3.700 vs −US$2.400). Parameternya dipilih bebas, dan mencoba-coba parameter sampai hasil masa lalu tampak bagus adalah <i>overfitting</i>. Ini bukan strategi yang disarankan.</p>`,
      widget: "backtest",
      behindTheScenes: `<p>Aturan yang dihentikan penjaga tidak pernah menghasilkan angka; dalam mode curang setiap pembacaan data masa depan dihitung. Sebelum 24 Februari 2022 data harga hanya mingguan: hari tanpa harga memakai harga terakhir yang tercatat (bisa basi sampai 6 hari), dan catatan ini ditampilkan di bawah hasil.</p>
      <p>Penjaga hanya mencegah satu jenis kesalahan. Kesalahan lain tetap mungkin: <i>survivorship bias</i> (hanya menguji aset yang masih ada), data yang direvisi setelah terbit, dan memilih periode atau parameter setelah melihat hasil.</p>`,
    },
    {
      id: "fee-slippage",
      title: "7. Skenario fee dan slippage",
      html: `
        <p><b>Fee</b> adalah biaya layanan per order: bisa persentase dari nilai order, bisa tetap per order, atau keduanya. <b>Slippage</b> adalah selisih antara harga yang diharapkan dan harga eksekusi sebenarnya; dalam simulasi ini harga eksekusi dibuat lebih buruk sekian <i>basis poin</i> (1 bp = 0,01%).</p>
        <p><b>Contoh dengan tangan:</b> order US$100, fee 1% + US$1, slippage 100 bp, harga 100. Uang bersih = 100 × 0,99 − 1 = 98; harga eksekusi 101; BTC didapat 98/101 = 0,9703, bukan 1. Bila setorannya US$1 dan fee tetap US$1, order itu tidak masuk akal dan dilewati.</p>
        <p>Dengan anggaran yang sama per bulan, membeli harian berarti order yang jauh lebih kecil. Fee tetap per order lalu memakan bagian yang jauh lebih besar. Contoh (US$300 per bulan, fee 0,5% + US$1, slippage 20 bp, sejak September 2022): bagian yang hilang sekitar 10,8% untuk harian, 2,1% mingguan, dan 1,0% bulanan.</p>`,
      widget: "costs",
      behindTheScenes: `<pre><code>bersih = setoran × (1 − feePersen) − feeTetap
hargaEksekusi = harga × (1 + slippageBp / 10000)
btc = bersih / hargaEksekusi
hilangKarenaSlippage = bersih − btc × harga</code></pre>
      <p>Angka fee dan slippage di widget adalah contoh yang bisa diubah, bukan tarif penyedia tertentu. Pajak, spread jual-beli, dan biaya transfer tidak dihitung.</p>`,
    },
    {
      id: "batasan",
      title: "8. Batasan semua angka di halaman ini",
      html: `
        <ul>
          <li><b>Masa lalu bukan masa depan.</b> Semua metrik menggambarkan periode yang dipilih. Volatilitas, korelasi, dan hasil backtest bisa sangat berbeda di periode lain.</li>
          <li><b>Pilihan periode mengubah cerita.</b> Sharpe 1 tahun terakhir dan Sharpe sejak 2014 bisa berlawanan tanda. Selalu sebutkan periode, frekuensi data, dan sumbernya.</li>
          <li><b>Kualitas data.</b> Data BTC lama hanya mingguan, emas hanya hari kerja, dan kurs ECB tidak terbit saat hari libur ECB. Semua celah ini ditandai, bukan disembunyikan.</li>
          <li><b>Model sederhana.</b> Volatilitas tahunan mengandaikan return independen; Sharpe mengandaikan sebaran mendekati normal. Keduanya tidak sepenuhnya cocok untuk BTC.</li>
          <li><b>Bukan sinyal.</b> Tidak ada angka di halaman ini yang memberi tahu kapan membeli atau menjual.</li>
        </ul>`,
      behindTheScenes: `<p>Level Expert akan menambah simulasi Monte Carlo dan analisis sensitivitas terhadap interval dan tanggal mulai, untuk menunjukkan seberapa lebar rentang hasil yang mungkin, beserta keterbatasannya (risiko overfitting, data historis tidak menjamin masa depan).</p>`,
    },
  ],
  exercises: [
    { id: "e-log", text: "Hitung dengan tangan: harga 100 → 125 → 100. Tulis return sederhana dan log return tiap langkah, lalu jumlahkan masing-masing. Mana yang jumlahnya cocok dengan perubahan total 0%?" },
    { id: "e-mdd", text: "Hitung dengan tangan max drawdown dari deret 50, 80, 60, 100, 40, 90, 110. Tulis puncak, lembah, dan tanggal (urutan) pemulihannya." },
    { id: "e-ekor", text: "Di widget log return, bandingkan periode 1 tahun harian dengan sejak 2014 mingguan. Catat kurtosis berlebih dan jumlah periode di luar 3σ untuk keduanya, lalu bandingkan dengan perkiraan distribusi normal." },
    { id: "e-sharpe", text: "Di widget risiko, ubah suku bunga bebas risiko dari 0% ke 5%. Catat perubahan Sharpe BTC dan emas, lalu jelaskan mengapa nilainya turun." },
    { id: "e-lookahead", text: "Di widget backtest, pilih aturan bocor dengan penjaga aktif, salin pesan LookAheadError-nya, lalu jelaskan baris kode mana yang membaca data hari ini. Matikan penjaga dan bandingkan angkanya dengan aturan jujur." },
    { id: "e-fee", text: "Di widget fee dan slippage, cari fee tetap per order yang membuat pembelian harian kehilangan lebih dari 20% sementara bulanan masih di bawah 2%. Jelaskan dari rumus mengapa jadwal harian paling terpengaruh." },
  ],
  checklist: [
    { id: "c-log", text: "Saya bisa menjelaskan mengapa log return dapat dijumlahkan dan return sederhana tidak." },
    { id: "c-vol", text: "Saya bisa menghitung volatilitas tahunan dari data harian atau mingguan dan menyebutkan asumsinya." },
    { id: "c-mdd", text: "Saya bisa menghitung max drawdown dengan tangan dan membacanya sebagai lembah di grafik drawdown." },
    { id: "c-sharpe", text: "Saya bisa menghitung rasio Sharpe sederhana dan menyebut tiga keterbatasannya." },
    { id: "c-korelasi", text: "Saya bisa menjelaskan mengapa korelasi dihitung dari return pada tanggal yang sejajar, dan mengapa korelasi berubah dari waktu ke waktu." },
    { id: "c-backtest", text: "Saya bisa menjelaskan look-ahead bias, cara penjaga mencegahnya, dan mengapa fee tetap paling terasa pada order kecil yang sering." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Harga naik 25% lalu turun 20%. Jumlah log return kedua langkah adalah…",
      options: ["+5%", "0, karena harga kembali ke titik awal", "−5%", "Tidak bisa dihitung"],
      answer: 1,
      why: "1,25 × 0,8 = 1. ln(1,25) + ln(0,8) = 0,2231 − 0,2231 = 0. Menjumlahkan return sederhana (+25% − 20% = +5%) memberi jawaban yang salah.",
    },
    {
      id: "q2",
      q: "Simpangan baku log return harian BTC 2,5%. Perkiraan volatilitas tahunannya (BTC diperdagangkan setiap hari)?",
      options: ["2,5% × 365 ≈ 912%", "2,5% × √252 ≈ 40%", "2,5% × 12 = 30%", "2,5% × √365 ≈ 48%"],
      answer: 3,
      why: "Volatilitas bertambah sebanding akar waktu (bila return independen). Bitcoin punya 365 hari perdagangan per tahun, bukan 252.",
    },
    {
      id: "q3",
      q: "Deret harga 100, 150, 120, 200, 110, 210. Berapa max drawdown-nya?",
      options: ["−20%", "−45%", "−26,7%", "−50%"],
      answer: 1,
      why: "Puncak 200 lalu lembah 110: 110/200 − 1 = −45%. Penurunan 150 → 120 hanya −20%.",
    },
    {
      id: "q4",
      q: "Mengapa histogram return BTC dibandingkan dengan kurva normal?",
      options: ["Untuk memperlihatkan ekor gemuk: kejadian ekstrem lebih sering daripada perkiraan kurva normal", "Karena return BTC pasti berdistribusi normal", "Untuk meramal return besok", "Agar grafik lebih menarik"],
      answer: 0,
      why: "Kurtosis berlebih yang positif dan banyaknya periode di luar 3σ menunjukkan sebaran yang lebih berekor daripada normal; ini juga membatasi tafsiran Sharpe.",
    },
    {
      id: "q5",
      q: "Return per periode 4%, −2%, 3%, −1%, bebas risiko 0. Apa yang terjadi pada rasio Sharpe bila suku bunga bebas risiko dinaikkan?",
      options: ["Naik", "Tetap", "Turun", "Menjadi tak terhingga"],
      answer: 2,
      why: "Pembilangnya (rata-rata return − bebas risiko) mengecil, sedangkan simpangan bakunya tidak berubah.",
    },
    {
      id: "q6",
      q: "Beli US$100 di harga 20 dan US$100 di harga 80, tanpa biaya. Rata-rata biaya per koin?",
      options: ["50", "40", "32", "64"],
      answer: 2,
      why: "BTC didapat 5 + 1,25 = 6,25. Rata-rata biaya = 200 ÷ 6,25 = 32 (rata-rata harmonik), lebih rendah dari rata-rata biasa 50.",
    },
    {
      id: "q7",
      q: "Korelasi log return mingguan BTC dan emas sejak 2014 sekitar +0,13. Kesimpulan yang tepat?",
      options: ["Emas menyebabkan BTC naik", "Hubungan linear gerak mingguannya lemah pada periode itu, dan bisa berubah di periode lain", "BTC dan emas pasti bergerak berlawanan", "Korelasi ini menjamin hubungan yang sama tahun depan"],
      answer: 1,
      why: "r ≈ 0,13 berarti hubungan linear lemah. Korelasi bukan sebab-akibat, dan korelasi bergulir menunjukkan nilainya berubah-ubah.",
    },
    {
      id: "q8",
      q: "Kode backtest memutuskan setoran hari t memakai harga penutupan hari t, lalu membeli di harga itu. Masalahnya?",
      options: ["Tidak ada masalah", "Hanya masalah kecepatan", "Hanya masalah bila memakai data mingguan", "Look-ahead bias: harga penutupan hari t belum diketahui saat keputusan dibuat"],
      answer: 3,
      why: "Keputusan hanya boleh memakai data sampai t−1. Kebocoran off-by-one ini kadang tidak terlihat dari hasilnya, jadi harus dicegah di kode.",
    },
    {
      id: "q9",
      q: "Anggaran US$300 per bulan, fee tetap US$1 per order. Mana yang paling banyak kehilangan bagian karena fee tetap?",
      options: ["Beli harian (±US$9,86 per order)", "Beli mingguan (±US$69 per order)", "Beli bulanan (US$300 per order)", "Semuanya sama"],
      answer: 0,
      why: "Fee tetap US$1 dari order US$9,86 sekitar 10%, sedangkan dari US$300 hanya 0,33%.",
    },
    {
      id: "q10",
      q: "Sebuah aturan contoh punya rata-rata biaya lebih rendah dari DCA di banyak jendela masa lalu. Sikap yang paling jujur?",
      options: ["Ikuti aturan itu mulai sekarang", "Itu bukti aturan tersebut selalu lebih baik", "Itu deskripsi data masa lalu; periksa modal yang berbeda, laba/rugi dalam USD, jendela yang kalah, dan risiko overfitting", "Abaikan semua backtest karena selalu salah"],
      answer: 2,
      why: "Backtest yang jujur pun hanya menggambarkan masa lalu. Rata-rata biaya rendah bisa datang bersama modal lebih besar dan rugi USD lebih besar; parameternya pun dipilih bebas.",
    },
  ],
  sources: [
    { label: "William F. Sharpe (1994), The Sharpe Ratio", url: "https://web.stanford.edu/~wfsharpe/art/sr/sr.htm" },
    { label: "NIST/SEMATECH e-Handbook: Measures of Scale (simpangan baku)", url: "https://www.itl.nist.gov/div898/handbook/eda/section3/eda356.htm" },
    { label: "NIST/SEMATECH e-Handbook: Measures of Skewness and Kurtosis", url: "https://www.itl.nist.gov/div898/handbook/eda/section3/eda35b.htm" },
    { label: "Narodowy Bank Polski: API (kurs dan harga emas)", url: "https://api.nbp.pl/en.html" },
    { label: "Narodowy Bank Polski: Rates", url: "https://nbp.pl/en/statistic-and-financial-reporting/rates/" },
    { label: "Frankfurter: API kurs terbuka (penyedia NBP dan ECB)", url: "https://frankfurter.dev/" },
    { label: "Investor.gov (SEC): Slippage", url: "https://www.investor.gov/introduction-investing/investing-basics/glossary/slippage" },
  ],
};
