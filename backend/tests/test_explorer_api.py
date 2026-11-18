import asyncio
import logging

import httpx
import pytest
from fastapi.testclient import TestClient

from app.explorer import EsploraClient, ExplorerError, TTLCache, address_summary, net_effect
from app.main import app

ADDR = "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx"
OTHER = "tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7"
T1 = "24fa8bece67f2ae9c56572211c186d88cafc24475b7b810ce4913443b90c07b1"

# Bentuk data mengikuti respons Esplora nyata (mempool.space/signet), disederhanakan.
TX_RECEIVE = {
    "txid": T1, "fee": 224,
    "vin": [{"txid": "0b" * 32, "vout": 287, "prevout": {"scriptpubkey_address": "msurcK9QNRDwkpfsvo6mv8C91jwyc4rDP4", "value": 820785}}],
    "vout": [{"scriptpubkey_address": ADDR, "value": 400}, {"scriptpubkey_address": "msurcK9QNRDwkpfsvo6mv8C91jwyc4rDP4", "value": 820161}],
    "status": {"confirmed": True, "block_height": 331369, "block_hash": "00" * 32, "block_time": 1794983511},
}
TX_SPEND = {
    "txid": "bb" * 32, "fee": 100,
    "vin": [{"txid": T1, "vout": 0, "prevout": {"scriptpubkey_address": ADDR, "value": 400}}],
    "vout": [{"scriptpubkey_address": OTHER, "value": 300}],
    "status": {"confirmed": False},
}
UTXOS = [
    {"txid": T1, "vout": 0, "value": 400, "status": {"confirmed": True, "block_height": 331369}},
    {"txid": "cc" * 32, "vout": 1, "value": 9000, "status": {"confirmed": False}},
    {"txid": "dd" * 32, "vout": 0, "value": 1500, "status": {"confirmed": True, "block_height": 331440}},
]
STATS = {"address": ADDR, "chain_stats": {"funded_txo_count": 2, "funded_txo_sum": 1900, "spent_txo_count": 0, "spent_txo_sum": 0, "tx_count": 2},
         "mempool_stats": {"funded_txo_count": 1, "funded_txo_sum": 9000, "spent_txo_count": 1, "spent_txo_sum": 400, "tx_count": 2}}


def handler_factory(calls=None, overrides=None):
    overrides = overrides or {}

    def handler(req: httpx.Request) -> httpx.Response:
        path = req.url.path
        if calls is not None:
            calls.append(path)
        for suffix, resp in overrides.items():
            if path.endswith(suffix):
                return resp() if callable(resp) else resp
        if path.endswith("/blocks/tip/height"):
            return httpx.Response(200, text="331446")
        if path.endswith("/utxo"):
            return httpx.Response(200, json=UTXOS)
        if path.endswith("/txs"):
            return httpx.Response(200, json=[TX_SPEND, TX_RECEIVE])
        if path.endswith(f"/address/{ADDR}"):
            return httpx.Response(200, json=STATS)
        return httpx.Response(404)
    return handler


def make_client(handler, retries=2):
    sleeps = []

    async def fake_sleep(s):
        sleeps.append(s)

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return EsploraClient("https://x.example/api", http, TTLCache(30), retries=retries, sleep=fake_sleep), sleeps


def run(coro):
    return asyncio.run(coro)


def test_net_effect_dan_data_nyata():
    assert net_effect(TX_RECEIVE, ADDR) == 400
    assert net_effect(TX_SPEND, ADDR) == -400
    assert net_effect({"vin": [{"prevout": None}], "vout": [{"scriptpubkey_address": ADDR, "value": 5}]}, ADDR) == 5  # coinbase


def test_ringkasan_alamat():
    c, _ = make_client(handler_factory())
    d = run(address_summary(c, ADDR))
    assert d["tip_height"] == 331446
    assert d["balance"] == {"confirmed": 1900, "unconfirmed": 9000}
    assert [u["value"] for u in d["utxos"]] == [9000, 1500, 400]  # terbesar dulu
    byv = {u["value"]: u for u in d["utxos"]}
    assert byv[400]["confirmations"] == 331446 - 331369 + 1 and byv[9000]["confirmations"] == 0 and byv[1500]["confirmations"] == 7
    assert [h["net"] for h in d["history"]] == [-400, 400]
    assert d["history"][0]["confirmed"] is False and d["history"][1]["confirmations"] == 78
    assert d["stats"]["tx_count"] == 4
    assert d["history_truncated"] is False


