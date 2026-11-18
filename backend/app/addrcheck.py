"""Validasi alamat Bitcoin untuk jaringan uji (Base58Check, Bech32, Bech32m). Menolak mainnet.

Dipakai sebelum alamat dikirim ke explorer pihak ketiga: mencegah salah ketik, mainnet, dan injeksi path.
"""
import hashlib
from dataclasses import dataclass

B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
BECH32_CONST, BECH32M_CONST = 1, 0x2BC830A3


class AddressError(ValueError):
    def __init__(self, reason: str, message: str):
        super().__init__(message)
        self.reason = reason


@dataclass(frozen=True)
class AddressInfo:
    address: str  # bentuk normal (Bech32 huruf kecil)
    kind: str  # p2pkh | p2sh | p2wpkh | p2wsh | p2tr


def _dsha(b: bytes) -> bytes:
    return hashlib.sha256(hashlib.sha256(b).digest()).digest()


def _b58check_decode(s: str) -> bytes:
    n = 0
    for ch in s:
        i = B58.find(ch)
        if i < 0:
            raise AddressError("karakter", f"Karakter “{ch}” tidak ada di alfabet Base58.")
        n = n * 58 + i
    body = n.to_bytes((n.bit_length() + 7) // 8, "big") if n else b""
    raw = b"\x00" * (len(s) - len(s.lstrip("1"))) + body
    if len(raw) < 5:
        raise AddressError("panjang", "Terlalu pendek untuk alamat Base58Check.")
    payload, chk = raw[:-4], raw[-4:]
    if _dsha(payload)[:4] != chk:
        raise AddressError("checksum", "Checksum Base58Check salah (kemungkinan salah ketik).")
    return payload


def _polymod(values: list[int]) -> int:
    gen = [0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3]
    chk = 1
    for v in values:
        top = chk >> 25
        chk = (chk & 0x1FFFFFF) << 5 ^ v
        for i in range(5):
            chk ^= gen[i] if (top >> i) & 1 else 0
    return chk


def _convertbits(data: list[int], frm: int, to: int) -> list[int]:
    acc = bits = 0
    out: list[int] = []
    maxv = (1 << to) - 1
    for v in data:
        acc = (acc << frm) | v
        bits += frm
        while bits >= to:
            bits -= to
            out.append((acc >> bits) & maxv)
        acc &= (1 << bits) - 1
    if bits >= frm or ((acc << (to - bits)) & maxv):
        raise AddressError("padding", "Padding Bech32 tidak valid.")
    return out


def _decode_segwit(addr: str) -> tuple[str, int, bytes]:
    if len(addr) > 90:
        raise AddressError("panjang", "Alamat terlalu panjang.")
    if addr != addr.lower() and addr != addr.upper():
        raise AddressError("huruf-campuran", "Huruf besar dan kecil bercampur.")
    a = addr.lower()
    pos = a.rfind("1")
    if pos < 1 or len(a) - pos - 1 < 6:
        raise AddressError("format", "Format Bech32 tidak valid.")
    hrp, rest = a[:pos], a[pos + 1:]
    if any(ord(c) < 33 or ord(c) > 126 for c in hrp):
        raise AddressError("hrp", "Karakter HRP tidak valid.")
    data = []
    for c in rest:
        i = CHARSET.find(c)
        if i < 0:
            raise AddressError("karakter", f"Karakter “{c}” tidak ada di alfabet Bech32.")
        data.append(i)
    chk = _polymod([ord(c) >> 5 for c in hrp] + [0] + [ord(c) & 31 for c in hrp] + data)
    if chk not in (BECH32_CONST, BECH32M_CONST):
        raise AddressError("checksum", "Checksum Bech32 salah (kemungkinan salah ketik).")
    ver = data[0]
    if ver > 16:
        raise AddressError("versi", "Versi witness tidak valid.")
    prog = bytes(_convertbits(data[1:-6], 5, 8))
    if not 2 <= len(prog) <= 40 or (ver == 0 and len(prog) not in (20, 32)):
        raise AddressError("panjang-program", "Panjang program witness tidak valid.")
    if (ver == 0) != (chk == BECH32_CONST):
        raise AddressError("varian", "Varian checksum tidak cocok dengan versi witness (v0 = Bech32, v1+ = Bech32m).")
    return hrp, ver, prog


def validate_address(address: str, hrp: str) -> AddressInfo:
    """Validasi alamat untuk jaringan uji dengan awalan Bech32 `hrp` (tb atau bcrt)."""
    addr = (address or "").strip()
    if not addr or len(addr) > 100 or not addr.isascii() or not addr.isalnum():
        raise AddressError("format", "Alamat kosong atau berisi karakter yang tidak diizinkan.")
    low = addr.lower()
    if low.startswith(("bc1", "tb1", "bcrt1")):
        got, ver, prog = _decode_segwit(addr)
        if got == "bc":
            raise AddressError("mainnet", "Alamat mainnet (bc1…) ditolak: aplikasi ini hanya untuk jaringan uji.")
        if got != hrp:
            raise AddressError("hrp", f"Awalan “{got}” tidak cocok dengan jaringan ini (seharusnya “{hrp}”).")
        kind = {(0, 20): "p2wpkh", (0, 32): "p2wsh", (1, 32): "p2tr"}.get((ver, len(prog)), f"witness-v{ver}")
        return AddressInfo(low, kind)
    payload = _b58check_decode(addr)
    if len(payload) != 21:
        raise AddressError("panjang", "Panjang data alamat Base58 tidak sesuai (harus 21 byte).")
    if payload[0] in (0x00, 0x05):
        raise AddressError("mainnet", "Alamat mainnet (diawali 1 atau 3) ditolak: aplikasi ini hanya untuk jaringan uji.")
    if payload[0] not in (0x6F, 0xC4):
        raise AddressError("versi", "Versi alamat tidak dikenal untuk jaringan uji (seharusnya 0x6f atau 0xc4).")
    return AddressInfo(addr, "p2pkh" if payload[0] == 0x6F else "p2sh")
