import type { LevelContent } from "./types";

export const m1Pemula: LevelContent = {
  module: "m1",
  level: "pemula",
  title: "Modul 1 · Pemula: konsep dasar Bitcoin",
  intro:
    "Sebelum menulis kode transaksi, pahami dulu lima ide yang menopang Bitcoin: blockchain, hash, blok, pasangan kunci (privat dan publik), dan transaksi peer-to-peer. Tiap bagian dimulai dengan analogi, lalu istilah teknis aslinya, lalu panel “Lihat di balik layar” yang memperlihatkan nilai sebenarnya.",
  sections: [
    {
      id: "blockchain",
      title: "1. Blockchain: buku catatan bersama yang saling mengunci",
      html: `
        <p><b>Analogi:</b> bayangkan buku kas desa yang disalin oleh ribuan orang. Setiap halaman diberi “segel” yang dihitung dari
        isi halaman itu <i>dan segel halaman sebelumnya</i>. Jika seseorang diam-diam mengubah angka di halaman 3, segel halaman 3 berubah,
        sehingga tidak lagi cocok dengan yang tertulis di halaman 4, 5, dan seterusnya. Semua orang langsung tahu halaman itu dipalsukan.</p>
        <p><b>Istilah teknis:</b> <i>blockchain</i> adalah rantai <i>blok</i>. Tiap blok memuat sekumpulan transaksi dan <i>hash</i> dari blok
        sebelumnya. Tidak ada pihak pusat (bank) yang memegang buku itu: ribuan <i>node</i> menyimpan salinan dan memeriksa aturan yang sama.</p>
        <p>Hal penting: blockchain <b>bukan</b> tempat menyimpan “koin”. Yang tercatat adalah riwayat transaksi; kepemilikan ditentukan oleh
        siapa yang bisa membuat tanda tangan yang sah (dibahas di bagian 4).</p>`,
      behindTheScenes: `
        <p>Di Bitcoin, hubungan antarblok ada di <i>header blok</i> (80 byte): versi, hash blok sebelumnya, merkle root transaksi, waktu,
        target kesulitan (bits), dan nonce. Hash sebuah blok adalah <code>SHA-256(SHA-256(header))</code>.
        Detailnya dibahas di Modul 1 level Menengah dan dibuktikan dengan data node sungguhan di Modul 3 (regtest).</p>`,
    },
    {
      id: "hash",
      title: "2. Hash: sidik jari digital",
      html: `
        <p><b>Analogi:</b> sidik jari untuk dokumen. Dokumen setebal apa pun menghasilkan sidik jari dengan panjang tetap. Dua dokumen
        berbeda (praktisnya) tidak akan punya sidik jari yang sama, dan dari sidik jari kita tidak bisa merekonstruksi dokumennya.</p>
        <p><b>Istilah teknis:</b> Bitcoin memakai fungsi hash <b>SHA-256</b>. Sifat yang kita pakai:</p>
        <ul>
          <li><b>Deterministik:</b> input sama selalu menghasilkan hash sama.</li>
          <li><b>Satu arah:</b> dari hash tidak bisa dihitung balik ke input.</li>
          <li><b>Efek longsor:</b> mengubah satu karakter mengubah sekitar separuh bit hash.</li>
          <li><b>Panjang tetap:</b> selalu 256 bit (64 karakter heksadesimal).</li>
        </ul>
        <p><b>Coba sendiri:</b> ketik teks di bawah, lalu ubah satu huruf dan lihat berapa bit yang berubah.</p>`,
      widget: "hash",
      behindTheScenes: `
        <p>Komputer tidak meng-hash “huruf”, melainkan <b>byte</b>. Teks diubah ke byte UTF-8 (huruf biasa 1 byte, beberapa huruf/emoji lebih),
        lalu SHA-256 memprosesnya per blok 64 byte lewat 64 putaran operasi bit (lihat standar FIPS 180-4).
        Demo di atas memperlihatkan byte masukan (heksadesimal) dan hash keluaran apa adanya.
        Implementasi: pustaka <code>@noble/hashes</code> yang teraudit, diuji dengan vektor resmi (“abc” dan teks kosong).</p>`,
    },
    {
      id: "blok",
      title: "3. Blok: halaman dengan segel",
      html: `
        <p><b>Analogi:</b> satu halaman buku kas: ada nomor halaman, isi catatan, dan segel halaman sebelumnya. Segel halaman ini dihitung dari semuanya.</p>
        <p><b>Istilah teknis:</b> blok menyimpan <i>data</i> (di Bitcoin: transaksi) dan <i>hash blok sebelumnya</i>. Karena hash blok bergantung pada
        hash sebelumnya, blok-blok terikat berurutan. Di bawah ini blok <b>sederhana</b> untuk belajar. Ubah isinya dan perhatikan hash-nya.
        Blok sungguhan Bitcoin punya struktur lebih kaya, dan juga <i>proof of work</i> yang dibahas di level Menengah.</p>`,
      widget: "block",
      behindTheScenes: `
        <p>Pada demo ini, teks yang di-hash adalah <code>index|data|hashSebelumnya</code>. Itu penyederhanaan edukatif, <b>bukan</b> format Bitcoin asli.
        Bitcoin meng-hash header 80 byte biner (bukan teks) dengan SHA-256 dua kali.</p>`,
    },
    {
      id: "kunci",
      title: "4. Kunci privat, kunci publik, dan alamat",
      html: `
        <p><b>Analogi:</b> kunci privat seperti kunci unik yang hanya Anda pegang, kunci publik seperti gembok yang boleh dilihat semua orang,
        dan alamat seperti nomor rekening yang dibuat dari gembok itu. Orang boleh mengirim ke nomor rekening Anda, tapi hanya pemegang kunci
        yang bisa membuktikan bahwa dana itu miliknya.</p>
        <p><b>Istilah teknis:</b></p>
        <ul>
          <li><b>Kunci privat:</b> angka acak 256-bit. Rahasia mutlak.</li>
          <li><b>Kunci publik:</b> dihitung dari kunci privat dengan matematika kurva eliptik (secp256k1). Arah sebaliknya (publik → privat) secara praktis mustahil.</li>
          <li><b>Alamat:</b> hasil hash dari kunci publik yang ditulis dalam format yang mudah dibaca. Di jaringan uji, alamat berawalan <code>tb1…</code> (atau <code>m</code>/<code>n</code>/<code>2</code> untuk bentuk lama).</li>
          <li><b>Tanda tangan digital:</b> bukti bahwa pemilik kunci privat menyetujui sebuah transaksi, tanpa membuka kunci privatnya.</li>
        </ul>
        <p>Pembuatan kunci, seed phrase, dan alamat dibuat langkah demi langkah di <b>Modul 2</b>. Semua kunci di aplikasi ini hanya untuk jaringan uji.</p>`,
      behindTheScenes: `
        <p>Urutan lengkapnya (dibangun di Modul 2): entropi acak → (checksum) → kata-kata mnemonic → seed → kunci privat → kunci publik →
        hash (SHA-256 lalu RIPEMD-160) → pengodean Bech32 → alamat. Tiap panah adalah fungsi yang bisa dihitung maju tetapi tidak bisa dibalik.</p>`,
    },
    {
      id: "transaksi",
      title: "5. Transaksi peer-to-peer",
      html: `
        <p><b>Analogi:</b> menyerahkan uang tunai langsung ke teman tanpa bank. Bedanya, “uang” di sini berupa catatan, jadi harus ada cara
        mencegah orang membayar dengan catatan yang sama dua kali (<i>double spend</i>).</p>
        <p><b>Istilah teknis:</b> sebuah transaksi berkata “ambil output transaksi lama X (yang dulu dikirim ke alamat saya), kirim sebagian ke alamat Y”,
        dan dilampiri tanda tangan. Node memeriksa tiga hal: (1) output X memang ada dan belum dibelanjakan, (2) tanda tangan sah, (3) jumlah keluar tidak melebihi jumlah masuk.
        Transaksi yang valid disebarkan antar-node, menunggu di <i>mempool</i>, lalu dimasukkan ke blok oleh penambang. Setelah masuk blok,
        ia punya <i>1 konfirmasi</i>; tiap blok baru di atasnya menambah satu.</p>
        <p>Konsep “koin terpisah” ini disebut <b>UTXO</b> (unspent transaction output) dan jadi inti Modul 3.</p>`,
      behindTheScenes: `
        <p>Selisih antara total input dan total output otomatis menjadi <i>fee</i> bagi penambang; fee tidak tertulis sebagai angka di transaksi.
        Di Modul 3 Anda akan melihat raw transaction dalam heksadesimal dan memeriksa tiap field-nya.</p>`,
    },
  ],
  exercises: [
    { id: "e-hash", text: "Di demo hash, masukkan “Bitcoin” lalu “bitcoin”. Catat berapa bit yang berubah, dan jelaskan mengapa jumlahnya sebesar itu." },
    { id: "e-blok", text: "Di demo blok, ubah isi data lalu amati hash-nya. Lalu bayangkan blok ini berada di tengah rantai: apa yang terjadi pada blok sesudahnya?" },
    { id: "e-tulis", text: "Tulis dengan kata-kata sendiri (3–5 kalimat) bagaimana Alice mengirim ke Bob tanpa bank. Simpan di catatan pribadi Anda." },
  ],
  checklist: [
    { id: "c-chain", text: "Saya bisa menjelaskan mengapa mengubah blok lama merusak seluruh rantai sesudahnya." },
    { id: "c-hash", text: "Saya bisa menyebut empat sifat hash SHA-256 dan memberi contoh efek longsor." },
    { id: "c-keys", text: "Saya bisa membedakan kunci privat, kunci publik, dan alamat dengan kata-kata sendiri." },
    { id: "c-sign", text: "Saya bisa menjelaskan apa gunanya tanda tangan digital pada transaksi." },
    { id: "c-tx", text: "Saya bisa menjelaskan perjalanan transaksi dari dibuat, mempool, blok, sampai konfirmasi." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Apa yang membuat blok-blok dalam blockchain terikat satu sama lain?",
      options: [
        "Setiap blok menyimpan hash dari blok sebelumnya",
        "Setiap blok disimpan di server yang sama",
        "Setiap blok diberi nomor oleh bank sentral",
        "Setiap blok memuat kunci privat pemiliknya",
      ],
      answer: 0,
      why: "Hash blok dihitung dari isinya termasuk hash blok sebelumnya, sehingga mengubah satu blok mengubah semua hash sesudahnya.",
    },
    {
      id: "q2",
      q: "Anda mengubah satu huruf pada teks lalu meng-hash-nya dengan SHA-256. Apa yang terjadi?",
      options: [
        "Hash berubah sedikit saja, hanya satu karakter",
        "Hash berubah drastis, kira-kira separuh bitnya berbeda",
        "Hash tetap sama",
        "Hash menjadi lebih panjang",
      ],
      answer: 1,
      why: "Itu efek longsor. Hash selalu 256 bit, dan perubahan kecil pada input mengubah hampir separuh bitnya.",
    },
    {
      id: "q3",
      q: "Manakah pernyataan yang benar tentang hash?",
      options: [
        "Dari hash kita bisa merekonstruksi input aslinya",
        "Input yang sama bisa menghasilkan hash berbeda setiap kali",
        "Fungsi hash bersifat satu arah dan deterministik",
        "Panjang hash bergantung pada panjang input",
      ],
      answer: 2,
      why: "Deterministik (input sama, hash sama) dan satu arah. Panjang keluaran SHA-256 selalu 256 bit.",
    },
    {
      id: "q4",
      q: "Mana yang HARUS dirahasiakan?",
      options: ["Alamat", "Kunci publik", "Kunci privat", "Hash blok"],
      answer: 2,
      why: "Siapa pun yang tahu kunci privat dapat membuat tanda tangan sah dan membelanjakan dana. Alamat dan kunci publik boleh dibagikan.",
    },
    {
      id: "q5",
      q: "Apa fungsi tanda tangan digital pada transaksi?",
      options: [
        "Mengenkripsi seluruh transaksi agar tidak terbaca",
        "Membuktikan pemilik kunci privat menyetujui transaksi, tanpa membuka kunci privat itu",
        "Mempercepat penambangan blok",
        "Menentukan besar fee",
      ],
      answer: 1,
      why: "Tanda tangan dapat diperiksa siapa saja dengan kunci publik. Transaksi Bitcoin tidak dienkripsi; isinya terbuka.",
    },
    {
      id: "q6",
      q: "Apa itu double spend?",
      options: [
        "Membayar fee dua kali lipat",
        "Membelanjakan koin (output) yang sama lebih dari sekali",
        "Mengirim ke dua alamat sekaligus",
        "Menambang dua blok bersamaan",
      ],
      answer: 1,
      why: "Node menolak transaksi yang memakai output yang sudah dibelanjakan; itulah mengapa riwayat bersama dan konfirmasi penting.",
    },
    {
      id: "q7",
      q: "Transaksi Anda baru saja masuk ke satu blok. Berapa konfirmasinya?",
      options: ["0, masih di mempool", "1", "6", "Tidak bisa diketahui"],
      answer: 1,
      why: "Masuk blok = 1 konfirmasi; tiap blok baru di atasnya menambah satu. Sebelum masuk blok (di mempool) jumlahnya 0.",
    },
    {
      id: "q8",
      q: "Kenapa aplikasi ini hanya memakai jaringan uji (testnet/signet/regtest)?",
      options: [
        "Karena mainnet tidak punya blok",
        "Agar bisa berlatih tanpa risiko kehilangan uang sungguhan",
        "Karena jaringan uji lebih aman secara kriptografi",
        "Karena mainnet gratis",
      ],
      answer: 1,
      why: "Koin jaringan uji tidak bernilai, jadi kesalahan latihan tidak merugikan. Kriptografinya sama; yang berbeda hanya parameter jaringan dan nilainya.",
    },
  ],
  sources: [
    { label: "Satoshi Nakamoto, Bitcoin: A Peer-to-Peer Electronic Cash System (white paper)", url: "https://bitcoin.org/bitcoin.pdf" },
    { label: "NIST FIPS 180-4: Secure Hash Standard (SHA-256)", url: "https://csrc.nist.gov/pubs/fips/180-4/upd1/final" },
    { label: "Dokumentasi Bitcoin Core", url: "https://bitcoincore.org/en/doc/" },
    { label: "Mastering Bitcoin (buku terbuka, Andreas Antonopoulos)", url: "https://github.com/bitcoinbook/bitcoinbook" },
    { label: "Repositori BIP resmi", url: "https://github.com/bitcoin/bips" },
  ],
};