def test_cache_mencegah_permintaan_ulang():
    calls = []
    c, _ = make_client(handler_factory(calls))
    run(address_summary(c, ADDR))
    n = len(calls)
    run(address_summary(c, ADDR))
    assert len(calls) == n


def test_retry_429_menghormati_retry_after_lalu_berhasil():
    state = {"n": 0}

    def flaky():
        state["n"] += 1
        return httpx.Response(429, headers={"Retry-After": "3"}) if state["n"] == 1 else httpx.Response(200, text="123")

    c, sleeps = make_client(handler_factory(overrides={"/blocks/tip/height": flaky}))
    assert run(c.tip_height()) == 123
    assert sleeps == [3.0]


def test_429_terus_menerus_menjadi_error_rate_limit():
    c, sleeps = make_client(handler_factory(overrides={"/blocks/tip/height": httpx.Response(429)}))
    with pytest.raises(ExplorerError) as e:
        run(c.tip_height())
    assert e.value.status == 429 and sleeps == [1.0, 2.0]


def test_timeout_dan_kegagalan_koneksi():
    def boom(_):
        raise httpx.ConnectTimeout("lambat")

    c, _ = make_client(boom, retries=1)
    with pytest.raises(ExplorerError) as e:
        run(c.tip_height())
    assert e.value.status == 504

    def down(_):
        raise httpx.ConnectError("mati")

    c2, _ = make_client(down, retries=0)
    with pytest.raises(ExplorerError) as e2:
        run(c2.tip_height())
    assert e2.value.status == 502


def test_respons_aneh_ditolak():
    c, _ = make_client(handler_factory(overrides={"/blocks/tip/height": httpx.Response(200, text="bukan angka")}))
    with pytest.raises(ExplorerError):
        run(c.tip_height())
    c2, _ = make_client(handler_factory(overrides={"/utxo": httpx.Response(200, text="<html>")}))
    with pytest.raises(ExplorerError):
        run(address_summary(c2, ADDR))
    big = httpx.Response(200, content=b"1" * 2_100_000)
    c3, _ = make_client(handler_factory(overrides={"/blocks/tip/height": big}))
    with pytest.raises(ExplorerError):
        run(c3.tip_height())


# ---------- Endpoint HTTP ----------
def api_client(handler):
    app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    app.state.cache = TTLCache(30)
    return TestClient(app)


def test_endpoint_alamat_signet():
    c = api_client(handler_factory())
    r = c.get(f"/api/address/{ADDR}?network=signet")
    assert r.status_code == 200
    j = r.json()
    assert j["network"] == "signet" and j["kind"] == "p2wpkh" and j["balance"]["confirmed"] == 1900
    assert j["explorer_url"] == f"https://mempool.space/signet/address/{ADDR}"


def test_endpoint_menolak_alamat_buruk_sebelum_memanggil_explorer():
    calls = []
    c = api_client(handler_factory(calls))
    for bad in ["bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsy", "abc"]:
        r = c.get(f"/api/address/{bad}")
        assert r.status_code == 400 and r.json()["detail"]
    assert calls == []


def test_endpoint_jaringan_terlarang_dan_regtest():
    c = api_client(handler_factory())
    assert c.get(f"/api/address/{ADDR}?network=mainnet").status_code == 400
    assert c.get(f"/api/address/{ADDR}?network=testnet3").status_code == 400
    assert c.get(f"/api/address/{ADDR}?network=ngawur").status_code == 400
    assert c.get(f"/api/address/{ADDR}?network=regtest").status_code == 501


def test_endpoint_memetakan_error_explorer():
    c = api_client(handler_factory(overrides={"/blocks/tip/height": httpx.Response(429)}))
    assert c.get(f"/api/address/{ADDR}").status_code == 429

    def boom(_):
        raise httpx.ConnectTimeout("x")

    c2 = api_client(boom)
    assert c2.get(f"/api/address/{ADDR}").status_code == 504


def test_alamat_tidak_pernah_masuk_log(caplog):
    c = api_client(handler_factory())
    with caplog.at_level(logging.DEBUG):
        c.get(f"/api/address/{ADDR}")
    assert ADDR not in caplog.text
