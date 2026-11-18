import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.node import NodeError, node_url

BCRT = "bcrt1qw508d6qejxtdg4y5r3zarvary0c5xw7kygt080"
MAIN = "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"
TB = "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx"
GENESIS_TX = ("01000000010000000000000000000000000000000000000000000000000000000000000000ffffffff4d04ffff001d0104455468652054696d65732030332f4a616e2f32303039204368616e63656c6c6f72206f6e206272696e6b206f66207365636f6e64206261696c6f757420666f722062616e6b73ffffffff0100f2052a01000000434104678afdb0fe5548271967f1a67130b7105cd6a828e03909a67962e0ea1f61deb649f6bc3f4cef38c4f35504e51ec112de5c384df7ba0b8d578a4c702b6bf11d5fac00000000")
GENESIS_TXID = "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b"


def fake_node(chain="regtest", calls=None, results=None):
    results = results or {}

    def handler(req: httpx.Request) -> httpx.Response:
        body = json.loads(req.content)
        if calls is not None:
            calls.append((body["method"], body["params"], req.headers.get("authorization")))
        m = body["method"]
        if m == "getblockchaininfo":
            r = {"chain": chain, "blocks": 7, "headers": 7, "bestblockhash": "ab" * 32}
        elif m in results:
            r = results[m]
            if isinstance(r, tuple):
                return httpx.Response(500, json={"result": None, "error": {"code": r[1], "message": r[0]}})
        else:
            return httpx.Response(500, json={"result": None, "error": {"code": -32601, "message": "tak dikenal"}})
        return httpx.Response(200, json={"result": r, "error": None, "id": "academy"})

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.fixture(autouse=True)
def env(monkeypatch):
    monkeypatch.setenv("ACADEMY_NODE_USER", "u")
    monkeypatch.setenv("ACADEMY_NODE_PASS", "rahasia-pw")
    monkeypatch.delenv("ACADEMY_NODE_URL", raising=False)
    monkeypatch.delenv("ACADEMY_NODE_COOKIE", raising=False)
    monkeypatch.delenv("ACADEMY_ALLOW_BROADCAST", raising=False)
    yield
    if hasattr(app.state, "http"):
        del app.state.http


def client(chain="regtest", calls=None, results=None):
    app.state.http = fake_node(chain, calls, results)
    return TestClient(app)


def test_url_harus_loopback(monkeypatch):
    for bad in ("http://192.168.1.5:18443", "http://example.com:18443", "https://127.0.0.1:18443"):
        monkeypatch.setenv("ACADEMY_NODE_URL", bad)
        with pytest.raises(NodeError):
            node_url()
    monkeypatch.setenv("ACADEMY_NODE_URL", "http://localhost:18443")
    assert node_url().startswith("http://localhost")


@pytest.mark.parametrize("chain", ["main", "test", "signet", "testnet4"])
def test_chain_selain_regtest_ditolak_di_semua_rute(chain, monkeypatch):
    monkeypatch.setenv("ACADEMY_ALLOW_BROADCAST", "1")
    c = client(chain)
    assert c.get("/api/node/status").status_code == 403
    assert c.get("/api/node/block/1").status_code == 403
    assert c.get(f"/api/node/utxos/{BCRT}").status_code == 403
    assert c.post("/api/node/mine", json={"address": BCRT, "blocks": 1, "confirm": "SIARKAN"}).status_code == 403
    assert c.post("/api/node/broadcast", json={"hex": GENESIS_TX, "txid": GENESIS_TXID, "confirm": "SIARKAN"}).status_code == 403


def test_status_dan_kredensial_tidak_bocor():
    calls = []
    r = client(calls=calls).get("/api/node/status")
    assert r.status_code == 200 and r.json()["chain"] == "regtest" and r.json()["blocks"] == 7
    assert "rahasia-pw" not in r.text
    assert calls[0][2].startswith("Basic ")


def test_tanpa_kredensial_503(monkeypatch):
    monkeypatch.delenv("ACADEMY_NODE_USER")
    r = client().get("/api/node/status")
    assert r.status_code == 503 and "ACADEMY_NODE_USER" in r.json()["detail"]


