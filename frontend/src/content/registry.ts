import { LEVELS, type LevelId, type LevelRequirements, type ModuleId } from "../progress/store";
import { m1Expert } from "./m1-expert";
import { m1Mahir } from "./m1-mahir";
import { m1Menengah } from "./m1-menengah";
import { m1Pemula } from "./m1-pemula";
import { m2Expert } from "./m2-expert";
import { m4Expert } from "./m4-expert";
import { m4Mahir } from "./m4-mahir";
import { m4Menengah } from "./m4-menengah";
import { m4Pemula } from "./m4-pemula";
import { m3Expert } from "./m3-expert";
import { m3Mahir } from "./m3-mahir";
import { m3Menengah } from "./m3-menengah";
import { m3Pemula } from "./m3-pemula";
import { m2Mahir } from "./m2-mahir";
import { m2Menengah } from "./m2-menengah";
import { m2Pemula } from "./m2-pemula";
import type { GlossaryEntry, LevelContent, ModuleMeta } from "./types";

export const MODULES: ModuleMeta[] = [
  { id: "m1", title: "Modul 1 · Edukasi dan pemahaman dasar", goal: "Memahami logika dan struktur data Bitcoin sebelum menulis kode transaksi." },
  { id: "m2", title: "Modul 2 · Dompet dan kriptografi", goal: "Memahami kriptografi kunci publik dan bagaimana dompet mengamankan akses secara matematis." },
  { id: "m3", title: "Modul 3 · Simulasi transaksi di jaringan uji", goal: "Mempraktikkan UTXO, fee, dan konfirmasi blok tanpa risiko uang sungguhan." },
  { id: "m4", title: "Modul 4 · Pemantauan harga dan simulasi DCA", goal: "Memahami data pasar dan dampak fluktuasi harga. Simulasi edukatif, bukan saran investasi." },
];

// Hanya level yang sudah dibuat. Yang lain tampil sebagai "belum tersedia" dan tetap terkunci.
const CONTENT: LevelContent[] = [m1Pemula, m1Menengah, m1Mahir, m1Expert, m2Pemula, m2Menengah, m2Mahir, m2Expert, m3Pemula, m3Menengah, m3Mahir, m3Expert, m4Pemula, m4Menengah, m4Mahir, m4Expert];

export function getLevel(m: ModuleId, l: LevelId): LevelContent | undefined {
  return CONTENT.find((c) => c.module === m && c.level === l);
}

/** Level tanpa konten tidak bisa diselesaikan, sehingga rantai level di atasnya tetap terkunci. */
export function requirementsOf(m: ModuleId, l: LevelId): LevelRequirements {
  const c = getLevel(m, l);
  if (!c) return { checklistIds: ["__belum-dibuat"], exerciseIds: [] };
  return { checklistIds: c.checklist.map((x) => x.id), exerciseIds: c.exercises.map((x) => x.id) };
}

export function allLevels(): { m: ModuleId; l: LevelId }[] {
  return MODULES.flatMap((mod) => LEVELS.map((l) => ({ m: mod.id, l })));
}

