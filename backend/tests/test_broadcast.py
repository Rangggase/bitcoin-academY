import logging

import httpx
import pytest
from fastapi.testclient import TestClient

from app.explorer import TTLCache
from app.main import app
from app.txcheck import MAX_TX_BYTES, TxError, explain_reject, parse_hex, parse_tx

# Transaksi coinbase blok genesis (data publik yang dipakai untuk memeriksa perhitungan txid).
GENESIS_TX = ("01000000010000000000000000000000000000000000000000000000000000000000000000ffffffff4d04ffff001d0104455468652054696d65732030332f4a616e2f32303039204368616e63656c6c6f72206f6e206272696e6b206f66207365636f6e64206261696c6f757420666f722062616e6b73ffffffff0100f2052a01000000434104678afdb0fe5548271967f1a67130b7105cd6a828e03909a67962e0ea1f61deb649f6bc3f4cef38c4f35504e51ec112de5c384df7ba0b8d578a4c702b6bf11d5fac00000000")
GENESIS_TXID = "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b"
# Vektor BIP143 (P2WPKH, tanpa tanda tangan) dan transaksi SegWit bertanda tangan (P2WSH).
BIP143_UNSIGNED = ("0100000002fff7f7881a8099afa6940d42d1e7f6362bec38171ea3edf433541db4e4ad969f0000000000eeffffffef51e1b804cc89d182d279655c3aa89e815b1b309fe287d9b2b55d57b90ec68a0100000000ffffffff02202cb206000000001976a9148280b37df378db99f66f85c95a783a76ac7a6d5988ac9093510d000000001976a9143bde42dbee7e4dbe6a21b2d50ce2f0167faa815988ac11000000")
SEGWIT_SIGNED = ("01000000000102fe3dc9208094f3ffd12645477b3dc56f60ec4fa8e6f5d67c565d1c6b9216b36e000000004847304402200af4e47c9b9629dbecc21f73af989bdaa911f7e6f6c2e9394588a3aa68f81e9902204f3fcf6ade7e5abb1295b6774c8e0abd94ae62217367096bc02ee5e435b67da201ffffffff0815cf020f013ed6cf91d29f4202e8a58726b1ac6c79da47c23d1bee0a6925f80000000000ffffffff0100f2052a010000001976a914a30741f8145e5acadf23f751864167f32e0963f788ac000347304402200de66acf4527789bfda55fc5459e214fa6083f936b430a762c629656216805ac0220396f550692cd347171cbc1ef1f51e15282e837bb2b30860dc77c8f78bc8501e503473044022027dc95ad6b740fe5129e7e62a75dd00f291a2aeb1200b84b09d9e3789406b6c002201a9ecd315dd6a0e632ab20bbb98948bc0c6fb204f2c286963bb48517a7058e27034721026dccc749adc2a9d0d89497ac511f760f45c47dc5ed9cf352a58ac706453880aeadab210255a9626aebf5e29c0e6538428ba0d1dcf6ca98ffdf086aa8ced5e0d0215ea465ac00000000")


def test_txid_genesis_dan_parse():
    i = parse_hex(GENESIS_TX)
    assert i.txid == GENESIS_TXID and i.n_in == 1 and i.n_out == 1 and not i.segwit


def test_parse_segwit_ukuran_dan_beda_txid_wtxid():
    i = parse_hex(SEGWIT_SIGNED)
    assert i.segwit and i.n_in == 2 and i.txid != i.wtxid
    assert i.vsize < i.size  # diskon witness
    assert i.weight // 4 <= i.vsize <= i.weight // 4 + 1


def test_parse_tanpa_witness_vsize_sama_dengan_ukuran():
    i = parse_hex(BIP143_UNSIGNED)
    assert not i.segwit and i.vsize == i.size


@pytest.mark.parametrize("bad", ["", "zz", "abc", "00", BIP143_UNSIGNED[:-2], BIP143_UNSIGNED + "00", "0100000000" + "00000000"])
def test_hex_rusak_ditolak(bad):
    with pytest.raises(TxError):
        parse_hex(bad)


def test_terlalu_besar_ditolak():
    with pytest.raises(TxError):
        parse_tx(b"\x00" * (MAX_TX_BYTES + 1))


