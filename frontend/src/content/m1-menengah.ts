import type { LevelContent } from "./types";

export const m1Menengah: LevelContent = {
  module: "m1",
  level: "menengah",
  title: "Modul 1 · Menengah: proof of work, Merkle tree, dan rantai blok",
  intro:
    "Di level Pemula Anda melihat bahwa blok terikat lewat hash. Sekarang kita buka mesinnya: bagaimana penambang membuktikan telah bekerja (proof of work), bagaimana ribuan transaksi diringkas menjadi satu hash (Merkle tree), dan mengapa mengubah blok lama itu sangat mahal. Semua demo memakai format header Bitcoin yang sebenarnya (80 byte, SHA-256 ganda) dan berjalan di browser Anda.",
  sections: [
    {
      id: "pow",
      title: "1. Proof of work: mencari nonce",
      html: `
        <p><b>Analogi:</b> melempar dadu sampai mendapat angka sangat kecil. Tidak ada cara pintas untuk “memilih” hasilnya; Anda hanya bisa melempar berulang kali.
        Namun siapa pun bisa memeriksa hasil Anda dengan sekali lihat.</p>
        <p><b>Istilah teknis:</b> penambang menyusun <i>header blok</i> (80 byte: versi, hash blok sebelumnya, Merkle root, waktu, bits, nonce) lalu mengubah <i>nonce</i>
        sampai <b>SHA-256(SHA-256(header)) ≤ target</b>. Mencari nonce butuh jutaan hingga triliunan percobaan; memverifikasinya cukup <b>satu</b> hash. Asimetri inilah “bukti kerja”.</p>
        <p>Menambah <b>1 bit nol</b> pada syarat berarti peluang tiap percobaan turun separuh, jadi kerja rata-rata menjadi <b>dua kali lipat</b>. Itu pertumbuhan eksponensial: 20 bit ≈ 1 juta percobaan, 24 bit ≈ 16 juta.</p>
        <p><b>Coba:</b> tambang dengan kesulitan 12, 16, lalu 20. Lalu jalankan eksperimen 30 kali dan lihat bahwa rata-ratanya mendekati 2<sup>bit</sup>.</p>`,
      widget: "pow",
      behindTheScenes: `<p>Bitcoin asli bekerja dengan target yang jauh lebih kecil, sehingga dibutuhkan sekitar 10<sup>22</sup> hash atau lebih per blok, dikerjakan oleh perangkat keras khusus (ASIC). Browser Anda hanya sanggup jutaan hash per detik, jadi demo ini memakai target yang jauh lebih mudah.
      Karena ruang nonce hanya 2<sup>32</sup>, penambang asli juga mengubah data lain (extranonce di transaksi coinbase, waktu) untuk mendapat ruang pencarian baru.</p>`,
    },
    {
      id: "target",
      title: "2. Target, difficulty, dan field “bits”",
      html: `
        <p><b>Analogi:</b> target adalah garis finis. Hash dianggap bilangan 256-bit; Anda menang jika bilangannya <i>lebih kecil atau sama dengan</i> target. Target kecil = garis finis sempit = sulit.</p>
        <p><b>Istilah teknis:</b> header menyimpan target dalam bentuk ringkas 4 byte bernama <i>bits</i> (“compact”): 1 byte eksponen + 3 byte mantisa, <code>target = mantisa × 256<sup>(eksponen−3)</sup></code>.
        <i>Difficulty</i> adalah perbandingan target kesulitan-1 (<code>0x1d00ffff</code>) terhadap target saat ini. Jaringan menyesuaikan target tiap 2016 blok agar rata-rata satu blok per ±10 menit (dibahas di level Mahir).</p>
        <p><b>Coba:</b> dekode <code>1d00ffff</code>, <code>207fffff</code> (regtest), dan nilai tidak valid. Perhatikan bit nol di depan tiap target.</p>`,
      widget: "target",
      behindTheScenes: `<p>Bit ke-24 mantisa (<code>0x00800000</code>) dulunya dipakai sebagai tanda negatif pada implementasi bilangan bertanda; Bitcoin menolak target negatif. Karena itu mantisa dibatasi 23 bit efektif, dan algoritma pengodean memajukan eksponen bila bit itu menyala.
      Pengodean/dekode di sini mengikuti perilaku <code>SetCompact</code>/<code>GetCompact</code> Bitcoin Core dan diuji dengan nilai 0x1d00ffff, 0x207fffff, dan 0x1b0404cb.</p>`,
    },
    {
      id: "merkle",
      title: "3. Merkle tree: meringkas transaksi",
      html: `
        <p><b>Analogi:</b> turnamen gugur untuk hash. Transaksi dipasangkan, tiap pasangan digabung dan di-hash, lalu hasilnya dipasangkan lagi, sampai tersisa satu hash: <i>Merkle root</i>.
        Root ini ada di header blok, sehingga mengubah satu transaksi mengubah root, lalu hash blok, lalu seluruh rantai sesudahnya.</p>
        <p><b>Istilah teknis:</b> jika jumlah di satu level ganjil, elemen terakhir dipasangkan dengan salinannya sendiri. Keuntungan lain: <b>bukti Merkle</b> (<i>Merkle proof</i>). Untuk membuktikan satu transaksi ada di blok,
        cukup menunjukkan hash saudara di sepanjang jalur ke akar, yaitu sekitar log<sub>2</sub>(n) hash. Blok 4.000 transaksi hanya butuh ±12 hash. Dompet ringan (SPV) memakai ini tanpa mengunduh seluruh blok.</p>
        <p><b>Coba:</b> ubah satu transaksi dan lihat simpul yang berubah. Lalu pilih transaksi, periksa buktinya, dan coba palsukan satu hash.</p>`,
      widget: "merkle",
      behindTheScenes: `<p>Hash tiap simpul = SHA-256(SHA-256(kiri ‖ kanan)), dengan byte hash dibalik (urutan internal Bitcoin berbeda dari urutan tampilan di explorer). Hasil demo ini dicocokkan dengan implementasi independen di proyek bitcoin-lab.
      Catatan keamanan lanjutan (level Expert): aturan duplikasi elemen terakhir pernah menimbulkan celah (CVE-2012-2459) karena dua daftar transaksi berbeda dapat menghasilkan root yang sama.</p>`,
    },
    {
      id: "rantai",
      title: "4. Rantai blok dan biaya pemalsuan",
      html: `
        <p><b>Analogi:</b> menara balok yang saling dilem. Mengganti satu balok di bawah berarti melepas semua balok di atasnya dan melem ulang satu per satu, sementara orang lain terus menambah balok di puncak menara.</p>
        <p><b>Istilah teknis:</b> blok valid jika (1) hash header memenuhi target dan (2) <code>previous hash</code>-nya sama dengan hash blok sebelumnya. Ubah data blok <i>k</i>: hash blok <i>k</i> berubah, PoW-nya gagal, dan sambungan dari blok <i>k+1</i> putus.
        Memperbaikinya berarti menambang ulang blok <i>k</i> dan <b>semua</b> blok sesudahnya, lebih cepat daripada seluruh jaringan jujur. Itulah sumber keamanan “tidak bisa diubah diam-diam”.</p>
        <p><b>Coba:</b> ubah data salah satu blok, lihat status berubah, lalu tambang ulang hanya blok itu (blok berikutnya masih putus), kemudian tambang ulang dari blok itu sampai akhir dan perhatikan total biayanya.</p>`,
      widget: "chain",
      behindTheScenes: `<p>Demo ini memakai kesulitan 12 bit (±4.096 percobaan per blok) agar instan. Pada Bitcoin sesungguhnya kesulitannya berpuluh orde besaran lebih tinggi. Aturan rantai mana yang diikuti jaringan (rantai dengan total kerja terbanyak), dan batas keamanannya (serangan 51%), dibahas di level Mahir dan Expert.</p>`,
    },
  ],
  exercises: [
    { id: "e-pow", text: "Tambang dengan kesulitan 12, 16, dan 20 bit. Catat jumlah percobaan masing-masing dan jelaskan mengapa 20 bit tidak ‘hanya’ sedikit lebih lama dari 12 bit." },
    { id: "e-stat", text: "Jalankan eksperimen 30 kali pada 12 bit. Bandingkan rata-rata, tercepat, dan terlama dengan 2^12. Mengapa hasil per penambangan sangat bervariasi?" },
    { id: "e-merkle", text: "Di demo Merkle, ubah transaksi ke-3 saja. Tulis simpul mana yang berubah dan mengapa cabang kiri tidak berubah. Lalu tambah transaksi ke-5 dan amati simpul “salinan”." },
    { id: "e-rantai", text: "Di demo rantai, ubah data blok 1, lalu tambang ulang hanya blok 1. Jelaskan mengapa blok 2 masih rusak, dan berapa total percobaan sampai seluruh rantai valid kembali." },
  ],
  checklist: [
    { id: "c-pow", text: "Saya bisa menjelaskan mengapa mencari nonce sulit tetapi memverifikasinya mudah." },
    { id: "c-eks", text: "Saya bisa menjelaskan mengapa menambah satu bit kesulitan melipatgandakan kerja." },
    { id: "c-bits", text: "Saya bisa menjelaskan arti field “bits” dan hubungannya dengan target dan difficulty." },
    { id: "c-merkle", text: "Saya bisa menjelaskan bagaimana Merkle root dibentuk dan apa gunanya bukti Merkle." },
    { id: "c-rantai", text: "Saya bisa menjelaskan mengapa mengubah blok lama harus menambang ulang semua blok sesudahnya." },
  ],
  quiz: [
    {
      id: "q1",
      q: "Apa yang diubah-ubah penambang agar hash header memenuhi target?",
      options: ["Nonce (dan data lain seperti extranonce atau waktu)", "Hash blok sebelumnya", "Tanda tangan transaksi", "Jumlah bit pada target"],
      answer: 0,
      why: "Hanya nonce (serta field yang boleh diubah seperti extranonce dan waktu) yang divariasikan; target ditentukan jaringan dan hash sebelumnya tetap.",
    },
    {
      id: "q2",
      q: "Mengapa proof of work disebut asimetris?",
      options: [
        "Mencari nonce cepat, memverifikasi lambat",
        "Mencari nonce sangat mahal, memverifikasi cukup satu kali hash",
        "Hanya penambang yang bisa memverifikasi",
        "Verifikasi butuh seluruh blockchain",
      ],
      answer: 1,
      why: "Siapa pun bisa memeriksa bukti kerja dengan menghitung satu hash header dan membandingkannya dengan target.",
    },
    {
      id: "q3",
      q: "Kesulitan dinaikkan dari 16 menjadi 17 bit nol. Perkiraan kerja rata-rata menjadi…",
      options: ["Naik sekitar 6%", "Naik 17 kali", "Dua kali lipat", "Tetap sama"],
      answer: 2,
      why: "Peluang sukses tiap percobaan turun setengah, sehingga rata-rata percobaan menjadi 2^17 = 2 × 2^16.",
    },
    {
      id: "q4",
      q: "Target lebih KECIL berarti…",
      options: ["Lebih mudah menambang", "Lebih sulit menambang (difficulty naik)", "Tidak berpengaruh", "Blok lebih besar"],
      answer: 1,
      why: "Hash harus ≤ target. Target kecil menyisakan sedikit hash yang lolos, jadi butuh lebih banyak percobaan.",
    },
    {
      id: "q5",
      q: "Field “bits” di header blok berisi…",
      options: ["Jumlah transaksi", "Jumlah bit nonce", "Ukuran blok", "Target kesulitan dalam format compact (eksponen + mantisa)"],
      answer: 3,
      why: "bits adalah pengodean ringkas 4 byte untuk target 256-bit: target = mantisa × 256^(eksponen−3).",
    },
    {
      id: "q6",
      q: "Blok punya 5 transaksi. Apa yang terjadi pada level Merkle yang berisi 5 hash?",
      options: ["Hash terakhir dibuang", "Hash terakhir dipasangkan dengan salinannya sendiri", "Pohon tidak bisa dibentuk", "Ditambah hash nol"],
      answer: 1,
      why: "Aturan Bitcoin: pada level berjumlah ganjil, elemen terakhir diduplikasi agar semua bisa berpasangan.",
    },
    {
      id: "q7",
      q: "Apa keuntungan utama bukti Merkle bagi dompet ringan?",
      options: [
        "Menyembunyikan isi transaksi",
        "Membuktikan satu transaksi ada di blok hanya dengan ±log₂(n) hash, tanpa mengunduh seluruh blok",
        "Mempercepat penambangan",
        "Menghapus kebutuhan akan node",
      ],
      answer: 1,
      why: "Cukup hash saudara di sepanjang jalur ke Merkle root yang ada di header. Dompet ringan tetap perlu mempercayai header yang punya PoW valid.",
    },
    {
      id: "q8",
      q: "Anda mengubah data di blok 10 dari rantai 100 blok. Apa yang harus dilakukan agar rantai valid lagi?",
      options: [
        "Menambang ulang hanya blok 10",
        "Menambang ulang blok 10 sampai 100, lebih cepat dari jaringan jujur",
        "Menghapus blok 10",
        "Tidak ada; rantai tetap valid",
      ],
      answer: 1,
      why: "Hash blok 10 berubah sehingga blok 11 putus, dan seterusnya. Semua blok setelahnya harus dikerjakan ulang, sementara jaringan jujur terus menambah blok.",
    },
  ],
  sources: [
    { label: "Whitepaper Bitcoin, bagian 4 (Proof-of-Work), 7 (Reclaiming Disk Space), dan 8 (SPV)", url: "https://bitcoin.org/bitcoin.pdf" },
    { label: "Bitcoin Developer Reference: Block Chain (header blok, Merkle tree)", url: "https://developer.bitcoin.org/reference/block_chain.html" },
    { label: "Bitcoin Wiki: Block hashing algorithm", url: "https://en.bitcoin.it/wiki/Block_hashing_algorithm" },
    { label: "Bitcoin Wiki: Target", url: "https://en.bitcoin.it/wiki/Target" },
    { label: "Bitcoin Wiki: Protocol documentation (struktur blok dan Merkle trees)", url: "https://en.bitcoin.it/wiki/Protocol_documentation" },
    { label: "Bitcoin Core: arith_uint256.cpp (SetCompact/GetCompact)", url: "https://github.com/bitcoin/bitcoin/blob/master/src/arith_uint256.cpp" },
  ],
};