export const GLOSSARY: GlossaryEntry[] = [
  { term: "Agregator harga", definition: "Layanan yang menggabungkan harga dari banyak bursa menjadi satu angka indeks (mis. CoinGecko, mempool.space). Metode tiap agregator berbeda." },
  { term: "API publik", definition: "Antarmuka yang menyediakan data (biasanya JSON) untuk dibaca program. Versi gratis sering dibatasi rentang data dan jumlah permintaan." },
  { term: "Cache", definition: "Salinan sementara hasil permintaan agar tidak perlu memanggil sumber yang sama berulang kali selama data masih dianggap baru." },
  { term: "DCA (dollar-cost averaging)", definition: "Membeli dengan nominal uang tetap pada interval tetap tanpa melihat harga. Rata-rata biayanya adalah rata-rata harmonik harga. Tidak menjamin untung." },
  { term: "Rate limit (HTTP 429)", definition: "Pembatasan jumlah permintaan oleh server. Klien yang baik menunggu, mencoba ulang secukupnya, atau memakai sumber cadangan." },
  { term: "Skala logaritmik", definition: "Sumbu grafik tempat perubahan persentase yang sama punya tinggi yang sama (10 → 100 setinggi 1.000 → 10.000)." },
  { term: "Backoff eksponensial", definition: "Setelah gagal, jeda sebelum mencoba lagi digandakan (mis. 60 → 120 → 240 detik) agar tidak memperparah sumber yang sedang kewalahan." },
  { term: "Data basi (stale)", definition: "Data lama yang disajikan karena sumber sedang gagal. Wajib diberi label beserta waktu penyimpanannya." },
  { term: "Kurs referensi", definition: "Kurs resmi yang diterbitkan bank sentral untuk informasi (mis. ECB sekitar 16.00 CET tiap hari kerja). Bisa berbeda dengan kurs jual/beli bank." },
  { term: "Lump sum", definition: "Menempatkan seluruh uang sekaligus pada satu tanggal. Dibandingkan dengan DCA, yang menyebar setoran sesuai jadwal." },
  { term: "Polling", definition: "Klien bertanya ke server secara berkala (mis. tiap 60 detik) untuk data baru. Alternatifnya push (WebSocket, Server-Sent Events)." },
  { term: "Single-flight", definition: "Teknik cache: bila beberapa permintaan untuk data yang sama datang bersamaan, hanya satu yang pergi ke sumber dan yang lain menunggu hasilnya." },
  { term: "SQLite", definition: "Basis data SQL dalam satu berkas, tanpa server terpisah. Dipakai backend untuk menyimpan histori harga dan kurs." },
  { term: "TTL (time to live)", definition: "Umur maksimum entri cache. Setelah lewat, data diambil ulang dari sumber." },
  { term: "Backtest", definition: "Menjalankan aturan pada data masa lalu seolah-olah waktu berjalan maju. Hasilnya deskripsi masa lalu, bukan jaminan masa depan." },
  { term: "Basis poin (bp)", definition: "Seperseratus persen: 1 bp = 0,01%, 100 bp = 1%." },
  { term: "Ekor gemuk (fat tails)", definition: "Sebaran yang kejadian ekstremnya lebih sering daripada perkiraan distribusi normal; tampak sebagai kurtosis berlebih yang positif." },
  { term: "Korelasi (Pearson)", definition: "Ukuran −1 sampai +1 seberapa kuat dua deret return bergerak searah secara linear. Bukan sebab-akibat dan bisa berubah dari waktu ke waktu." },
  { term: "Log return", definition: "ln(P_t / P_t−1). Dapat dijumlahkan antar periode: jumlahnya sama dengan ln(P_akhir / P_awal)." },
  { term: "Look-ahead bias", definition: "Kesalahan backtest ketika keputusan pada suatu waktu memakai data yang baru diketahui sesudahnya. Membuat hasil tampak lebih baik daripada yang mungkin." },
  { term: "Max drawdown", definition: "Penurunan terdalam dari puncak sebelumnya ke lembah berikutnya, dalam persen." },
  { term: "Overfitting", definition: "Menyetel aturan atau parameter sampai cocok dengan data masa lalu, sehingga hasil backtest bagus tetapi tidak berlaku di data lain." },
  { term: "Rasio Sharpe", definition: "Rata-rata return di atas bebas risiko dibagi simpangan bakunya, disetahunkan. Mengukur return per unit fluktuasi pada periode tertentu." },
  { term: "Rata-rata biaya per koin", definition: "Total uang yang keluar (termasuk fee) dibagi jumlah koin yang didapat. Untuk DCA tanpa biaya sama dengan rata-rata harmonik harga." },
  { term: "Slippage", definition: "Selisih antara harga yang diharapkan dan harga eksekusi sebenarnya." },
  { term: "Volatilitas tahunan", definition: "Simpangan baku log return per periode × √(periode per tahun); untuk BTC harian dipakai 365." },
  { term: "Monte Carlo", definition: "Menjalankan model berkali-kali dengan masukan acak untuk melihat sebaran hasil yang mungkin di bawah asumsi tertentu, bukan satu prediksi." },
  { term: "Bootstrap (resampling)", definition: "Membangun sampel baru dengan mengambil acak (dengan pengembalian) dari data yang ada. Bootstrap blok mengambil potongan berurutan agar sebagian pola beruntun tetap ada." },
  { term: "Benih acak (random seed)", definition: "Angka awal generator acak deterministik. Benih yang sama menghasilkan urutan dan hasil simulasi yang sama persis." },
  { term: "Persentil", definition: "Nilai yang di bawahnya terdapat persentase tertentu dari hasil; persentil 5 = 5% hasil lebih kecil. Bukan batas terburuk." },
  { term: "Analisis sensitivitas", definition: "Mengubah satu masukan (misalnya tanggal mulai atau interval) dan mengukur seberapa besar hasil ikut berubah." },
  { term: "Data snooping", definition: "Mencoba banyak varian aturan pada data yang sama lalu melaporkan yang terbaik, sehingga pemenangnya mungkin hanya kebetulan (multiple testing)." },
  { term: "In-sample / out-of-sample", definition: "Data untuk menyusun atau menyetel aturan (in-sample) dibanding data terpisah yang belum pernah dilihat untuk mengujinya sekali (out-of-sample)." },
  { term: "Survivorship bias", definition: "Kesimpulan yang miring karena hanya hal yang bertahan (misalnya aset yang masih ada) ikut dipelajari, sedangkan yang gagal hilang dari data." },
  { term: "Hashrate", definition: "Jumlah hash per detik seluruh penambang. Tidak bisa diukur langsung; diestimasi dari difficulty dan waktu antar blok (≈ difficulty × 2³² ÷ 600)." },
  { term: "Imbalan blok", definition: "Subsidi blok ditambah total fee transaksi di blok itu, yang diterima penambang lewat transaksi coinbase." },
  { term: "Korelasi palsu (spurious)", definition: "Korelasi tinggi antara dua deret yang sama-sama punya tren, walaupun tidak saling berhubungan. Karena itu korelasi dihitung dari perubahan, bukan level." },
  { term: "UPSERT", definition: "INSERT yang memperbarui baris bila kuncinya sudah ada (SQLite: INSERT … ON CONFLICT DO UPDATE), sehingga tidak ada baris ganda." },
  { term: "Volatilitas", definition: "Besarnya fluktuasi harga. Harga Bitcoin pernah turun lebih dari 70% dari puncaknya beberapa kali." },
  { term: "Finney attack", definition: "Double spend oleh penambang yang menyimpan blok berisi transaksi pembatal, membayar korban, lalu merilis bloknya." },
  { term: "HTLC", definition: "Hash time-locked contract: output yang bisa diambil dengan rahasia (preimage) sebelum batas waktu, atau dikembalikan setelahnya. Dasar penerusan pembayaran Lightning." },
  { term: "Kunci pencabutan (revocation key)", definition: "Kunci yang diserahkan ke pihak lawan saat sebuah commitment Lightning diganti; dipakai untuk menghukum bila commitment lama disiarkan." },
  { term: "Lightning Network", definition: "Jaringan kanal pembayaran di atas Bitcoin (spesifikasi BOLT): pembayaran off-chain, transaksi on-chain hanya saat kanal dibuka dan ditutup." },
  { term: "Malleability", definition: "Kemampuan mengubah encoding transaksi (mis. tanda tangan) tanpa membatalkannya, sehingga txid berubah. SegWit menghilangkannya untuk pihak ketiga." },
  { term: "Race attack", definition: "Double spend terhadap penerima 0 konfirmasi dengan menyiarkan transaksi pembatal berfee lebih tinggi." },
  { term: "SegWit", definition: "Segregated Witness (BIP141): soft fork 2017 yang memisahkan data tanda tangan dari txid dan memperkenalkan weight." },
  { term: "Selfish mining", definition: "Strategi menahan blok temuan dan merilisnya untuk membuat blok penambang jujur stale; menguntungkan di atas ambang α = (1−γ)/(3−2γ)." },
  { term: "Serangan dust", definition: "Mengirim jumlah kecil ke banyak alamat untuk melacak alamat mana yang kelak dibelanjakan bersama (serangan privasi)." },
  { term: "Time warp", definition: "Manipulasi timestamp oleh penambang mayoritas agar retarget terus menurunkan kesulitan; diperbaiki di testnet4 (BIP94), diusulkan untuk mainnet di BIP54." },
  { term: "to_self_delay", definition: "Masa tunggu (dalam blok) sebelum penutup kanal Lightning bisa memakai dananya sendiri; memberi waktu pihak lawan menghukum kecurangan." },
  { term: "Watchtower", definition: "Layanan yang memantau rantai atas nama pengguna Lightning yang offline dan menyiarkan transaksi hukuman bila perlu." },
  { term: "Blok stale", definition: "Blok valid yang akhirnya tidak berada di rantai utama karena cabang lain mengumpulkan kerja lebih banyak." },
  { term: "Blok orphan", definition: "Dalam arti sempit: blok yang induknya belum diketahui node. Sering dipakai keliru untuk blok stale." },
  { term: "Chainwork", definition: "Total kerja seluruh header di sebuah rantai. Node mengikuti rantai valid dengan chainwork terbesar." },
  { term: "Coinbase", definition: "Transaksi pertama di setiap blok yang mencetak subsidi baru dan mengambil fee untuk penambang." },
  { term: "Compact block (BIP152)", definition: "Cara meneruskan blok dengan mengirim ringkasan transaksi, karena sebagian besar sudah ada di mempool penerima." },
  { term: "First-seen", definition: "Aturan seri: bila dua ujung rantai punya kerja sama, node tetap pada ujung yang lebih dulu diterima." },
  { term: "Halving", definition: "Pemotongan subsidi blok menjadi separuh setiap 210.000 blok (sekitar 4 tahun)." },
  { term: "Penyesuaian kesulitan (retarget)", definition: "Perhitungan target baru tiap 2016 blok agar rata-rata blok ±10 menit; perubahan dibatasi maksimal 4× per periode." },
  { term: "powLimit", definition: "Target termudah yang diizinkan jaringan. Di mainnet setara bits 0x1d00ffff (kesulitan 1)." },
  { term: "Reorganisasi (reorg)", definition: "Node melepas blok di cabang lama dan menyambung cabang lain yang lebih berat; transaksi yang terlepas kembali ke mempool." },
  { term: "Serangan 51%", definition: "Penyerang dengan hashrate mayoritas bisa membatalkan transaksinya sendiri dan menyensor, tetapi tidak bisa mencuri koin orang lain atau melanggar aturan." },
  { term: "Subsidi blok", definition: "Koin baru yang boleh dicetak per blok: 50 BTC dibelah dua tiap 210.000 blok. Total maksimum 20.999.999,9769 BTC." },
  { term: "Akun (account')", definition: "Lapisan jalur derivasi (hardened) yang memisahkan dompet logis. xpub dibuat pada tingkat ini." },
  { term: "Chain code", definition: "32 byte tambahan pada kunci extended yang dipakai HMAC saat menurunkan anak." },
  { term: "Derivasi hardened", definition: "Penurunan anak yang memakai kunci privat induk; tidak bisa dilakukan dari xpub. Ditulis dengan tanda petik (')." },
  { term: "Gap limit", definition: "Jumlah alamat berurutan yang belum dipakai (umumnya 20) sebelum dompet berhenti memindai saat pemulihan." },
  { term: "HD wallet", definition: "Dompet deterministik hierarkis (BIP32): satu seed menurunkan pohon kunci." },
  { term: "Seed (BIP39)", definition: "64 byte hasil PBKDF2 dari mnemonic (dan passphrase); akar semua kunci dompet." },
  { term: "Watch-only", definition: "Dompet dengan hanya kunci publik/xpub: bisa melihat dan menerima, tidak bisa membelanjakan." },
  { term: "xpub", definition: "Kunci publik extended: kunci publik + chain code. Di jaringan uji berawalan tpub/upub/vpub." },
  { term: "ECDSA", definition: "Algoritma tanda tangan Bitcoin (kunci ganda): (r, s) dari hash, nonce k, dan kunci privat d; diverifikasi dengan kunci publik." },
  { term: "Logaritma diskret", definition: "Masalah mencari k dari Q = k·G; tidak punya algoritma efisien yang diketahui pada secp256k1." },
  { term: "Low-S", definition: "Aturan agar s ≤ n/2 sehingga tanda tangan tidak bisa “dimutasi” menjadi (r, n−s)." },
  { term: "Nonce ECDSA (k)", definition: "Bilangan rahasia sekali pakai saat menandatangani. Pemakaian ulang membocorkan kunci privat." },
  { term: "RFC 6979", definition: "Cara menurunkan nonce secara deterministik dari kunci privat dan hash pesan (HMAC-DRBG)." },
  { term: "Bech32 / Bech32m", definition: "Pengodean alamat SegWit (huruf kecil, checksum BCH). v0 memakai Bech32, v1+ (Taproot) memakai Bech32m." },
  { term: "Base58Check", definition: "Pengodean basis-58 dengan checksum 4 byte (SHA-256 ganda), dipakai alamat legacy dan WIF." },
  { term: "WIF", definition: "Wallet import format: kunci privat + versi + penanda terkompresi, dalam Base58Check." },
  { term: "Passphrase BIP39", definition: "Teks tambahan dalam salt PBKDF2 yang mengubah seed total; tidak ada checksum." },
  { term: "Control block", definition: "Bukti jalur skrip Taproot: versi daun + paritas, kunci internal, dan hash saudara jalur Merkle." },
  { term: "Finalizer (PSBT)", definition: "Peran yang mengubah tanda tangan sebagian menjadi witness akhir; gagal bila tanda tangan belum cukup." },
  { term: "MuSig2", definition: "Skema agregasi kunci dan tanda tangan Schnorr (BIP327) sehingga n peserta tampak sebagai satu kunci." },
  { term: "Multisig", definition: "Dana yang butuh m tanda tangan dari n kunci. Di SegWit biasanya P2WSH dengan OP_CHECKMULTISIG." },
  { term: "Output descriptor", definition: "Teks yang menuliskan skrip, kunci, jalur, dan checksum (BIP380) untuk mengimpor dompet secara tak ambigu." },
  { term: "PSBT", definition: "Partially Signed Bitcoin Transaction (BIP174): format untuk menyusun dan menandatangani transaksi lintas perangkat." },
  { term: "Schnorr (BIP340)", definition: "Tanda tangan 64 byte dengan kunci x-only; persamaan linear yang memungkinkan agregasi dan verifikasi batch." },
  { term: "Taproot", definition: "Soft fork (BIP340/341/342): output P2TR dengan jalur kunci dan pohon skrip (MAST) yang terkomit dalam satu kunci." },
  { term: "x-only", definition: "Kunci publik 32 byte yang hanya berisi koordinat x; y diasumsikan genap." },
  { term: "Faucet", definition: "Layanan yang mengirim sedikit koin uji gratis ke alamat Anda. Hanya alamat yang boleh diberikan." },
  { term: "Explorer", definition: "Situs/API publik yang membaca blockchain: blok, transaksi, alamat, saldo, mempool." },
  { term: "Kembalian (change)", definition: "Output yang mengembalikan selisih input ke alamat milik Anda sendiri setelah pembayaran." },
  { term: "Regtest", definition: "Jaringan lokal pribadi untuk eksperimen; Anda menambang blok sendiri." },
  { term: "Signet", definition: "Jaringan uji (BIP325) dengan blok yang ditandatangani penanda tangan sehingga jaraknya teratur." },
  { term: "Testnet4", definition: "Jaringan uji berbasis proof of work (BIP94) pengganti testnet3." },
  { term: "Anotasi hex", definition: "Pewarnaan dan penjelasan tiap potongan byte transaksi mentah." },
  { term: "Batas debu (dust)", definition: "Nilai minimum output yang dianggap ekonomis; di bawahnya node menolak (P2WPKH 294 sat, P2PKH 546 sat)." },
  { term: "Fee rate", definition: "Fee per vbyte (sat/vB). Fee = fee rate × vsize." },
  { term: "Minimum relay fee", definition: "Fee rate terendah yang diteruskan node: 0,1 sat/vB di Bitcoin Core 30+, 1 sat/vB di versi lama." },
  { term: "Raw transaction", definition: "Transaksi dalam bentuk byte (hex) yang siap disiarkan atau diurai." },
  { term: "Sighash", definition: "Hash ringkasan transaksi yang benar-benar ditandatangani; mengikat input, output, nilai koin, dan locktime." },
  { term: "txid / wtxid", definition: "txid: hash serialisasi tanpa witness. wtxid: hash serialisasi lengkap termasuk witness." },
  { term: "vsize / weight", definition: "weight = 3 × ukuran tanpa witness + ukuran penuh; vsize = ceil(weight/4), dasar perhitungan fee." },
  { term: "Blok proyeksi", definition: "Susunan mempool saat ini menjadi blok-blok masa depan menurut fee rate; batas bawah fee blok itu adalah tarif minimum agar masuk." },
  { term: "Branch-and-Bound (BnB)", definition: "Algoritma pemilihan koin yang mencari kombinasi PAS tanpa kembalian dengan waste terkecil." },
  { term: "CPFP", definition: "Child Pays For Parent: transaksi anak berfee tinggi mendorong induk yang macet masuk blok bersama." },
  { term: "Full-RBF", definition: "Node menerima penggantian transaksi meski transaksi asli tidak memberi sinyal RBF (bawaan Bitcoin Core 28+)." },
  { term: "Mempool (blok proyeksi)", definition: "Antrean transaksi valid; penambang memilih fee rate tertinggi terlebih dahulu." },
  { term: "Nilai efektif", definition: "Nilai koin dikurangi fee untuk membelanjakannya pada fee rate saat ini." },
  { term: "RBF (BIP125)", definition: "Replace-By-Fee: mengganti transaksi di mempool dengan yang membelanjakan koin sama dan fee lebih tinggi." },
  { term: "Waste (coin selection)", definition: "Ukuran pemborosan sebuah pilihan koin: biaya input relatif fee jangka panjang plus biaya kembalian atau kelebihan." },
  { term: "Combiner (PSBT)", definition: "Peran yang menggabungkan beberapa salinan PSBT (tiap penanda tangan punya tanda tangan sendiri) menjadi satu." },
  { term: "ANYONECANPAY", definition: "Penanda sighash yang hanya mengunci input ini sehingga pihak lain boleh menambah input." },
  { term: "BIP143", definition: "Aturan sighash SegWit v0: mengikat nilai koin yang dibelanjakan dan memakai hash antara (hashPrevouts, hashSequence, hashOutputs)." },
  { term: "Coinbase maturity", definition: "Hadiah blok baru bisa dibelanjakan setelah 100 konfirmasi." },
  { term: "Full node", definition: "Node yang memverifikasi sendiri semua blok dan transaksi menurut aturan konsensus." },
  { term: "Jenis sighash", definition: "ALL, NONE, SINGLE (opsional + ANYONECANPAY): menentukan bagian transaksi mana yang terkunci oleh tanda tangan." },
  { term: "Alamat", definition: "Teks yang diturunkan dari kunci publik (lewat hash dan pengodean) untuk menerima dana. Aman dibagikan." },
  { term: "Blok", definition: "Sekumpulan transaksi yang dibungkus bersama header yang memuat hash blok sebelumnya." },
  { term: "Bits (compact)", definition: "Pengodean 4 byte untuk target: 1 byte eksponen dan 3 byte mantisa. target = mantisa × 256^(eksponen−3)." },
  { term: "Difficulty", definition: "Ukuran seberapa sulit menemukan hash di bawah target, relatif terhadap target kesulitan-1." },
  { term: "Header blok", definition: "80 byte: versi, hash blok sebelumnya, Merkle root, waktu, bits, nonce. Hash blok dihitung dari header ini." },
  { term: "Merkle root", definition: "Hash tunggal hasil penggabungan berpasangan seluruh txid dalam blok; ada di header blok." },
  { term: "Merkle proof", definition: "Daftar hash saudara sepanjang jalur ke akar yang membuktikan satu transaksi ada di blok (±log2 n hash)." },
  { term: "Nonce", definition: "Bilangan 32-bit di header yang diubah penambang untuk mencari hash di bawah target." },
  { term: "Target", definition: "Batas atas nilai hash blok yang sah. Makin kecil target, makin sulit menambang." },
  { term: "Blockchain", definition: "Rantai blok yang terikat lewat hash, disimpan dan diperiksa oleh banyak node." },
  { term: "Double spend", definition: "Upaya membelanjakan output yang sama lebih dari sekali. Node menolaknya." },
  { term: "Fee", definition: "Selisih total input dan total output transaksi, yang diambil penambang." },
  { term: "Hash", definition: "Sidik jari digital berukuran tetap dari data. Satu arah dan deterministik. Bitcoin memakai SHA-256." },
  { term: "Konfirmasi", definition: "Jumlah blok yang sudah menimpa blok tempat transaksi berada (termasuk blok itu sendiri)." },
  { term: "Kunci privat", definition: "Angka acak 256-bit yang rahasia; pemegangnya bisa membuat tanda tangan sah." },
  { term: "Kunci publik", definition: "Titik pada kurva eliptik yang dihitung dari kunci privat. Aman dibagikan." },
  { term: "Mempool", definition: "Antrean transaksi valid yang belum masuk blok di sebuah node." },
  { term: "Node", definition: "Komputer yang menjalankan perangkat lunak Bitcoin, menyimpan salinan rantai, dan memeriksa aturan." },
  { term: "Penambang", definition: "Pihak yang menyusun blok dan mengerjakan proof of work agar blok diterima jaringan." },
  { term: "Peer-to-peer", definition: "Jaringan tanpa server pusat; antar-peserta saling bertukar data langsung." },
  { term: "Proof of work", definition: "Bukti bahwa kerja komputasi telah dikeluarkan untuk menemukan hash blok di bawah target tertentu." },
  { term: "Satoshi (sat)", definition: "Satuan terkecil Bitcoin. 1 BTC = 100.000.000 sat." },
  { term: "Tanda tangan digital", definition: "Bukti matematis bahwa pemilik kunci privat menyetujui pesan/transaksi tertentu." },
  { term: "Testnet / signet / regtest", definition: "Jaringan uji dengan koin tak bernilai untuk berlatih. Regtest adalah jaringan lokal pribadi." },
  { term: "UTXO", definition: "Unspent transaction output: “koin” terpisah yang belum dibelanjakan; saldo = jumlah UTXO milik Anda." },
];