@pytest.mark.parametrize("msg,rid", [
    ("sendrawtransaction RPC error: {\"code\":-26,\"message\":\"min relay fee not met, 0 < 141\"}", "fee-terlalu-kecil"),
    ("bad-txns-inputs-missingorspent", "input-hilang"),
    ("Missing inputs", "input-hilang"),
    ("dust", "debu"),
    ("mandatory-script-verify-flag-failed (Signature must be zero for failed CHECK(MULTI)SIG operation)", "tanda-tangan-salah"),
    ("txn-already-in-mempool", "sudah-ada"),
    ("txn-mempool-conflict", "bentrok"),
    ("something unknown", "tidak-dikenal"),
])
def test_penolakan_dijelaskan(msg, rid):
    assert explain_reject(msg)[0] == rid


# ---------- Endpoint ----------
def make_client(handler):
    app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    app.state.cache = TTLCache(30)
    return TestClient(app)


def body(**kw):
    d = {"network": "signet", "hex": GENESIS_TX, "txid": GENESIS_TXID, "confirm": "SIARKAN"}
    d.update(kw)
    return d


def ok_handler(calls):
    def h(req: httpx.Request) -> httpx.Response:
        calls.append((req.method, req.url.path, req.content.decode()))
        return httpx.Response(200, text=GENESIS_TXID)
    return h


def test_dimatikan_bawaan(monkeypatch):
    monkeypatch.delenv("ACADEMY_ALLOW_BROADCAST", raising=False)
    calls = []
    c = make_client(ok_handler(calls))
    r = c.post("/api/broadcast", json=body())
    assert r.status_code == 403 and "ACADEMY_ALLOW_BROADCAST" in r.json()["detail"]
    assert calls == []
    assert c.get("/api/config").json()["broadcast_enabled"] is False


@pytest.fixture
def aktif(monkeypatch):
    monkeypatch.setenv("ACADEMY_ALLOW_BROADCAST", "1")


def test_berhasil_hanya_dengan_konfirmasi_dan_txid_cocok(aktif):
    calls = []
    c = make_client(ok_handler(calls))
    r = c.post("/api/broadcast", json=body())
    assert r.status_code == 200
    j = r.json()
    assert j["txid"] == GENESIS_TXID and j["network"] == "signet" and j["explorer_url"].endswith(f"/signet/tx/{GENESIS_TXID}")
    assert calls == [("POST", "/signet/api/tx", GENESIS_TX)]


def test_tanpa_konfirmasi_atau_txid_beda_tidak_menyentuh_jaringan(aktif):
    calls = []
    c = make_client(ok_handler(calls))
    assert c.post("/api/broadcast", json=body(confirm="ya")).status_code == 400
    assert c.post("/api/broadcast", json=body(confirm="siarkan")).status_code == 400
    r = c.post("/api/broadcast", json=body(txid="00" * 32))
    assert r.status_code == 400 and "txid" in r.json()["detail"]
    assert c.post("/api/broadcast", json=body(hex="zz")).status_code == 400
    assert calls == []


def test_jaringan_terlarang_dan_regtest(aktif):
    calls = []
    c = make_client(ok_handler(calls))
    for n in ("mainnet", "testnet3", "ngawur"):
        assert c.post("/api/broadcast", json=body(network=n)).status_code == 400
    assert c.post("/api/broadcast", json=body(network="regtest")).status_code == 501
    assert calls == []


def test_penolakan_node_dijelaskan(aktif):
    def h(req):
        return httpx.Response(400, text="sendrawtransaction RPC error: min relay fee not met")
    c = make_client(h)
    r = c.post("/api/broadcast", json=body())
    assert r.status_code == 422
    d = r.json()["detail"]
    assert d["reason"] == "fee-terlalu-kecil" and "Fee" in d["explanation"] and "min relay fee" in d["node_message"]


def test_rate_limit_dan_timeout(aktif):
    c = make_client(lambda req: httpx.Response(429))
    assert c.post("/api/broadcast", json=body()).status_code == 429

    def boom(req):
        raise httpx.ReadTimeout("x")
    c2 = make_client(boom)
    assert c2.post("/api/broadcast", json=body()).status_code == 504


def test_hex_dan_txid_tidak_masuk_log(aktif, caplog):
    c = make_client(ok_handler([]))
    with caplog.at_level(logging.DEBUG):
        c.post("/api/broadcast", json=body())
    assert GENESIS_TX[:60] not in caplog.text and GENESIS_TXID not in caplog.text


def test_tidak_ada_jalur_penandatanganan():
    paths = " ".join(r.path for r in app.routes)
    assert "sign" not in paths and "key" not in paths