def test_node_mati_503():
    def boom(req):
        raise httpx.ConnectError("x")

    app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(boom))
    r = TestClient(app).get("/api/node/status")
    assert r.status_code == 503 and "bitcoind" in r.json()["detail"]


def test_block_header_dan_txid():
    res = {"getblockhash": "cd" * 32, "getblockheader": "00" * 80, "getblock": {"tx": ["11" * 32], "merkleroot": "11" * 32}}
    r = client(results=res).get("/api/node/block/3")
    assert r.status_code == 200 and len(r.json()["header_hex"]) == 160 and r.json()["txids"] == ["11" * 32]
    assert client().get("/api/node/block/-1").status_code == 400


def test_utxos_konversi_satoshi_dan_tolak_non_regtest_alamat():
    res = {"scantxoutset": {"unspents": [{"txid": "aa" * 32, "vout": 1, "amount": 0.0005, "height": 5}, {"txid": "bb" * 32, "vout": 0, "amount": 1.23456789, "height": 6}]}}
    r = client(results=res).get(f"/api/node/utxos/{BCRT}")
    assert r.status_code == 200
    assert [c["value"] for c in r.json()["coins"]] == [50_000, 123_456_789] and r.json()["total"] == 123_506_789
    assert client().get(f"/api/node/utxos/{MAIN}").status_code == 400
    assert client().get(f"/api/node/utxos/{TB}").status_code == 400


def test_tulis_dimatikan_bawaan_dan_butuh_konfirmasi(monkeypatch):
    calls = []
    c = client(calls=calls, results={"generatetoaddress": ["ee" * 32], "sendrawtransaction": GENESIS_TXID})
    assert c.post("/api/node/mine", json={"address": BCRT, "blocks": 1, "confirm": "SIARKAN"}).status_code == 403
    assert c.post("/api/node/broadcast", json={"hex": GENESIS_TX, "txid": GENESIS_TXID, "confirm": "SIARKAN"}).status_code == 403
    assert calls == []
    monkeypatch.setenv("ACADEMY_ALLOW_BROADCAST", "1")
    assert c.post("/api/node/mine", json={"address": BCRT, "blocks": 1, "confirm": "ya"}).status_code == 400
    assert c.post("/api/node/broadcast", json={"hex": GENESIS_TX, "txid": GENESIS_TXID, "confirm": "ya"}).status_code == 400
    assert calls == []


def test_mine_batas_dan_alamat(monkeypatch):
    monkeypatch.setenv("ACADEMY_ALLOW_BROADCAST", "1")
    c = client(results={"generatetoaddress": ["ee" * 32] * 3})
    for n in (0, 201, -4):
        assert c.post("/api/node/mine", json={"address": BCRT, "blocks": n, "confirm": "SIARKAN"}).status_code == 400
    assert c.post("/api/node/mine", json={"address": TB, "blocks": 1, "confirm": "SIARKAN"}).status_code == 400
    r = c.post("/api/node/mine", json={"address": BCRT, "blocks": 3, "confirm": "SIARKAN"})
    assert r.status_code == 200 and r.json()["mined"] == 3


def test_broadcast_txid_harus_cocok(monkeypatch):
    monkeypatch.setenv("ACADEMY_ALLOW_BROADCAST", "1")
    calls = []
    c = client(calls=calls, results={"sendrawtransaction": GENESIS_TXID})
    r = c.post("/api/node/broadcast", json={"hex": GENESIS_TX, "txid": "00" * 32, "confirm": "SIARKAN"})
    assert r.status_code == 400 and not any(m == "sendrawtransaction" for m, *_ in calls)
    r = c.post("/api/node/broadcast", json={"hex": GENESIS_TX, "txid": GENESIS_TXID, "confirm": "SIARKAN"})
    assert r.status_code == 200 and r.json() == {"txid": GENESIS_TXID, "network": "regtest"}


def test_tx_tidak_ditemukan_404():
    res = {"getrawtransaction": ("No such mempool transaction", -5)}
    assert client(results=res).get(f"/api/node/tx/{'aa' * 32}").status_code == 404
    assert client().get("/api/node/tx/xyz").status_code == 400
