// Capstone "Perjalanan Sebuah Koin": fakta PUBLIK dari tiap langkah dan ringkasan yang bisa dibandingkan dengan penjelasan
// pengguna. Tidak ada rahasia di sini: hanya alamat, jumlah, txid, dan data blok. Murni dan dites.

export const CONCEPTS = [
  { id: "entropi", label: "Entropi", hint: "128 bit acak dari CSPRNG browser; ditambah checksum lalu dibagi per 11 bit menjadi 12 kata (BIP39)." },
  { id: "mnemonic-ke-benih", label: "Kata → benih 64 byte", hint: "PBKDF2-HMAC-SHA512, 2.048 iterasi, salt “mnemonic” + passphrase." },
  { id: "kunci", label: "Kunci privat dan publik", hint: "Turunan BIP32 di jalur BIP84 m/84'/1'/0'/0/0; kunci publik = k·G di secp256k1." },
  { id: "alamat", label: "Alamat", hint: "HASH160(kunci publik) dikodekan Bech32 dengan awalan jaringan uji (tb1q…)." },
  { id: "utxo", label: "UTXO", hint: "Faucet membuat output baru untuk alamat Anda; saldo = jumlah UTXO, bukan angka di akun." },
  { id: "transaksi", label: "Transaksi", hint: "Input menunjuk UTXO, output membuat UTXO baru, fee = input − output; tanda tangan atas sighash BIP143." },
  { id: "mempool", label: "Penyiaran dan mempool", hint: "Node memeriksa aturan lalu menyebarkan transaksi; menunggu di mempool sampai ditambang." },
  { id: "konfirmasi", label: "Konfirmasi blok", hint: "Blok berisi transaksi Anda memenuhi proof of work; cabang Merkle membuktikan transaksi ada di blok itu." },
] as const;
export type ConceptId = (typeof CONCEPTS)[number]["id"];

export interface JourneyFacts {
  network?: string;
  address?: string;
  path?: string;
  coin?: { txid: string; vout: number; value: number; confirmations: number };
  tx?: { txid: string; wtxid: string; inputs: number; inputTotal: number; pay: number; payTo: string; change: number; fee: number; feeRate: number; vsize: number; weight: number };
  sentTxid?: string;
  status?: { confirmed: boolean; confirmations: number; blockHeight: number | null };
  proof?: { blockHash: string; blockHeight: number; pos: number; branch: number; zeroBits: number; hashOk: boolean; powOk: boolean; rootOk: boolean };
}

const HEX64 = /^[0-9a-f]{64}$/;
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isStr = (x: unknown, max = 120): x is string => typeof x === "string" && x.length <= max;

