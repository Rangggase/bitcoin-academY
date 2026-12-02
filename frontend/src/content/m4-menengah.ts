import type { LevelContent } from "./types";

export const m4Menengah: LevelContent = {
  module: "m4",
  level: "menengah",
  title: "Modul 4 · Menengah: pipeline data, Rupiah, dan DCA vs lump sum",
  intro:
    "Level ini membahas cara membuat pipeline data pasar yang tahan gangguan (cache, rate limit, galat, histori SQLite, penyegaran otomatis), lalu memakai datanya untuk konversi ke Rupiah dan membandingkan DCA dengan beli sekaligus (lump sum). Semua hasil adalah simulasi edukatif atas data masa lalu: bukan saran investasi, bukan sinyal beli atau jual.",
  sections: [
    {
      id: "pipeline-data",
      title: "1. Pipeline data yang baik",
      html: `
        <p><b>Analogi:</b> dapur restoran. Pesanan tidak langsung dikirim ke petani; dapur punya stok (cache), mencatat bahan yang masuk (histori), punya pemasok cadangan, dan memberi tahu tamu bila menu hari ini memakai stok kemarin.</p>
        <p><b>Istilah teknis:</b> pipeline adalah urutan langkah dari sumber data sampai ke layar. Di aplikasi ini setiap permintaan harga melewati:</p>
        <ol>
          <li><b>Browser → backend lokal.</b> Browser tidak pernah memanggil API pihak ketiga (CSP <code>connect-src 'self'</code>).</li>
          <li><b>Cache</b> dalam memori dengan TTL (umur maksimum) per jenis data.</li>
          <li><b>Single-flight:</b> bila beberapa permintaan untuk data yang sama datang bersamaan, hanya satu yang benar-benar pergi ke sumber; yang lain menunggu hasilnya.</li>
          <li><b>Sumber utama, lalu cadangan.</b> HTTP 429 dan 5xx dicoba ulang sekali dengan jeda, lalu beralih ke sumber lain.</li>
          <li><b>Normalisasi dan simpan</b> ke SQLite (satu nilai per hari UTC).</li>
          <li><b>Bila semua sumber gagal:</b> sajikan data tersimpan, diberi label <b>BASI</b> beserta alasannya. Data tidak pernah diam-diam dianggap baru.</li>
        </ol>
        <p><b>Coba:</b> buka panel di bawah, lalu muat ulang halaman ini. Jejak pengambilan akan berubah dari “sumber utama” menjadi “cache (tidak ke sumber)”.</p>`,
      widget: "pipeline",
      behindTheScenes: `<p>Setiap langkah ditulis ke tabel <code>fetch_log</code>: waktu, endpoint, hasil (cache, sumber utama, cadangan, data tersimpan, galat), sumber, dan durasi dalam milidetik. Tabel ini tidak memuat data pengguna (endpoint harga tidak menerima masukan selain pilihan rentang) dan dipangkas ke 500 baris terakhir.</p>`,
    },
    {
      id: "cache-ratelimit",
      title: "2. Cache, rate limit, dan galat",
      html: `
        <p><b>Cache dengan TTL:</b> jawaban disimpan selama waktu tertentu. Harga terkini 60 detik (CoinGecko sendiri menyegarkan data API publiknya kira-kira tiap 60 detik), kurs 6 jam (ECB menerbitkan kurs sekali per hari kerja), histori harga 10–60 menit. Lebih sering dari itu tidak menghasilkan data baru, hanya beban.</p>
        <p><b>Rate limit (HTTP 429):</b> penyedia API membatasi jumlah permintaan. Respons 429 bisa membawa header <code>Retry-After</code> yang menyebut berapa detik harus menunggu. Backend menghormatinya (paling lama 10 detik per percobaan), mencoba sekali lagi, lalu beralih ke sumber cadangan.</p>
        <p><b>Backoff eksponensial:</b> setelah gagal, jeda sebelum mencoba lagi digandakan (1 → 2 detik di backend; 60 → 120 → 240 → 480 → 600 detik untuk penyegaran otomatis di browser). Tujuannya tidak memperparah sumber yang sedang kewalahan.</p>
        <p><b>Galat yang jujur:</b> timeout, respons bukan JSON, respons terlalu besar, dan format yang tidak dikenal diperlakukan sebagai kegagalan sumber itu, bukan sebagai data kosong. Pesan galat menyebut sumber dan sebabnya.</p>`,
      behindTheScenes: `<p>Hitungan beban: misalkan 50 tab membuka halaman ini dan masing-masing menyegarkan tiap 60 detik. Tanpa cache: 50 permintaan per menit ke CoinGecko. Dengan cache 60 detik dan single-flight: paling banyak 1 permintaan per menit, berapa pun jumlah tabnya.</p>
      <p>Urutan sumber: harga 1 tahun CoinGecko → mempool.space; harga jangka panjang mempool.space → CoinGecko (dipotong 365 hari, ditandai); kurs ECB lewat Frankfurter → kurs tersirat CoinGecko (BTC/IDR ÷ BTC/USD, 365 hari); harga terkini CoinGecko → mempool.space (USD saja, Rupiah dihitung dari kurs tersimpan dan ditandai).</p>`,
    },
    {
      id: "sqlite",
      title: "3. Menyimpan histori ke SQLite",
      html: `
        <p><b>Analogi:</b> buku catatan harian toko. Walau pemasok sedang libur, toko masih tahu harga kemarin dan bisa menunjukkannya, dengan catatan bahwa itu harga kemarin.</p>
        <p><b>Istilah teknis:</b> SQLite adalah basis data dalam satu berkas, tanpa server terpisah (pustaka standar Python: <code>sqlite3</code>). Backend menyimpan:</p>
        <ul>
          <li><code>series</code>: satu nilai per hari per sumber untuk harga BTC/USD dan kurs USD/IDR. Kunci utama <code>(kind, source, day)</code>.</li>
          <li><code>ticks</code>: harga terkini dari tiap pengambilan ke sumber (bukan dari cache), untuk grafik riwayat penyegaran.</li>
          <li><code>fetch_log</code>: jejak pipeline.</li>
        </ul>
        <p>Data ditulis dengan <b>UPSERT</b>: bila baris untuk hari itu sudah ada, nilainya diperbarui, bukan digandakan. Jadi mengambil ulang data yang sama berkali-kali tetap menghasilkan satu baris per hari. Data tersimpan bertahan saat backend dimatikan dan dinyalakan lagi, sehingga bisa disajikan (berlabel BASI) bila semua sumber sedang gagal.</p>`,
      behindTheScenes: `<pre><code>INSERT INTO series(kind, source, day, value, updated_at) VALUES (?,?,?,?,?)
ON CONFLICT(kind, source, day) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;</code></pre>
      <p>Nilai dikirim sebagai parameter (<code>?</code>), bukan disambung ke teks SQL, sehingga aman dari SQL injection. Berkas ada di <code>backend/data/prices.sqlite</code> (diabaikan git; lokasinya bisa diganti dengan <code>ACADEMY_PRICE_DB</code>) dan memakai mode WAL agar pembacaan tidak menunggu penulisan. Isinya hanya data pasar publik.</p>`,
    },
    {
      id: "auto-refresh",
      title: "4. Penyegaran data otomatis",
      html: `
        <p><b>Istilah teknis:</b> widget di bawah memakai <b>polling</b>: bertanya ke backend tiap 60 detik. Aturannya:</p>
        <ul>
          <li>Interval sama dengan TTL cache. Menyegarkan lebih cepat hanya mengembalikan jawaban cache yang sama.</li>
          <li>Saat tab tidak terlihat, penyegaran <b>dijeda</b> (Page Visibility API). Saat tab dibuka lagi, data diambil bila jadwalnya sudah lewat.</li>
          <li>Saat gagal, jeda digandakan (backoff) sampai maksimum 10 menit, dan pesannya ditampilkan.</li>
          <li>Selalu tampilkan <b>dua waktu</b>: kapan harga itu tercatat menurut sumber, dan kapan backend mengambilnya. Harga tanpa waktu menyesatkan.</li>
        </ul>
        <p><b>Coba:</b> tekan “Segarkan sekarang” dua kali dalam satu menit. Jawaban kedua datang dari cache, dan umurnya terlihat.</p>`,
      widget: "liveprice",
      behindTheScenes: `<p>Alternatif polling adalah <i>push</i> (WebSocket atau Server-Sent Events): server mengirim saat ada data baru. Untuk data yang sumbernya sendiri hanya berubah tiap ±60 detik, polling dengan cache lebih sederhana dan cukup. Harga di sini bukan harga untuk bertransaksi; selisih antar sumber dan keterlambatan beberapa puluh detik adalah hal normal.</p>`,
    },
    {
      id: "rupiah",
      title: "5. Konversi ke Rupiah",
      html: `
        <p><b>Rumus:</b> harga BTC dalam Rupiah = harga BTC dalam USD × kurs USD/IDR <b>pada hari yang sama</b>. Memakai kurs hari ini untuk harga tahun lalu adalah kesalahan umum: dua data yang tidak sejajar waktunya dicampur.</p>
        <p><b>Sumber kurs:</b> kurs referensi Bank Sentral Eropa (ECB) lewat Frankfurter, tersedia sejak 1999. ECB menerbitkan kurs terhadap euro sekitar pukul 16.00 CET setiap hari kerja; kurs USD/IDR dihitung silang lewat euro. Hari libur dan akhir pekan memakai kurs hari kerja terakhir. ECB menyatakan kurs ini hanya untuk informasi, jadi bisa berbeda dengan kurs jual/beli bank atau harga di bursa kripto lokal.</p>
        <p><b>Arah kurs:</b> angka Rupiah per USD yang naik berarti Rupiah <b>melemah</b>. Bagi penyetor Rupiah, pelemahan Rupiah ikut menaikkan nilai aset berdenominasi dolar, terlepas dari harga BTC itu sendiri.</p>`,
      widget: "fxchart",
      behindTheScenes: `<p>Bila Frankfurter gagal, backend memakai kurs <b>tersirat</b> dari CoinGecko: harga BTC dalam Rupiah dibagi harga BTC dalam USD pada hari yang sama. Ini bukan kurs resmi (tercampur selisih harga bursa lokal) dan hanya mencakup 365 hari, sehingga ditandai jelas sebagai cadangan.</p>`,
    },
    {
      id: "dca-lumpsum",
      title: "6. DCA vs beli sekaligus (lump sum)",
      html: `
        <p><b>Perbandingan yang adil:</b> jumlah uang yang sama. DCA menyetor sedikit demi sedikit sesuai jadwal; lump sum menyetor seluruh jumlah itu sekaligus pada tanggal pembelian DCA pertama.</p>
        <ul>
          <li>Bila harga cenderung naik sepanjang rentang, lump sum biasanya berakhir lebih tinggi karena seluruh uang “ikut” lebih lama.</li>
          <li>Bila harga turun setelah tanggal mulai, DCA biasanya berakhir lebih tinggi karena membeli lebih banyak koin di harga rendah.</li>
          <li>Lump sum juga menanggung penurunan lebih dalam: seluruh uang sudah masuk saat harga jatuh.</li>
        </ul>
        <p><b>Dari data masa lalu</b> (mempool.space, dihitung 3 Des 2026, setoran mingguan 100 USD, tanpa biaya): dari 623 jendela 1 tahun yang dimulai tiap minggu sejak Januari 2014, lump sum berakhir lebih tinggi pada sekitar 64% jendela. Tetapi rentang hasilnya juga lebih lebar: jendela terburuk lump sum −79%, DCA −62%. Ini deskripsi masa lalu, bukan aturan, dan bukan petunjuk mana yang harus dipilih.</p>
        <p>Perbandingan dalam Rupiah memakai deret harga BTC dalam Rupiah (USD × kurs harian). Setoran Rupiah yang tetap berarti jumlah dolar yang dibelikan berubah mengikuti kurs.</p>
        <p><b>Coba:</b> geser tanggal mulai ke puncak harga, lalu ke dasar harga. Perhatikan bagaimana “pemenang” berganti.</p>`,
      widget: "compare",
      behindTheScenes: `<p>Hal yang sengaja diabaikan simulasi ini: biaya dan spread bursa, pajak, bunga atas uang DCA yang belum dibelikan, dan fakta bahwa lump sum mengandaikan seluruh uang sudah tersedia di awal (banyak orang menabung dari gaji bulanan, sehingga pilihannya memang DCA). Data harga sebelum sekitar 2022 hanya mingguan, sehingga pembelian harian di masa itu memakai harga terakhir yang tercatat.</p>`,
    },
    {
      id: "batasan",
      title: "7. Batasan dan kejujuran data",
      html: `
        <ul>
          <li><b>Simulasi atas masa lalu:</b> hasilnya hanya berlaku untuk data, rentang, dan asumsi yang dipakai. Hasil masa lalu tidak menjamin apa pun tentang masa depan.</li>
          <li><b>Sumber bisa berbeda:</b> CoinGecko, mempool.space, dan bursa lokal punya metode berbeda. Aplikasi menampilkan sumber mana yang dipakai, kapan diambil, dan apakah itu cadangan atau data basi.</li>
          <li><b>Data basi tetap berlabel:</b> saat semua sumber gagal, data tersimpan ditampilkan dengan label BASI dan waktu penyimpanannya. Bila belum pernah ada data, aplikasi menampilkan galat, bukan angka buatan.</li>
          <li><b>Bukan alat trading:</b> tidak ada sinyal beli atau jual, tidak ada rekomendasi. Metrik risiko yang lebih lengkap (volatilitas, drawdown, rasio Sharpe) dibahas di level Mahir.</li>
        </ul>`,
      behindTheScenes: `<p>Bila backend tidak berjalan, kalkulator perbandingan tetap bisa dicoba dengan data ILUSTRASI (deret acak buatan, berlabel jelas) dalam USD saja. Grafik kurs, harga terkini, dan panel pipeline membutuhkan backend lokal.</p>`,
    },
  ],
  exercises: [
    { id: "e-jejak", text: "Buka panel pipeline, muat ulang halaman, lalu muat ulang panel. Catat dua baris jejak untuk endpoint yang sama: satu “sumber utama” dan satu “cache”. Bandingkan durasinya dan jelaskan perbedaannya." },
    { id: "e-ttl", text: "Di widget harga terkini, tekan “Segarkan sekarang” dua kali dalam satu menit. Catat umur cache pada jawaban kedua, lalu jelaskan mengapa jumlah baris “harga tersimpan” tidak bertambah." },
    { id: "e-sqlite", text: "Kerjakan sendiri (baca-saja): buka berkas backend/data/prices.sqlite dengan Python (modul sqlite3) dan jalankan SELECT kind, source, COUNT(*) FROM series GROUP BY kind, source. Cocokkan hasilnya dengan tabel di panel pipeline." },
    { id: "e-kurs", text: "Hitung dengan tangan: harga BTC 60.000 USD dan kurs Rp16.000 per USD. Berapa harga dalam Rupiah? Bila setahun kemudian harga BTC tetap 60.000 USD tetapi kurs Rp17.000, berapa persen perubahan nilai dalam Rupiah, dan dari mana asalnya?" },
    { id: "e-banding", text: "Di perbandingan DCA vs lump sum, pilih dua rentang 1 tahun: satu yang dimulai dekat puncak harga dan satu dekat dasar harga. Catat nilai akhir dan rugi di atas kertas terdalam keduanya, lalu jelaskan mengapa hasilnya berbalik." },
    { id: "e-rupiah", text: "Jalankan perbandingan yang sama dalam USD dan dalam Rupiah. Jelaskan mengapa persentase perubahannya berbeda, dengan merujuk catatan kurs di bawah hasil." },
  ],
  checklist: [
    { id: "c-pipeline", text: "Saya bisa menjelaskan urutan pipeline: browser → backend → cache → single-flight → sumber utama → cadangan → SQLite → data basi berlabel." },
    { id: "c-ratelimit", text: "Saya bisa menjelaskan arti HTTP 429, header Retry-After, dan backoff eksponensial." },
    { id: "c-sqlite", text: "Saya bisa menjelaskan mengapa histori disimpan ke SQLite dan apa gunanya UPSERT." },
    { id: "c-refresh", text: "Saya bisa menjelaskan aturan penyegaran otomatis yang sopan: interval sesuai TTL, jeda saat tab tersembunyi, backoff saat gagal." },
    { id: "c-rupiah", text: "Saya bisa mengonversi harga ke Rupiah dengan kurs pada hari yang sama dan menjelaskan pengaruh kurs." },
    { id: "c-lumpsum", text: "Saya bisa membandingkan DCA dan lump sum dengan uang yang sama, dan menjelaskan mengapa hasilnya bergantung pada rentang tanggal." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Lima puluh tab menyegarkan harga tiap 60 detik. Backend memakai cache 60 detik dan single-flight. Berapa permintaan per menit yang sampai ke CoinGecko, paling banyak?",
      options: ["50", "1", "60", "0"],
      answer: 1,
      why: "Semua tab berbagi satu jawaban cache; saat cache kosong, hanya satu permintaan yang pergi ke sumber dan yang lain menunggu hasilnya.",
    },
    {
      id: "q2",
      q: "Sumber menjawab HTTP 429 dengan header Retry-After: 5. Apa yang sebaiknya dilakukan klien?",
      options: ["Langsung mencoba lagi berulang-ulang sampai berhasil", "Menganggap harganya nol", "Menunggu sekitar 5 detik sebelum mencoba lagi, atau beralih ke sumber lain", "Menghapus cache"],
      answer: 2,
      why: "429 berarti dibatasi; Retry-After memberi tahu berapa lama menunggu. Mencoba terus-menerus memperparah pembatasan.",
    },
    {
      id: "q3",
      q: "Apa gunanya UPSERT (INSERT … ON CONFLICT DO UPDATE) saat menyimpan harga harian?",
      options: ["Mempercepat internet", "Mengambil data yang sama berkali-kali tetap menghasilkan satu baris per hari, dan nilai yang dikoreksi ikut diperbarui", "Menghapus data lama secara otomatis", "Mengenkripsi berkas basis data"],
      answer: 1,
      why: "Kunci utama (jenis, sumber, hari) mencegah duplikat; bagian DO UPDATE memperbarui nilai bila sumber mengoreksinya.",
    },
    {
      id: "q4",
      q: "Semua sumber harga sedang gagal, tetapi SQLite punya data kemarin. Apa yang paling jujur?",
      options: ["Menampilkan data kemarin tanpa keterangan", "Membuat angka perkiraan", "Menampilkan halaman kosong tanpa penjelasan", "Menampilkan data kemarin dengan label BASI, waktu penyimpanan, dan alasan kegagalan"],
      answer: 3,
      why: "Data lama tetap berguna asalkan jelas bahwa itu lama; pengguna berhak tahu umur data yang dilihatnya.",
    },
    {
      id: "q5",
      q: "Mengapa penyegaran otomatis dijeda saat tab tidak terlihat?",
      options: ["Agar tidak membebani sumber dan perangkat untuk data yang tidak dilihat siapa pun", "Karena browser melarang semua permintaan di tab latar", "Agar harga tidak berubah", "Karena cache hilang"],
      answer: 0,
      why: "Page Visibility API memberi tahu kapan tab tersembunyi. Data diambil lagi saat tab dibuka bila jadwalnya sudah lewat.",
    },
    {
      id: "q6",
      q: "Harga BTC 1 tahun lalu 40.000 USD. Cara benar menghitung harganya dalam Rupiah saat itu adalah…",
      options: ["40.000 × kurs hari ini", "40.000 × kurs USD/IDR pada tanggal itu", "40.000 × 15.000 untuk semua tanggal", "Tidak bisa dihitung"],
      answer: 1,
      why: "Harga dan kurs harus sejajar waktunya. Kurs hari ini untuk harga lampau mencampur dua waktu berbeda.",
    },
    {
      id: "q7",
      q: "Harga BTC dalam USD tidak berubah setahun, tetapi kurs naik dari Rp16.000 ke Rp17.000 per USD. Bagi penyetor Rupiah, nilai BTC-nya…",
      options: ["Turun 6,25%", "Tetap", "Naik 6,25% karena Rupiah melemah", "Naik 100%"],
      answer: 2,
      why: "17.000 / 16.000 − 1 = 6,25%. Kenaikan ini datang dari kurs, bukan dari harga BTC.",
    },
    {
      id: "q8",
      q: "Dalam perbandingan yang adil antara DCA dan lump sum, apa yang harus sama?",
      options: ["Jumlah uang yang disetor", "Jumlah BTC yang dibeli", "Harga rata-rata", "Jumlah pembelian"],
      answer: 0,
      why: "Yang dibandingkan adalah dua cara menempatkan uang yang sama; jumlah BTC dan harga rata-rata adalah hasilnya.",
    },
    {
      id: "q9",
      q: "Harga terus turun setelah tanggal mulai, lalu sedikit pulih. Mana yang biasanya terjadi pada akhir rentang?",
      options: ["Lump sum lebih tinggi karena membeli lebih awal", "Keduanya selalu sama", "DCA lebih tinggi karena membeli lebih banyak koin di harga rendah", "Keduanya pasti rugi"],
      answer: 2,
      why: "DCA menyebar pembelian, jadi sebagian besar uangnya membeli di harga yang lebih rendah. Pada rentang lain hasilnya bisa berbalik.",
    },
    {
      id: "q10",
      q: "Data masa lalu menunjukkan lump sum lebih tinggi pada sekitar 64% jendela 1 tahun. Kesimpulan yang paling jujur?",
      options: ["Lump sum pasti lebih baik tahun depan", "Itu deskripsi data masa lalu dengan asumsi tertentu; rentang hasil lump sum juga lebih lebar, dan masa depan bisa berbeda", "Itu sinyal untuk membeli sekaligus sekarang", "DCA tidak ada gunanya"],
      answer: 1,
      why: "Statistik historis bukan prediksi atau rekomendasi. Jendela terburuk lump sum juga lebih dalam (−79% vs −62%).",
    },
  ],
  sources: [
    { label: "Frankfurter: API kurs terbuka (dokumentasi v2, penyedia ECB)", url: "https://frankfurter.dev/" },
    { label: "ECB: Euro foreign exchange reference rates", url: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html" },
    { label: "CoinGecko API: Coin Price by IDs (simple/price)", url: "https://docs.coingecko.com/reference/simple-price" },
    { label: "SQLite: UPSERT", url: "https://www.sqlite.org/lang_upsert.html" },
    { label: "SQLite: Write-Ahead Logging", url: "https://www.sqlite.org/wal.html" },
    { label: "Python: modul sqlite3", url: "https://docs.python.org/3/library/sqlite3.html" },
    { label: "MDN: Page Visibility API", url: "https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API" },
    { label: "MDN: Retry-After", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After" },
  ],
};
