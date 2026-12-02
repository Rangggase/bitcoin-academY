import type { LevelContent } from "./types";

export const m4Pemula: LevelContent = {
  module: "m4",
  level: "pemula",
  title: "Modul 4 · Pemula: membaca harga dan menghitung DCA",
  intro:
    "Modul ini membahas data pasar: dari mana harga Bitcoin berasal, bagaimana aplikasi mengambilnya secara otomatis, seberapa besar harga berfluktuasi, dan bagaimana menghitung hasil membeli secara rutin (DCA) di masa lalu. Semua angka adalah simulasi edukatif atas data historis. Tidak ada sinyal beli atau jual, tidak ada rekomendasi, dan hasil masa lalu tidak menjamin apa pun tentang masa depan.",
  sections: [
    {
      id: "harga-pasar",
      title: "1. Dari mana “harga Bitcoin” berasal?",
      html: `
        <p><b>Analogi:</b> harga cabai di pasar. Setiap pedagang punya harga sendiri, dan “harga cabai hari ini” di berita adalah rangkuman dari banyak pedagang.</p>
        <p><b>Istilah teknis:</b> blockchain Bitcoin <b>tidak menyimpan harga</b>. Harga terbentuk di banyak bursa (exchange) tempat orang menukar BTC dengan mata uang lain, dan tiap bursa bisa sedikit berbeda.
        Situs agregator seperti CoinGecko atau mempool.space menggabungkan harga dari beberapa bursa menjadi satu angka indeks. Karena metodenya berbeda, dua sumber bisa menunjukkan angka yang sedikit berbeda untuk waktu yang sama.</p>
        <p>Grafik di bawah memakai <b>paling banyak satu harga per hari (UTC)</b> dalam dolar AS. Untuk rentang 1 tahun datanya dari CoinGecko; untuk rentang lebih panjang dari mempool.space, yang riwayatnya mulai Juli 2010. Data lama mempool.space hanya mingguan (harian baru sejak sekitar awal 2022), jadi garis sebelum itu lebih kasar.</p>
        <p><b>Coba:</b> bandingkan rentang 1 tahun dan “Semua”, lalu nyalakan skala logaritmik. Geser pembaca untuk melihat harga pada tanggal tertentu.</p>`,
      widget: "pricechart",
      behindTheScenes: `<p><b>Skala linear</b> menunjukkan selisih dolar: kenaikan dari $10 ke $20 hampir tak terlihat di samping kenaikan dari $50.000 ke $60.000.
      <b>Skala logaritmik</b> menunjukkan perubahan persentase: jarak $10 → $100 sama tingginya dengan $10.000 → $100.000, karena keduanya naik 10 kali lipat. Untuk rentang panjang, skala log lebih jujur dalam memperlihatkan fluktuasi di masa awal.</p>
      <p>Harga “harian” di sini adalah harga terakhir yang tercatat pada hari itu (UTC). Grafik ini bukan grafik candlestick dan tidak menampilkan volume, karena tujuannya memahami data, bukan trading.</p>`,
    },
    {
      id: "pipeline",
      title: "2. Bagaimana aplikasi mengambil data secara otomatis",
      html: `
        <p><b>Analogi:</b> petugas perpustakaan yang menyalin koran setiap pagi. Pengunjung membaca salinannya, sehingga koran asli tidak diminta berkali-kali.</p>
        <p><b>Istilah teknis:</b> browser Anda tidak memanggil CoinGecko langsung. Urutannya:</p>
        <ol>
          <li>Browser meminta <code>/api/price/history?range=1y</code> ke <b>backend lokal</b> (FastAPI di komputer Anda).</li>
          <li>Backend memeriksa <b>cache</b>. Bila data masih baru (10 menit untuk 1 tahun, 1 jam untuk rentang panjang), data langsung dikembalikan tanpa memanggil internet.</li>
          <li>Bila tidak ada di cache, backend memanggil <b>API publik</b> (antarmuka yang menyediakan data dalam format JSON). Bila sumber utama gagal atau membatasi permintaan (<b>rate limit</b>, HTTP 429), backend mencoba sekali lagi lalu beralih ke <b>sumber cadangan</b>.</li>
          <li>Bila semua sumber gagal, backend mengembalikan data terakhir yang berhasil, dengan tanda “data lama”.</li>
        </ol>
        <p>Alasan memakai backend: satu tempat untuk cache dan penanganan galat, browser tetap dibatasi kebijakan keamanan (CSP) agar hanya bicara ke server sendiri, dan API pihak ketiga tidak dibanjiri permintaan.</p>`,
      behindTheScenes: `<p>Contoh respons asli yang sudah disederhanakan:</p>
      <ul>
        <li>CoinGecko <code>/coins/bitcoin/market_chart</code>: <code>{"prices": [[1764720000000, 91320.08], …]}</code>, berisi waktu dalam milidetik dan harga USD. API publik tanpa kunci hanya melayani <b>365 hari terakhir</b> (diperiksa Desember 2026).</li>
        <li>mempool.space <code>/api/v1/historical-price?currency=USD</code>: <code>{"prices": [{"time": 1279497600, "USD": 0.08584}, …]}</code>, berisi waktu dalam detik. Data lama per minggu, data terbaru per jam.</li>
      </ul>
      <p>Backend menormalkan keduanya menjadi satu bentuk, <code>[detik awal hari UTC, harga]</code>, satu titik per hari. Tidak ada data pribadi yang dikirim ke sumber harga. Sumber hanya melihat alamat IP komputer yang menjalankan backend.
      Bila backend tidak berjalan, widget menawarkan <b>data ILUSTRASI</b> (deret acak buatan) yang diberi label jelas sebagai bukan harga nyata.</p>`,
    },
    {
      id: "fluktuasi",
      title: "3. Fluktuasi harga: membaca persentase dengan benar",
      html: `
        <p><b>Analogi:</b> naik tangga lalu turun lift. Turun separuh terasa sama dengan naik separuh, padahal tidak.</p>
        <p><b>Istilah teknis:</b> perubahan persentase dihitung relatif terhadap titik awal: <code>(harga_akhir − harga_awal) / harga_awal</code>. Akibatnya perubahan naik dan turun <b>tidak simetris</b>:</p>
        <ul>
          <li>Turun 50% (100 → 50) butuh naik <b>100%</b> (50 → 100) untuk kembali.</li>
          <li>Turun 80% (100 → 20) butuh naik <b>400%</b> untuk kembali.</li>
        </ul>
        <p>Harga Bitcoin dikenal sangat fluktuatif (volatil): dalam sejarahnya ada beberapa periode turun lebih dari 70% dari titik tertinggi. Anda bisa melihatnya sendiri di grafik dengan skala logaritmik. Ukuran volatilitas yang lebih formal (log return, drawdown) dibahas di level Mahir.</p>`,
      behindTheScenes: `<p>Rumus “naik berapa untuk kembali” setelah turun d (pecahan): <code>1/(1−d) − 1</code>. Untuk d = 0,5 hasilnya 1 (100%); untuk d = 0,8 hasilnya 4 (400%).
      Fluktuasi besar berarti hasil simulasi apa pun sangat bergantung pada tanggal mulai dan tanggal akhir yang dipilih.</p>`,
    },
    {
      id: "dca",
      title: "4. DCA: membeli dengan nominal tetap secara rutin",
      html: `
        <p><b>Analogi:</b> menabung beras dengan uang Rp50.000 setiap minggu. Saat beras mahal Anda mendapat sedikit, saat murah Anda mendapat lebih banyak.</p>
        <p><b>Istilah teknis:</b> <i>dollar-cost averaging</i> (DCA) adalah membeli dengan <b>nominal uang yang sama</b> pada <b>interval yang sama</b>, tanpa melihat harga. Untuk setiap pembelian: <code>BTC = nominal / harga</code>. Kalkulator menjumlahkan:</p>
        <ul>
          <li><b>Total investasi</b> = nominal × jumlah pembelian.</li>
          <li><b>Jumlah BTC</b> = jumlah BTC dari setiap pembelian.</li>
          <li><b>Nilai portofolio</b> = jumlah BTC × harga pada tanggal akhir.</li>
          <li><b>Persentase perubahan</b> = nilai portofolio / total investasi − 1.</li>
        </ul>
        <p>DCA <b>tidak menjamin untung</b>. Hasilnya bisa negatif, dan bisa sangat berbeda bila tanggal mulai atau akhir digeser beberapa bulan. DCA hanya cara menyebar waktu pembelian, bukan strategi yang “benar”. Perbandingan dengan membeli sekaligus (lump sum) ada di level Menengah.</p>
        <p><b>Coba:</b> hitung DCA 100 USD per minggu selama 3 tahun terakhir, lalu geser tanggal mulai dan perhatikan seberapa sensitif hasilnya.</p>`,
      widget: "dca",
      behindTheScenes: `<p>Rata-rata biaya per BTC pada DCA adalah <b>rata-rata harmonik</b> harga, bukan rata-rata biasa. Contoh: 100 USD pada harga 50 (2 BTC) dan 100 USD pada harga 200 (0,5 BTC) memberi 2,5 BTC seharga 200 USD, atau 80 USD per BTC. Rata-rata biasa kedua harga adalah 125.</p>
      <p>Bila tanggal beli tidak punya data harian (misalnya data mingguan sebelum sekitar 2022 di mempool.space), dipakai harga terakhir yang tercatat sebelum tanggal itu, dan kalkulator menyebutkan jarak terjauhnya. Biaya bursa, spread, dan pajak tidak dihitung.</p>`,
    },
    {
      id: "batasan",
      title: "5. Batasan simulasi dan cara membacanya dengan jujur",
      html: `
        <p><b>Analogi:</b> rekaman cuaca tahun lalu. Rekaman itu berguna untuk memahami pola, tetapi tidak memberi tahu apakah besok hujan.</p>
        <ul>
          <li><b>Data historis tidak menjamin masa depan.</b> Kalkulator hanya menjawab “apa yang akan terjadi bila dulu…”, bukan “apa yang akan terjadi”.</li>
          <li><b>Pemilihan rentang (cherry-picking).</b> Hampir setiap kesimpulan bisa “dibuktikan” dengan memilih tanggal yang cocok. Selalu coba beberapa rentang.</li>
          <li><b>Biaya nyata diabaikan:</b> fee bursa, spread, pajak, dan biaya penarikan.</li>
          <li><b>Sumber data bisa berbeda.</b> Agregator berbeda memberi angka berbeda, dan data lama bisa tidak lengkap.</li>
          <li><b>Risiko pribadi tidak dimodelkan:</b> kebutuhan dana, kehilangan kunci, peretasan bursa, dan regulasi.</li>
        </ul>
        <p>Aplikasi ini tidak memberi saran investasi. Bila Anda mempertimbangkan keputusan keuangan nyata, pelajari risikonya dari sumber resmi dan pertimbangkan berkonsultasi dengan penasihat berlisensi.</p>`,
      behindTheScenes: `<p>Level berikutnya menambah alat untuk membaca risiko secara lebih jujur: konversi ke Rupiah dan perbandingan dengan lump sum (Menengah); volatilitas, drawdown, dan backtest tanpa <i>look-ahead bias</i> (Mahir); serta Monte Carlo dan analisis sensitivitas (Expert). Semuanya tetap simulasi edukatif.</p>`,
    },
  ],
  exercises: [
    { id: "e-log", text: "Buka grafik rentang “Semua”, lalu bandingkan skala linear dan logaritmik. Jelaskan mengapa fluktuasi sebelum 2017 hampir tak terlihat di skala linear." },
    { id: "e-baca", text: "Dengan pembaca grafik 1 tahun, catat harga terendah, tertinggi, dan perubahan pertama → terakhir. Tulis juga sumber data yang dipakai dan kapan data diambil." },
    { id: "e-dca", text: "Hitung DCA 100 USD per minggu selama 3 tahun terakhir. Catat total investasi, jumlah BTC, nilai portofolio, dan persentase perubahan." },
    { id: "e-geser", text: "Geser tanggal mulai DCA maju dan mundur 6 bulan. Catat bagaimana persentase perubahan berubah, lalu jelaskan mengapa hasil simulasi sangat bergantung pada rentang tanggal." },
    { id: "e-tangan", text: "Hitung dengan tangan: 100 USD pada harga 25.000, 100 USD pada 50.000, dan 100 USD pada 20.000. Berapa BTC terkumpul, rata-rata biaya per BTC, dan nilainya bila harga akhir 40.000?" },
  ],
  checklist: [
    { id: "c-sumber", text: "Saya bisa menjelaskan bahwa harga tidak ada di blockchain, melainkan dari bursa yang dirangkum agregator." },
    { id: "c-pipeline", text: "Saya bisa menjelaskan alur data: browser → backend → cache → API publik → cadangan, serta arti rate limit." },
    { id: "c-persen", text: "Saya bisa menjelaskan mengapa turun 50% butuh naik 100% untuk kembali, dan kapan skala logaritmik lebih tepat." },
    { id: "c-dca", text: "Saya bisa menghitung DCA sederhana dan menjelaskan keempat keluarannya." },
    { id: "c-batas", text: "Saya bisa menjelaskan mengapa simulasi atas data masa lalu bukan prediksi dan bukan saran investasi." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Di mana harga Bitcoin dalam USD tercatat?",
      options: ["Di setiap blok Bitcoin", "Di bursa-bursa, lalu dirangkum oleh agregator seperti CoinGecko", "Di dompet pengguna", "Di node regtest"],
      answer: 1,
      why: "Blockchain hanya mencatat transaksi BTC. Harga terbentuk dari perdagangan di bursa dan bisa berbeda antar sumber.",
    },
    {
      id: "q2",
      q: "Harga turun 50%. Berapa persen kenaikan yang dibutuhkan untuk kembali ke harga semula?",
      options: ["50%", "75%", "100%", "200%"],
      answer: 2,
      why: "Dari 100 turun ke 50; untuk kembali ke 100 harus naik 50 dari basis 50, yaitu 100%.",
    },
    {
      id: "q3",
      q: "Apa arti DCA?",
      options: ["Membeli hanya saat harga turun", "Membeli dengan nominal uang yang sama pada interval tetap, tanpa melihat harga", "Membeli seluruh dana sekaligus", "Menjual saat harga naik"],
      answer: 1,
      why: "DCA hanya soal nominal tetap dan jadwal tetap. Ia tidak menebak harga dan tidak menjamin hasil.",
    },
    {
      id: "q4",
      q: "Anda membeli 100 USD pada harga 50 dan 100 USD pada harga 200. Berapa rata-rata biaya per BTC?",
      options: ["125 USD", "100 USD", "80 USD", "250 USD"],
      answer: 2,
      why: "BTC = 2 + 0,5 = 2,5. Total 200 USD / 2,5 BTC = 80 USD per BTC (rata-rata harmonik), lebih rendah dari rata-rata biasa 125.",
    },
    {
      id: "q5",
      q: "Mengapa aplikasi mengambil data harga lewat backend dengan cache, bukan langsung dari browser ke API?",
      options: ["Agar data bisa diubah", "Untuk menyembunyikan harga", "Supaya lebih banyak permintaan ke API", "Untuk cache, penanganan rate limit dan sumber cadangan di satu tempat, dan CSP browser yang hanya mengizinkan server sendiri"],
      answer: 3,
      why: "Cache mengurangi permintaan ke API publik, backend menangani 429/galat dan beralih ke cadangan, dan browser tetap dibatasi CSP.",
    },
    {
      id: "q6",
      q: "API mengembalikan HTTP 429. Apa artinya dan apa yang dilakukan backend?",
      options: ["Data tidak ada; backend berhenti", "Terlalu banyak permintaan (rate limit); backend menunggu, mencoba sekali lagi, lalu memakai sumber cadangan", "Server mati selamanya", "Harga sedang nol"],
      answer: 1,
      why: "429 berarti permintaan dibatasi. Backend menghormati jeda, mencoba ulang, lalu beralih ke sumber lain atau data terakhir yang berhasil.",
    },
    {
      id: "q7",
      q: "Simulasi DCA 3 tahun menunjukkan +40%. Kesimpulan yang paling jujur adalah…",
      options: ["DCA pasti untung 40% dalam 3 tahun ke depan", "Ini sinyal untuk membeli sekarang", "Pada rentang tanggal itu, dengan data itu dan tanpa biaya, hasilnya +40%; rentang lain bisa sangat berbeda", "Bitcoin selalu naik"],
      answer: 2,
      why: "Hasil simulasi hanya berlaku untuk data dan rentang yang dipakai. Itu bukan prediksi dan bukan saran.",
    },
    {
      id: "q8",
      q: "Untuk grafik sejak 2010, mengapa skala logaritmik sering lebih informatif?",
      options: ["Karena menunjukkan perubahan persentase dengan tinggi yang sama, jadi fluktuasi di masa harga rendah tetap terlihat", "Karena membuat harga tampak lebih tinggi", "Karena menghapus data lama", "Karena wajib untuk semua grafik"],
      answer: 0,
      why: "Pada skala log, kenaikan 10× selalu setinggi yang sama, berapa pun harga awalnya.",
    },
  ],
  sources: [
    { label: "CoinGecko API: Coin Historical Chart Data (market_chart)", url: "https://docs.coingecko.com/reference/coins-id-market-chart" },
    { label: "CoinGecko: panduan atribusi data", url: "https://brand.coingecko.com/resources/attribution-guide" },
    { label: "mempool.space REST API (General: historical price)", url: "https://mempool.space/docs/api/rest" },
    { label: "Investor.gov (SEC): Dollar Cost Averaging", url: "https://www.investor.gov/introduction-investing/investing-basics/glossary/dollar-cost-averaging" },
    { label: "MDN: HTTP 429 Too Many Requests", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429" },
  ],
};