/** Hanya ambil field yang dikenal dan bertipe benar (data dari localStorage bisa rusak). */
export function sanitizeFacts(v: unknown): JourneyFacts {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, any>;
  const f: JourneyFacts = {};
  if (isStr(o.network, 20)) f.network = o.network;
  if (isStr(o.address, 100) && /^(tb1|bcrt1)[02-9ac-hj-np-z]+$/.test(o.address)) f.address = o.address;
  if (isStr(o.path, 40) && /^m(\/\d+'?)+$/.test(o.path)) f.path = o.path;
  const c = o.coin;
  if (c && HEX64.test(c.txid) && isNum(c.vout) && isNum(c.value) && isNum(c.confirmations)) f.coin = { txid: c.txid, vout: c.vout, value: c.value, confirmations: c.confirmations };
  const t = o.tx;
  if (t && HEX64.test(t.txid) && HEX64.test(t.wtxid) && ["inputs", "inputTotal", "pay", "change", "fee", "feeRate", "vsize", "weight"].every((k) => isNum(t[k])) && isStr(t.payTo, 100))
    f.tx = { txid: t.txid, wtxid: t.wtxid, inputs: t.inputs, inputTotal: t.inputTotal, pay: t.pay, payTo: t.payTo, change: t.change, fee: t.fee, feeRate: t.feeRate, vsize: t.vsize, weight: t.weight };
  if (isStr(o.sentTxid) && HEX64.test(o.sentTxid)) f.sentTxid = o.sentTxid;
  const s = o.status;
  if (s && typeof s.confirmed === "boolean" && isNum(s.confirmations) && (s.blockHeight === null || isNum(s.blockHeight))) f.status = { confirmed: s.confirmed, confirmations: s.confirmations, blockHeight: s.blockHeight };
  const p = o.proof;
  if (p && HEX64.test(p.blockHash) && ["blockHeight", "pos", "branch", "zeroBits"].every((k) => isNum(p[k])) && ["hashOk", "powOk", "rootOk"].every((k) => typeof p[k] === "boolean"))
    f.proof = { blockHash: p.blockHash, blockHeight: p.blockHeight, pos: p.pos, branch: p.branch, zeroBits: p.zeroBits, hashOk: p.hashOk, powOk: p.powOk, rootOk: p.rootOk };
  return f;
}

/** Penjaga: fakta yang akan disimpan/ditampilkan tidak boleh memuat nilai rahasia apa pun (≥ 8 karakter). */
export function assertPublicFacts(f: JourneyFacts, secrets: string[]): void {
  const j = JSON.stringify(f);
  for (const s of secrets) if (s && s.length >= 8 && j.includes(s)) throw new Error("Nilai rahasia tidak boleh masuk ringkasan perjalanan.");
}

const sat = (n: number) => `${new Intl.NumberFormat("id-ID").format(n)} sat`;
const short = (x: string) => `${x.slice(0, 10)}…${x.slice(-6)}`;

export interface SummaryStep { concept: ConceptId; title: string; text: string; done: boolean }

/** Ringkasan aplikasi, memakai angka perjalanan Anda sendiri. Langkah yang belum terjadi ditandai, bukan dikarang. */
export function journeySummary(f: JourneyFacts): SummaryStep[] {
  const net = f.network ?? "jaringan uji";
  const txid = f.tx?.txid ?? f.sentTxid;
  return [
    { concept: "entropi", title: "Entropi", done: !!f.address,
      text: f.address ? "Browser mengambil 128 bit acak (CSPRNG), menambah 4 bit checksum SHA-256, lalu membaginya menjadi 12 kelompok 11 bit = 12 kata." : "Belum dibuat di perjalanan ini." },
    { concept: "mnemonic-ke-benih", title: "Kata → benih", done: !!f.address,
      text: f.address ? "12 kata diubah menjadi benih 64 byte dengan PBKDF2-HMAC-SHA512 (2.048 iterasi). Benih yang sama selalu memberi kunci yang sama." : "Belum dibuat." },
    { concept: "kunci", title: "Kunci", done: !!f.address,
      text: f.address ? `Dari benih diturunkan kunci di jalur ${f.path ?? "m/84'/1'/0'/0/0"} (BIP32/BIP84). Kunci publik = kunci privat × G di kurva secp256k1.` : "Belum dibuat." },
    { concept: "alamat", title: "Alamat", done: !!f.address,
      text: f.address ? `HASH160(kunci publik) dikodekan Bech32 menjadi ${f.address} di ${net}. Alamat ini publik; kunci privatnya tidak pernah meninggalkan browser.` : "Belum dibuat." },
    { concept: "utxo", title: "UTXO dari faucet", done: !!f.coin,
      text: f.coin ? `Faucet membuat output ${short(f.coin.txid)}:${f.coin.vout} senilai ${sat(f.coin.value)} untuk alamat Anda (${f.coin.confirmations} konfirmasi saat diperiksa). Itulah “saldo” Anda: koin yang belum dibelanjakan.` : "Belum ada koin dari faucet." },
    { concept: "transaksi", title: "Transaksi", done: !!f.tx,
      text: f.tx ? `Transaksi ${short(f.tx.txid)} memakai ${f.tx.inputs} input (${sat(f.tx.inputTotal)}), membayar ${sat(f.tx.pay)} ke ${f.tx.payTo}, kembalian ${sat(f.tx.change)}, fee ${sat(f.tx.fee)} = ${f.tx.feeRate.toFixed(2).replace(".", ",")} sat/vB × ${f.tx.vsize} vB (${f.tx.weight} WU). Input − output = fee. Tiap input ditandatangani atas sighash BIP143.` : "Belum disusun." },
    { concept: "mempool", title: "Penyiaran", done: !!f.sentTxid,
      text: f.sentTxid ? `Anda sendiri menyiarkan ${short(f.sentTxid)} setelah konfirmasi eksplisit. Node memeriksa aturan konsensus dan kebijakan, lalu meneruskannya; transaksi menunggu di mempool.` : txid ? "Disusun, tetapi belum disiarkan." : "Belum disiarkan." },
    { concept: "konfirmasi", title: "Konfirmasi dan bukti blok", done: !!f.proof?.rootOk && !!f.proof.hashOk && !!f.proof.powOk,
      text: f.proof
        ? `Transaksi masuk blok ${new Intl.NumberFormat("id-ID").format(f.proof.blockHeight)} (${short(f.proof.blockHash)}), posisi ${f.proof.pos}. Browser menghitung ulang hash header (${f.proof.hashOk ? "cocok" : "TIDAK cocok"}), proof of work (${f.proof.zeroBits} bit nol di depan, ${f.proof.powOk ? "≤ target" : "GAGAL"}), dan akar Merkle dari ${f.proof.branch} hash cabang (${f.proof.rootOk ? "cocok" : "TIDAK cocok"}).${f.status ? ` Saat diperiksa: ${f.status.confirmations} konfirmasi.` : ""}`
        : f.status ? (f.status.confirmed ? `Terkonfirmasi (${f.status.confirmations} konfirmasi); bukti blok belum diperiksa.` : "Masih di mempool (0 konfirmasi).") : "Belum terkonfirmasi." },
  ];
}

/** Capstone selesai bila transaksi sendiri terbukti ada di blok yang sah, penjelasan ditulis, dan semua konsep dicentang. */
export function capstoneDone(f: JourneyFacts, explanation: string, concepts: Record<string, boolean>): { done: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!f.sentTxid) missing.push("Siarkan transaksi Anda sendiri.");
  if (!(f.proof && f.proof.hashOk && f.proof.powOk && f.proof.rootOk)) missing.push("Verifikasi bukti blok untuk transaksi Anda.");
  if (explanation.trim().length < 200) missing.push("Tulis penjelasan dengan kata-kata Anda sendiri (minimal 200 karakter).");
  const left = CONCEPTS.filter((c) => !concepts[c.id]);
  if (left.length) missing.push(`Centang konsep yang sudah Anda jelaskan: ${left.map((c) => c.label).join(", ")}.`);
  return { done: missing.length === 0, missing };
}
