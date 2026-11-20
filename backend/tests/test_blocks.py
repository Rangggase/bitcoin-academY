import httpx
from fastapi.testclient import TestClient

from app.explorer import TTLCache
from app.main import app

# Bentuk mengikuti Esplora GET /blocks (dokumentasi API Esplora); nilai contoh.
def blk(h, **over):
    b = {"id": f"{h:064x}", "height": h, "version": 536870912, "timestamp": 1790000000 + h, "tx_count": 3, "size": 900, "weight": 3000,
         "merkle_root": "ab" * 32, "previousblockhash": f"{h - 1:064x}", "mediantime": 1, "nonce": 12345, "bits": 503543726, "difficulty": 0.001}
    b.update(over)
    return b


def make(payload, status=200):
    def handler(req: httpx.Request) -> httpx.Response:
        assert req.url.path.endswith("/blocks")
        return httpx.Response(status, json=payload)
    app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    app.state.cache = TTLCache(30)
    return TestClient(app)


def teardown_function():
    for k in ("http", "cache"):
        if hasattr(app.state, k):
            delattr(app.state, k)


def test_blok_terbaru_diurutkan_dan_dibersihkan():
    r = make([blk(12), blk(14), blk(13)]).get("/api/blocks/recent?network=signet")
    assert r.status_code == 200
    d = r.json()
    assert [b["height"] for b in d["blocks"]] == [12, 13, 14] and d["tip_height"] == 14
    b = d["blocks"][0]
    assert set(b) == {"hash", "height", "version", "prev_hash", "merkle_root", "time", "bits", "nonce", "tx_count", "size", "weight"}
    assert b["prev_hash"] == f"{11:064x}" and "difficulty" not in b


def test_field_rusak_ditolak_502():
    assert make([blk(5, id="zz")]).get("/api/blocks/recent?network=signet").status_code == 502
    assert make([blk(5, nonce="1")]).get("/api/blocks/recent?network=signet").status_code == 502
    assert make({"bukan": "daftar"}).get("/api/blocks/recent?network=signet").status_code == 502


def test_regtest_dan_mainnet():
    c = make([])
    assert c.get("/api/blocks/recent?network=regtest").status_code == 501
    assert c.get("/api/blocks/recent?network=mainnet").status_code == 400


def test_explorer_error_dipetakan():
    assert make({}, status=404).get("/api/blocks/recent?network=signet").status_code == 404
