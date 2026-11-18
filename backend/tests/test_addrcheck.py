import pytest

from app.addrcheck import AddressError, validate_address

TB = "tb"


def reason(addr, hrp=TB):
    try:
        validate_address(addr, hrp)
    except AddressError as e:
        return e.reason
    return "tidak-error"


@pytest.mark.parametrize("addr,kind", [
    ("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", "p2wpkh"),
    ("TB1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KXPJZSX", "p2wpkh"),  # huruf besar seragam diterima
    ("tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7", "p2wsh"),
    ("tb1pqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesf3hn0c", "p2tr"),
    ("mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8r", "p2pkh"),
    ("2Mww8dCYPUpKHofjgcXcBCEGmniw9CoaiD2", "p2sh"),
])
def test_alamat_valid(addr, kind):
    assert validate_address(addr, TB).kind == kind


def test_normalisasi_bech32_huruf_kecil():
    assert validate_address("TB1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KXPJZSX", TB).address == "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx"


@pytest.mark.parametrize("addr", [
    "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",  # BIP173 (mainnet)
    "bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0",  # BIP350 taproot (mainnet)
    "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", "3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy",
])
def test_mainnet_ditolak(addr):
    assert reason(addr) == "mainnet"


def test_alasan_penolakan_spesifik():
    assert reason("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsy") == "checksum"  # satu huruf diganti
    assert reason("mrCDrCybB6J1vRfbwM5hemdJz73FwDBC8s") == "checksum"
    assert reason("tb1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq47Zagq") == "huruf-campuran"
    assert reason("tb1z0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqglt7rf") == "varian"  # Bech32 untuk v2
    assert reason("") == "format"
    assert reason("../../etc/passwd") == "format"
    assert reason("tb1q" + "q" * 200) == "format"
    assert reason("0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl") == "karakter"


def test_hrp_harus_cocok_jaringan():
    assert reason("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", "bcrt") == "hrp"


def test_vektor_resmi_bip350_tidak_valid():
    for a in ["bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqh2y7hd", "BC1S0XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQ54WELL",
              "bc1pw5dgrnzv", "BC1QR508D6QEJXTDG4Y5R3ZARVARYV98GJ9P", "bc1gmk9yu"]:
        assert reason(a) != "tidak-error"
