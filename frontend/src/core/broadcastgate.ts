// Gerbang penyiaran: SEMUA syarat harus terpenuhi sebelum tombol "Siarkan" aktif. Murni dan dites.
// Penyiaran tidak pernah otomatis; selalu butuh konfirmasi eksplisit pengguna (kotak centang + mengetik kata konfirmasi).
export interface GateInput {
  hasResult: boolean; // transaksi sudah disusun dan ditandatangani
  simulatedCoins: boolean; // koin latihan (tidak ada di jaringan)
  backendEnabled: boolean; // pengguna mengaktifkan penyiaran di backend (ACADEMY_ALLOW_BROADCAST=1)
  networkHasExplorer: boolean; // jaringan terpilih bisa disiarkan lewat explorer (bukan regtest)
  belowMinRelay: boolean; // fee rate di bawah minimum relay
  experimentalTamper: boolean; // tanda tangan sengaja dirusak untuk eksperimen
  localSignaturesValid: boolean; // verifikasi lokal lulus
  checked: boolean; // kotak "saya sudah memeriksa"
  typed: string; // kata yang diketik pengguna
  word: string; // kata konfirmasi yang diminta (dari backend)
}

export function broadcastGate(i: GateInput): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!i.hasResult) reasons.push("Susun dan tandatangani transaksi dulu.");
  if (i.simulatedCoins) reasons.push("Koin yang dipakai adalah SIMULASI (tidak ada di jaringan); transaksinya pasti ditolak.");
  if (!i.backendEnabled) reasons.push("Penyiaran dimatikan di backend. Aktifkan sendiri dengan ACADEMY_ALLOW_BROADCAST=1 bila Anda ingin menyiarkan.");
  if (!i.networkHasExplorer) reasons.push("Jaringan ini tidak punya explorer publik; siarkan lewat node lokal.");
  if (i.belowMinRelay) reasons.push("Fee rate di bawah minimum relay (0,1 sat/vB di Bitcoin Core 30+, 1 sat/vB di versi lama); node akan menolak.");
  if (i.experimentalTamper) reasons.push("Transaksi eksperimen (tanda tangan dirusak) tidak boleh disiarkan.");
  if (!i.localSignaturesValid) reasons.push("Verifikasi tanda tangan lokal belum lulus.");
  if (!i.checked) reasons.push("Centang pernyataan bahwa Anda sudah memeriksa jaringan, penerima, jumlah, dan fee.");
  if (i.typed !== i.word) reasons.push(`Ketik kata konfirmasi “${i.word}” persis (huruf besar).`);
  return { allowed: reasons.length === 0, reasons };
}
