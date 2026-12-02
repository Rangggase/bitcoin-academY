"""Tes Modul 4 Mahir: harga emas XAU/USD (NBP lewat Frankfurter v2) untuk korelasi. Tanpa internet (MockTransport).
Bentuk data meniru respons nyata /v2/providers/nbp/rates?base=XAU&quotes=USD (diperiksa 3 Des 2026)."""
import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.prices import DAY, PriceSourceError, fetch_gold, normalize_frankfurter
from app.pricestore import PriceStore

NOW = 1_796_256_000  # 3 Des 2026 00:00 UTC
D1 = NOW - DAY
GOLD = [{"date": "2013-01-02", "base": "XAU", "quote": "USD", "rate": 1687.68},
        {"date": "2026-12-01", "base": "XAU", "quote": "USD", "rate": 3673.78},
        {"date": "2026-12-02", "base": "XAU", "quote": "USD", "rate": 3643.04}]


async def _nosleep(_s):
    return None


def handler(calls, nbp=None, blend=None):
    def h(req: httpx.Request) -> httpx.Response:
        u = str(req.url)
        calls.append(u)
        if "/providers/nbp/" in u:
            return nbp or httpx.Response(200, json=GOLD)
        if "/v2/rates" in u:
            return blend or httpx.Response(200, json=GOLD[1:])
        return httpx.Response(404)
    return h


def ac(h):
    return httpx.AsyncClient(transport=httpx.MockTransport(h))


def test_normalisasi_pasangan_emas():
    assert normalize_frankfurter(GOLD, "XAU", "USD", "nbp")[-1] == [D1, 3643.04]
    with pytest.raises(PriceSourceError) as e:
        normalize_frankfurter(GOLD, "USD", "IDR")  # pasangan berbeda ditolak
    assert e.value.source == "ecb"
    with pytest.raises(PriceSourceError):
        normalize_frankfurter([{**GOLD[0], "rate": 0}], "XAU", "USD", "nbp")


def test_nbp_lalu_cadangan_campuran():
    calls = []
    r = asyncio.run(fetch_gold("max", ac(handler(calls)), now=NOW, sleep=_nosleep))
    assert (r["source"], r["pair"], r["fallback_used"], len(r["points"])) == ("nbp", "XAU/USD", False, 3)
    assert "nbp" in calls[0] and "base=XAU" in calls[0] and "from=2013-01-01" in calls[0]
    r2 = asyncio.run(fetch_gold("1y", ac(handler([], nbp=httpx.Response(503))), now=NOW, sleep=_nosleep))
    assert r2["source"] == "frankfurter-blend" and r2["fallback_used"] and "CADANGAN" in r2["resolution_note"]
    assert [p[0] for p in r2["points"]] == [D1 - DAY, D1]
    with pytest.raises(PriceSourceError) as e:
        asyncio.run(fetch_gold("max", ac(handler([], nbp=httpx.Response(503), blend=httpx.Response(200, json=[]))), now=NOW, sleep=_nosleep))
    assert "Semua sumber harga emas gagal" in e.value.message


def test_endpoint_emas_disimpan_dicache_lalu_basi(tmp_path):
    state = {"down": False}
    calls = []
    ok = handler(calls)

    def h(req):
        return httpx.Response(503) if state["down"] else ok(req)
    app.state.http = ac(h)
    app.state.price_sleep = _nosleep
    for k in ("price_cache", "price_locks"):
        if hasattr(app.state, k):
            delattr(app.state, k)
    app.state.price_store = PriceStore(tmp_path / "emas.sqlite")
    c = TestClient(app)
    r = c.get("/api/market/gold?range=max").json()
    assert r["pair"] == "XAU/USD" and r["unit"] == "USD per troy ounce" and r["cached"] is False and "full_points" not in r
    assert c.get("/api/market/gold?range=max").json()["cached"] is True and len(calls) == 1
    st = c.get("/api/price/pipeline").json()
    assert any(x["kind"] == "xau_usd" and x["source"] == "nbp" and x["rows"] == 3 for x in st["db"]["series"])
    assert st["ttl"]["gold"] == 6 * 3600
    state["down"] = True
    s = c.get("/api/market/gold?range=3y").json()  # kunci cache lain → sumber gagal → SQLite
    assert s["stale"] is True and s["source"] == "nbp" and s["pair"] == "XAU/USD" and len(s["points"]) == 2
    assert c.get("/api/market/gold?range=2y").status_code == 400
