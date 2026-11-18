"""Pemeriksaan transaksi mentah sebelum disiarkan, dan penjelasan penolakan node dalam bahasa Indonesia.

Backend TIDAK menandatangani apa pun dan tidak pernah melihat kunci. Ia hanya memeriksa bentuk hex yang sudah ditandatangani di browser.
"""
import hashlib
import re
from dataclasses import dataclass

MAX_TX_BYTES = 100_000  # batas standar relay: bobot 400.000 WU (~100 kvB); lebih besar tidak akan diterima node


class TxError(ValueError):
    pass


@dataclass(frozen=True)
class TxInfo:
    txid: str
    wtxid: str
    size: int
    vsize: int
    weight: int
    n_in: int
    n_out: int
    segwit: bool


def _dsha(b: bytes) -> bytes:
    return hashlib.sha256(hashlib.sha256(b).digest()).digest()


class _Reader:
    def __init__(self, b: bytes):
        self.b, self.p = b, 0

    def take(self, n: int) -> bytes:
        if n < 0 or self.p + n > len(self.b):
            raise TxError("Transaksi terpotong atau rusak.")
        out = self.b[self.p:self.p + n]
        self.p += n
        return out

    def varint(self) -> int:
        f = self.take(1)[0]
        if f < 0xFD:
            return f
        return int.from_bytes(self.take({0xFD: 2, 0xFE: 4, 0xFF: 8}[f]), "little")


def parse_tx(raw: bytes) -> TxInfo:
    if len(raw) > MAX_TX_BYTES:
        raise TxError(f"Transaksi {len(raw)} byte melebihi batas standar {MAX_TX_BYTES} byte.")
    r = _Reader(raw)
    version = r.take(4)
    segwit = False
    n_in = r.varint()
    if n_in == 0:
        if r.take(1) != b"\x01":
            raise TxError("Transaksi tanpa input.")
        segwit = True
        n_in = r.varint()
    if n_in == 0 or n_in > 10_000:
        raise TxError("Jumlah input tidak valid.")
    base = [version]
    ins = []
    for _ in range(n_in):
        outpoint = r.take(36)
        sl = r.varint()
        script = r.take(sl)
        seq = r.take(4)
        ins.append(outpoint + _vi(sl) + script + seq)
    n_out = r.varint()
    if n_out == 0 or n_out > 10_000:
        raise TxError("Jumlah output tidak valid.")
    outs = []
    for _ in range(n_out):
        val = r.take(8)
        sl = r.varint()
        outs.append(val + _vi(sl) + r.take(sl))
    if segwit:
        for _ in range(n_in):
            for _ in range(r.varint()):
                r.take(r.varint())
    locktime = r.take(4)
    if r.p != len(raw):
        raise TxError("Ada byte sisa setelah transaksi.")
    stripped = version + _vi(n_in) + b"".join(ins) + _vi(n_out) + b"".join(outs) + locktime
    base_size, total = len(stripped), len(raw)
    weight = base_size * 3 + total
    return TxInfo(
        txid=_dsha(stripped)[::-1].hex(), wtxid=_dsha(raw)[::-1].hex(), size=total, vsize=-(-weight // 4), weight=weight,
        n_in=n_in, n_out=n_out, segwit=segwit,
    )


def _vi(n: int) -> bytes:
    if n < 0xFD:
        return bytes([n])
    if n <= 0xFFFF:
        return b"\xfd" + n.to_bytes(2, "little")
    if n <= 0xFFFFFFFF:
        return b"\xfe" + n.to_bytes(4, "little")
    return b"\xff" + n.to_bytes(8, "little")


HEX_RE = re.compile(r"^[0-9a-f]+$")


def parse_hex(text: str) -> TxInfo:
    t = (text or "").strip().lower()
    if not t or len(t) % 2 or len(t) > MAX_TX_BYTES * 2 or not HEX_RE.match(t):
        raise TxError("Hex transaksi tidak valid (harus heksadesimal genap, tidak kosong, dan tidak terlalu besar).")
    return parse_tx(bytes.fromhex(t))


# (potongan teks penolakan dari node/explorer, id, penjelasan Indonesia)
_REJECTS = [
    ("min relay fee not met", "fee-terlalu-kecil", "Fee terlalu kecil: node menolak transaksi di bawah fee minimum relay (0,1 sat/vbyte di Bitcoin Core 30 ke atas; 1 sat/vbyte di versi lama atau yang disetel manual). Naikkan fee rate."),
    ("mempool min fee not met", "fee-terlalu-kecil", "Fee lebih rendah daripada batas terendah mempool saat ini (mempool sedang penuh). Naikkan fee rate."),
    ("insufficient fee", "fee-terlalu-kecil", "Fee tidak cukup (untuk transaksi pengganti, fee harus lebih tinggi dari yang diganti). Naikkan fee."),
    ("bad-txns-inputs-missingorspent", "input-hilang", "Input tidak ditemukan atau sudah dibelanjakan. Biasanya karena jaringan salah (signet vs testnet4), koin belum ada, atau sudah dipakai."),
    ("missing inputs", "input-hilang", "Input tidak ditemukan atau sudah dibelanjakan. Periksa jaringan dan pastikan koin memang ada dan belum terpakai."),
    ("bad-txns-in-belowout", "output-melebihi-input", "Total output lebih besar daripada total input."),
    ("dust", "debu", "Ada output di bawah batas debu (tidak ekonomis dibelanjakan). Naikkan jumlahnya atau gabungkan ke fee."),
    ("mandatory-script-verify-flag-failed", "tanda-tangan-salah", "Skrip/tanda tangan tidak valid: tanda tangan tidak cocok dengan transaksi atau kunci. Periksa kunci dan nilai input yang ditandatangani."),
    ("non-mandatory-script-verify-flag", "tanda-tangan-tidak-standar", "Skrip tidak memenuhi aturan standar relay (mis. bentuk tanda tangan)."),
    ("txn-already-in-mempool", "sudah-ada", "Transaksi yang sama sudah ada di mempool."),
    ("already known", "sudah-ada", "Transaksi ini sudah dikenal node."),
    ("txn-already-known", "sudah-ada", "Transaksi ini sudah dikonfirmasi di blockchain."),
    ("txn-mempool-conflict", "bentrok", "Bertabrakan dengan transaksi lain yang membelanjakan koin yang sama (double spend atau penggantian RBF)."),
    ("non-final", "belum-final", "Transaksi belum final (locktime belum tercapai)."),
    ("too-long-mempool-chain", "rantai-panjang", "Rantai transaksi belum terkonfirmasi terlalu panjang. Tunggu konfirmasi."),
    ("bad-txns-oversize", "terlalu-besar", "Transaksi terlalu besar."),
    ("tx-size", "terlalu-besar", "Transaksi terlalu besar atau terlalu kecil untuk standar relay."),
    ("scriptpubkey", "skrip-tidak-standar", "Jenis skrip output tidak standar sehingga tidak diteruskan node."),
]


def explain_reject(message: str) -> tuple[str, str]:
    """Kembalikan (id, penjelasan) untuk teks penolakan node. Teks asli tetap dikirim terpisah ke UI."""
    m = (message or "").lower()
    for needle, rid, text in _REJECTS:
        if needle in m:
            return rid, text
    return "tidak-dikenal", "Node menolak transaksi dengan alasan yang belum kami kenali. Baca teks asli di bawah."
