import logging

import httpx
from fastapi.testclient import TestClient

from app.explorer import TTLCache
from app.main import app

T1 = "24fa8bece67f2ae9c56572211c186d88cafc24475b7b810ce4913443b90c07b1"

# Bentuk data mengikuti respons nyata mempool.space (signet), disederhanakan.
RECOMMENDED = {"fastestFee": 3, "halfHourFee": 2, "hourFee": 1, "economyFee": 1, "minimumFee": 1}
MEMPOOL_BLOCKS = [
    {"blockSize": 130703, "blockVSize": 74186.5, "nTx": 238, "totalFees": 245577, "medianFee": 1, "feeRange": [0.6, 0.6, 1.0, 2.0, 4, 9.0, 15.97]},
    {"blockSize": 5000, "blockVSize": 3000, "nTx": 10, "totalFees": 900, "medianFee": 0.3, "feeRange": [0.1, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]},
]
ESTIMATES = {"1": 3.0, "2": 2.5, "3": 2.0, "6": 1.0, "144": 0.1, "504": 0.1}
TX = {
    "txid": T1, "version": 2, "locktime": 0, "size": 223, "weight": 892, "fee": 224,
    "vin": [{"txid": "0b" * 32, "vout": 287, "sequence": 4294967295, "prevout": {"value": 820785}}],
    "vout": [{"scriptpubkey_address": "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", "value": 400, "scriptpubkey_type": "v0_p2wpkh"}],
    "status": {"confirmed": True, "block_height": 331369, "block_time": 1794983511},
}


def make(handler):
    app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    app.state.cache = TTLCache(30)
    return TestClient(app)


def handler_factory(over=None):
    over = over or {}

    def h(req: httpx.Request) -> httpx.Response:
        p = req.url.path
        for suf, resp in over.items():
            if p.endswith(suf):
                return resp() if callable(resp) else resp
        if p.endswith("/v1/fees/recommended"):
            return httpx.Response(200, json=RECOMMENDED)
        if p.endswith("/v1/fees/mempool-blocks"):
            return httpx.Response(200, json=MEMPOOL_BLOCKS)
        if p.endswith("/fee-estimates"):
            return httpx.Response(200, json=ESTIMATES)
        if p.endswith("/blocks/tip/height"):
            return httpx.Response(200, text="331446")
        if p.endswith(f"/tx/{T1}"):
            return httpx.Response(200, json=TX)
        if p.endswith(f"/v1/cpfp/{T1}"):
            return httpx.Response(200, json={"ancestors": [], "descendants": [{"txid": "cc" * 32}], "effectiveFeePerVsize": 1.0})
        return httpx.Response(404, text="Transaction not found")
    return h


def test_fees_normal():
    j = make(handler_factory()).get("/api/fees?network=signet").json()
    assert j["recommended"] == {"fastest": 3.0, "half_hour": 2.0, "hour": 1.0, "economy": 1.0, "minimum": 1.0}
    assert len(j["mempool_blocks"]) == 2
    b = j["mempool_blocks"][0]
    assert b["n_tx"] == 238 and b["fee_min"] == 0.6 and b["fee_max"] == 15.97 and len(b["fee_range"]) == 7
    assert j["estimates_by_target"]["1"] == 3.0 and j["network"] == "signet"


def test_fees_cadangan_fee_estimates_bila_api_mempool_tidak_ada():
    h = handler_factory({"/v1/fees/recommended": httpx.Response(404), "/v1/fees/mempool-blocks": httpx.Response(404)})
    j = make(h).get("/api/fees").json()
    assert j["recommended_source"] == "fee-estimates"
    assert j["recommended"]["fastest"] == 3.0 and j["recommended"]["economy"] == 0.1 and j["mempool_blocks"] == []


def test_fees_tanpa_data_apa_pun_menjadi_error():
    h = handler_factory({"/v1/fees/recommended": httpx.Response(404), "/fee-estimates": httpx.Response(404)})
    assert make(h).get("/api/fees").status_code == 502


def test_fees_jaringan_dan_rate_limit():
    c = make(handler_factory())
    assert c.get("/api/fees?network=mainnet").status_code == 400
    assert c.get("/api/fees?network=regtest").status_code == 501
    c2 = make(handler_factory({"/v1/fees/recommended": httpx.Response(429)}))
    assert c2.get("/api/fees").status_code == 429


def test_tx_terkonfirmasi_dengan_konfirmasi_dan_ukuran():
    j = make(handler_factory()).get(f"/api/tx/{T1}?network=signet").json()
    assert j["confirmed"] is True and j["confirmations"] == 331446 - 331369 + 1
    assert j["vsize"] == 223 and j["weight"] == 892 and j["fee"] == 224 and abs(j["fee_rate"] - 224 / 223) < 1e-9
    assert j["rbf_signaled"] is False and j["n_in"] == 1 and j["inputs"][0]["value"] == 820785
    assert j["package"] == {"ancestors": 0, "descendants": 1, "effective_fee_per_vsize": 1.0}
    assert j["explorer_url"].endswith(f"/signet/tx/{T1}")


def test_tx_mempool_dan_sinyal_rbf():
    tx = dict(TX, status={"confirmed": False})
    tx["vin"] = [dict(TX["vin"][0], sequence=0xFFFFFFFD)]
    h = handler_factory({f"/tx/{T1}": httpx.Response(200, json=tx)})
    j = make(h).get(f"/api/tx/{T1}").json()
    assert j["confirmed"] is False and j["confirmations"] == 0 and j["rbf_signaled"] is True


def test_tx_tidak_ditemukan_dan_input_buruk():
    c = make(handler_factory())
    r = c.get("/api/tx/" + "ab" * 32)
    assert r.status_code == 404 and "tidak ditemukan" in r.json()["detail"].lower()
    for bad in ["xyz", "ab" * 31, "AB" * 33, "../etc/passwd"]:
        assert c.get(f"/api/tx/{bad}").status_code in (400, 404)
    assert c.get("/api/tx/" + "zz" * 32).status_code == 400
    assert c.get(f"/api/tx/{T1}?network=testnet3").status_code == 400


def test_cpfp_opsional_tidak_menggagalkan_status():
    h = handler_factory({f"/v1/cpfp/{T1}": httpx.Response(404)})
    j = make(h).get(f"/api/tx/{T1}").json()
    assert j["package"] is None and j["confirmed"] is True


def test_txid_tidak_masuk_log(caplog):
    c = make(handler_factory())
    with caplog.at_level(logging.DEBUG):
        c.get(f"/api/tx/{T1}")
    assert T1 not in caplog.text
