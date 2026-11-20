import type { LevelContent } from "./types";

export const m3Pemula: LevelContent = {
  module: "m3",
  level: "pemula",
  title: "Modul 3 · Pemula: UTXO, saldo, dan memeriksa alamat di jaringan uji",
  intro:
    "Bitcoin tidak menyimpan “saldo” seperti rekening bank. Yang ada adalah kumpulan koin terpisah bernama UTXO. Di level ini Anda memahami model itu, memilih jaringan uji yang benar-benar aktif, lalu membaca saldo, koin, riwayat, dan konfirmasi sebuah alamat dari explorer publik. Belum ada transaksi yang dibuat atau disiarkan di level ini.",
  sections: [
    {
      id: "utxo",
      title: "1. Saldo akun vs UTXO: koin yang terpisah",
      html: `
        <p><b>Analogi:</b> dompet berisi uang kertas dan koin, bukan satu angka. Bayar kopi Rp 30.000 dengan lembaran Rp 50.000: lembaran itu diserahkan <i>utuh</i>, dan Anda menerima kembalian Rp 20.000 sebagai uang baru.
        Saldo Anda adalah jumlah semua lembaran yang masih Anda pegang.</p>
        <p><b>Istilah teknis:</b> <i>UTXO</i> (unspent transaction output) adalah output transaksi yang belum dibelanjakan. Sebuah transaksi <b>menghabiskan</b> beberapa UTXO sebagai <i>input</i> dan <b>membuat</b> UTXO baru sebagai <i>output</i>:
        satu untuk penerima, satu <i>kembalian</i> untuk Anda. Selisih total input dan total output adalah <i>fee</i> bagi penambang. <b>Saldo = jumlah nilai semua UTXO milik Anda.</b></p>
        <p><b>Mengapa Bitcoin memakai UTXO, bukan saldo akun?</b> Tiap koin bisa divalidasi sendiri-sendiri (paralel), tidak ada satu “angka akun” global yang harus dikunci dan diperbarui, setiap koin hanya bisa dibelanjakan sekali (mudah dideteksi bila dobel), dan kembalian ke alamat baru membantu privasi.</p>
        <p><b>Coba:</b> di bawah ada tiga koin. Bayar 30.000 sat dengan koin yang berbeda, coba dana yang tidak cukup, dan lihat kembalian serta fee.</p>`,
      widget: "utxoplay",
      behindTheScenes: `<p>Satuan terkecil Bitcoin adalah <i>satoshi</i> (sat): 1 BTC = 100.000.000 sat. Hitungan memakai bilangan bulat untuk menghindari kesalahan pembulatan desimal. Fee tidak ditulis sebagai angka di transaksi; ia hanya selisih input − output. Output yang terlalu kecil (di bawah batas “debu”, ±294 sat untuk P2WPKH) tidak ekonomis, sehingga kembalian sekecil itu biasanya dijadikan fee. Pembuatan transaksi sungguhan dibahas di level Menengah.</p>`,
    },
    {
      id: "jaringan",
      title: "2. Jaringan uji yang kita pakai: signet (default), testnet4 (alternatif)",
      html: `
        <p><b>Mengapa bukan testnet3?</b> Testnet3 sudah dipakai sekitar 13 tahun, tingginya jutaan blok, insentif penambangannya rusak (blok badai akibat reset kesulitan), dan koinnya sempat diperjualbelikan. BIP94 membuat <b>testnet4</b> sebagai penggantinya, dan Bitcoin Core 28 mendukungnya. Aplikasi ini tidak mengandalkan testnet3.</p>
        <p><b>Hasil pemeriksaan pada 19 November 2026:</b></p>
        <div class="table-scroll"><table class="grid">
          <thead><tr><th>Aspek</th><th>Signet (BIP325)</th><th>Testnet4 (BIP94)</th></tr></thead>
          <tbody>
            <tr><td>Cara blok dibuat</td><td>Ditandatangani penanda tangan tepercaya; jarak blok teratur (~10 menit)</td><td>Proof of work; bisa tidak teratur karena aturan 20 menit (blok kesulitan minimum)</td></tr>
            <tr><td>Explorer</td><td>mempool.space/signet (aktif; tinggi blok ±331 ribu)</td><td>mempool.space/testnet4 (aktif; tinggi blok ±162 ribu)</td></tr>
            <tr><td>Faucet</td><td>bitcoinsignetfaucet.com: aktif, 1.000–10.000 sat, 5 permintaan per IP dan alamat per 24 jam; tanpa login/captcha saat diperiksa</td><td>coinfaucet.eu (hCaptcha) dan testnet.help (reCAPTCHA, sampai 0,0001 BTC/24 jam): aktif, tetapi memakai captcha</td></tr>
            <tr><td>Awalan alamat</td><td>tb1… / m, n / 2…</td><td>tb1… / m, n / 2… (<b>sama persis</b>)</td></tr>
          </tbody>
        </table></div>
        <p><b>Rekomendasi: signet</b> sebagai jaringan utama belajar karena blok teratur (konfirmasi mudah diamati), explorer dan faucet berfungsi tanpa captcha, dan tidak terkena kekacauan penambangan. Testnet4 tetap tersedia sebagai pilihan lewat konfigurasi.
        <b>Regtest</b> (jaringan lokal pribadi) dipakai di level Expert.</p>
        <p><b>Penting:</b> alamat signet dan testnet4 <i>tampak sama</i> (tb1…), padahal dua jaringan terpisah. Alamat yang sama bisa berisi hal berbeda di keduanya. Karena itu aplikasi selalu menampilkan jaringan yang terpilih, dan Anda harus memastikan dompet, faucet, dan explorer memakai jaringan yang sama.</p>`,
      behindTheScenes: `<p>Jaringan tidak ditetapkan di kode: daftar jaringan, URL explorer, dan faucet ada di berkas konfigurasi <code>backend/config/networks.json</code>, dengan jaringan bawaan yang bisa diganti lewat variabel <code>ACADEMY_NETWORK</code>. Mainnet dan testnet3 ditolak oleh konfigurasi dan oleh tes.
      Pemeriksaan ini bersifat sesaat (halaman explorer, faucet, dan dokumentasi bisa berubah); verifikasi ulang sebelum mengandalkannya. Status faucet dibaca dari halaman publik mereka; aplikasi ini tidak pernah meminta koin atas nama Anda.</p>`,
    },
    {
      id: "periksa",
      title: "3. Memeriksa alamat: saldo, koin, dan riwayat",
      html: `
        <p><b>Analogi:</b> melihat catatan publik sebuah rekening tanpa perlu kunci. Siapa pun dapat membaca isi alamat Bitcoin, tetapi hanya pemegang kunci yang dapat membelanjakannya.</p>
        <p><b>Istilah teknis:</b> aplikasi ini bertanya ke API <i>Esplora</i> milik explorer (hanya baca): tinggi blok terbaru, ringkasan alamat, daftar UTXO, dan riwayat transaksi. Alamat diperiksa dulu (checksum dan jaringan) sebelum dikirim, dan mainnet ditolak.
        Hasilnya ditampilkan sebagai <b>daftar koin terpisah</b>, bukan hanya satu angka.</p>
        <p><b>Privasi:</b> explorer pihak ketiga dapat melihat alamat yang Anda periksa dan alamat IP backend Anda. Untuk belajar dengan koin uji ini tidak masalah; untuk dana sungguhan, ini alasan orang menjalankan node dan explorer sendiri (dibahas di Expert).</p>
        <p><b>Coba:</b> periksa alamat contoh di signet lalu di testnet4 dan bandingkan, coba contoh yang salah, atau pakai data simulasi bila tidak ada internet.</p>`,
      widget: "addresswatch",
      behindTheScenes: `<p>Alur: browser → backend FastAPI lokal (<code>/api/address/…</code>) → explorer. Backend menyimpan cache 30 detik, mencoba ulang dengan jeda bila kena rate limit (HTTP 429, menghormati <code>Retry-After</code>) atau galat server, memberi batas waktu 10 detik, dan menolak respons yang terlalu besar atau bukan JSON. Backend dimatikan log URL-nya agar alamat tidak tercatat.
      Hanya data publik (alamat) yang lewat jalur ini: modul jaringan sengaja tidak boleh mengimpor kode kunci, dan tes menjaga hal itu.</p>`,
    },
    {
      id: "konfirmasi",
      title: "4. Konfirmasi dan mempool",
      html: `
        <p><b>Analogi:</b> transaksi yang baru disiarkan seperti surat di kotak pos (belum dikirim); begitu masuk blok seperti surat di kantor pos (terkirim); makin banyak blok di atasnya, makin dalam “terkubur”.</p>
        <p><b>Istilah teknis:</b> transaksi yang valid disebar antar-node dan menunggu di <i>mempool</i> (0 konfirmasi). Penambang memilih transaksi (umumnya yang fee per vbyte-nya tinggi) dan memasukkannya ke blok (1 konfirmasi). Tiap blok baru menambah 1:
        <code>konfirmasi = tinggi blok saat ini − tinggi blok transaksi + 1</code>. Makin banyak konfirmasi, makin sulit dibalikkan oleh <i>reorganisasi</i> rantai (dibahas di Modul 1 Mahir).
        Transaksi di mempool bisa hilang atau diganti (lihat RBF di Modul 3 Mahir), sehingga koin dengan 0 konfirmasi sebaiknya belum dianggap pasti.</p>`,
      behindTheScenes: `<p>Di tampilan koin, kotak putus-putus adalah UTXO di mempool (0 konfirmasi). Di signet jarak blok teratur (~10 menit), jadi “6 konfirmasi” kira-kira satu jam. Kebiasaan menunggu sekitar 6 konfirmasi berasal dari mainnet untuk nilai besar; untuk koin uji tidak perlu, tetapi bagus sebagai latihan.</p>`,
    },
    {
      id: "faucet",
      title: "5. Faucet: koin uji gratis",
      html: `
        <p><b>Analogi:</b> mesin yang membagikan koin permainan. Koin uji tidak bernilai uang, jadi gratis, tetapi persediaannya terbatas dan dibagi adil.</p>
        <p><b>Istilah teknis:</b> faucet adalah layanan yang mengirim sedikit koin uji ke alamat yang Anda berikan, dari dompetnya sendiri, dengan batas per alamat atau IP agar tidak habis. Transaksinya muncul sebagai UTXO baru di alamat Anda (0 konfirmasi dahulu).</p>
        <ul>
          <li><b>Isi hanya ALAMAT.</b> Faucet tidak pernah membutuhkan kunci privat atau seed. Jika diminta, itu penipuan.</li>
          <li>Pastikan faucet memakai <b>jaringan yang sama</b> dengan yang Anda pilih (signet atau testnet4). Alamat saja tidak membedakan keduanya.</li>
          <li>Patuhi batas permintaan dan jangan menimbun koin uji; itu merugikan pelajar lain.</li>
          <li>Aplikasi ini <b>tidak</b> mengirim permintaan ke faucet. Anda yang membukanya sendiri (tautan ada di panel “mendapatkan koin uji” pada pemeriksa alamat).</li>
        </ul>
        <p>Latihan di bawah meminta Anda membuat alamat di Modul 2, meminta koin sendiri, lalu memeriksanya di sini.</p>`,
      behindTheScenes: `<p>Ketersediaan faucet bisa berubah kapan saja, kehabisan dana, atau memakai captcha. Bila satu faucet tidak berfungsi, coba yang lain, atau gunakan regtest di level Expert yang memungkinkan Anda menambang koin sendiri.</p>`,
    },
  ],
  exercises: [
    { id: "e-utxo", text: "Di simulasi UTXO, bayar 30.000 sat hanya dengan koin #3 (8.000) dan baca pesan errornya. Lalu pakai ‘Pilih otomatis’. Tuliskan input, output, kembalian, dan fee. Jelaskan mengapa kembalian adalah koin baru." },
    { id: "e-bandingkan", text: "Periksa alamat contoh BIP173 di signet, lalu ganti jaringan ke testnet4 dan periksa lagi. Bandingkan saldo, jumlah koin, dan riwayatnya. Jelaskan mengapa alamat yang sama bisa berbeda isi." },
    { id: "e-salah", text: "Coba semua contoh rusak (salah ketik, mainnet, legacy mainnet). Tuliskan untuk tiap kasus alasan penolakannya dan siapa yang menolaknya (browser atau backend)." },
    { id: "e-faucet", text: "(Anda kerjakan sendiri) Buat alamat tb1q di Modul 2 (kunci tetap di tab itu, jangan dibagikan). Minta koin di faucet signet dengan MEMASUKKAN ALAMATNYA SAJA, tunggu, lalu periksa alamat itu di pemeriksa ini sampai koinnya muncul. Catat berapa lama sampai 1 konfirmasi." },
  ],
  checklist: [
    { id: "c-utxo", text: "Saya bisa menjelaskan UTXO dengan analogi uang kertas dan kembalian, termasuk bahwa koin dibelanjakan utuh." },
    { id: "c-saldo", text: "Saya bisa menjelaskan bahwa saldo adalah jumlah UTXO, bukan angka yang tersimpan." },
    { id: "c-fee", text: "Saya bisa menjelaskan dari mana fee berasal (selisih input dan output)." },
    { id: "c-conf", text: "Saya bisa menghitung konfirmasi dari tinggi blok dan menjelaskan arti 0 konfirmasi (mempool)." },
    { id: "c-net", text: "Saya bisa menjelaskan mengapa memakai signet/testnet4 (bukan testnet3) dan mengapa alamat tb1… saja tidak menunjukkan jaringan." },
    { id: "c-faucet", text: "Saya bisa menjelaskan apa itu faucet dan bahwa hanya alamat yang boleh diberikan kepadanya." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Apa itu UTXO?",
      options: ["Saldo akun yang disimpan di server", "Kunci privat pemilik koin", "Output transaksi yang belum dibelanjakan, yaitu “koin” terpisah", "Nomor urut transaksi dalam blok"],
      answer: 2,
      why: "UTXO = unspent transaction output. Saldo adalah jumlah UTXO milik Anda; kunci hanya membuktikan hak membelanjakannya.",
    },
    {
      id: "q2",
      q: "Bagaimana saldo sebuah alamat dihitung?",
      options: ["Jumlah nilai semua UTXO milik alamat itu", "Dibaca dari angka yang tersimpan di blockchain", "Jumlah semua transaksi yang pernah ada", "Jumlah fee yang pernah dibayar"],
      answer: 0,
      why: "Tidak ada angka saldo yang tersimpan. Node menjumlahkan UTXO yang belum dibelanjakan.",
    },
    {
      id: "q3",
      q: "Anda punya satu koin 50.000 sat dan membayar 30.000 sat. Apa yang terjadi?",
      options: ["Koin dipecah, 30.000 sat diambil dan 20.000 sat tetap di koin yang sama", "Pembayaran ditolak karena nilainya tidak sama", "Koin disimpan dan 30.000 sat dikurangi dari saldo", "Koin dihabiskan utuh: 30.000 ke penerima, sisanya (dikurangi fee) kembali ke Anda sebagai koin baru"],
      answer: 3,
      why: "UTXO tidak bisa dipecah; ia dibelanjakan seluruhnya. Selisih setelah pembayaran menjadi output kembalian (koin baru) dan fee.",
    },
    {
      id: "q4",
      q: "Tinggi blok saat ini 1000 dan transaksi Anda masuk blok 995. Berapa konfirmasinya?",
      options: ["5", "6", "995", "1000"],
      answer: 1,
      why: "konfirmasi = 1000 − 995 + 1 = 6 (blok tempat transaksi berada ikut dihitung).",
    },
    {
      id: "q5",
      q: "Transaksi di mempool memiliki berapa konfirmasi?",
      options: ["1", "6", "0", "Tidak bisa dihitung"],
      answer: 2,
      why: "Belum masuk blok berarti 0 konfirmasi; ia bisa masih diganti atau hilang.",
    },
    {
      id: "q6",
      q: "Mengapa alamat tb1… saja tidak cukup untuk memastikan jaringan signet atau testnet4?",
      options: ["Karena signet tidak punya alamat", "Karena kedua jaringan memakai awalan alamat yang sama, padahal terpisah", "Karena alamat testnet4 diawali tb4", "Karena checksum berbeda"],
      answer: 1,
      why: "Awalan Bech32 “tb” dipakai semua jaringan uji. Anda harus memastikan dompet, faucet, dan explorer memakai jaringan yang sama.",
    },
    {
      id: "q7",
      q: "Apa yang boleh dimasukkan ke formulir faucet?",
      options: ["Seed phrase", "Kunci privat (WIF)", "xprv akun Anda", "Alamat penerima saja"],
      answer: 3,
      why: "Faucet hanya perlu alamat untuk mengirim koin. Kunci privat dan seed tidak pernah diminta oleh layanan yang sah.",
    },
    {
      id: "q8",
      q: "Apa risiko privasi memeriksa alamat lewat explorer publik?",
      options: ["Explorer dapat melihat alamat yang Anda periksa dan alamat IP yang meminta", "Explorer bisa mengambil kunci privat Anda", "Alamat menjadi tidak valid", "Koin Anda berpindah"],
      answer: 0,
      why: "Explorer menerima permintaan berisi alamat dan IP. Ia tidak memperoleh kunci privat, tetapi bisa mengaitkan alamat itu dengan Anda.",
    },
  ],
  sources: [
    { label: "BIP94: Testnet 4", url: "https://github.com/bitcoin/bips/blob/master/bip-0094.mediawiki" },
    { label: "BIP325: Signet", url: "https://github.com/bitcoin/bips/blob/master/bip-0325.mediawiki" },
    { label: "Esplora HTTP API (Blockstream)", url: "https://github.com/Blockstream/esplora/blob/master/API.md" },
    { label: "mempool.space REST API", url: "https://mempool.space/docs/api/rest" },
    { label: "Bitcoin Developer Guide: Transactions (UTXO)", url: "https://developer.bitcoin.org/devguide/transactions.html" },
    { label: "Mastering Bitcoin, bab Transactions", url: "https://github.com/bitcoinbook/bitcoinbook" },
  ],
};
