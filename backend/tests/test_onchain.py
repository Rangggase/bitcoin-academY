"""Tes Modul 4 Expert: statistik penambangan publik (hashrate, difficulty, fee blok) dari mempool.space. Tanpa internet (MockTransport).
Bentuk data meniru respons nyata /api/v1/mining/hashrate/all dan /api/v1/mining/blocks/fees/all (diperiksa 3 Des 2026)."""
import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.onchain import fetch_onchain, normalize_fees, normalize_hashrate, router
from app.prices import DAY, PriceSourceError
from app.pricestore import PriceStore

NOW = 1_796_256_000  # 3 Des 2026 00:00 UTC
D1 = NOW - DAY
HASH = {"hashrates": [{"timestamp": 1231006505, "avgHashrate": 9273.3}, {"timestamp": 1231092905, "avgHashrate": 0},
                      {"timestamp": D1 - DAY, "avgHashrate": 9.8e20}, {"timestamp": D1, "avgHashrate": 1.0126e21}],
        "difficulty": [{"time": 1231006505, "height": 0, "difficulty": 1, "adjustment": 0},
                       {"time": 1794632570, "height": 975744, "difficulty": 134823837323272.7, "adjustment": 0.908733},
                       {"time": 1795756640, "height": 977760, "difficulty": 145088938867954.3, "adjustment": 1.07614}],
        "currentHashrate": 970349966507037200000, "currentDifficulty": 145088938867954.3}
FEES = [{"avgHeight": 0, "timestamp": 1231006505, "avgFees": 0, "USD": 0.08584},
        {"avgHeight": 978326, "timestamp": D1 - DAY + 42891, "avgFees": 2534436, "USD": 60980},
        {"avgHeight": 978458, "timestamp": D1 + 36901, "avgFees": 2205107, "USD": 59850}]


async def _nosleep(_s):
    return None


def handler(calls, hash_all=None, fees_all=None, down=False):
    def h(req: httpx.Request) -> httpx.Response:
        u = str(req.url)
        calls.append(u)
        if down:
            return httpx.Response(503)
        if u.endswith("/hashrate/all"):
            return hash_all or httpx.Response(200, json=HASH)
        if u.endswith("/hashrate/3y"):
            return httpx.Response(200, json={**HASH, "hashrates": HASH["hashrates"][2:]})
        if u.endswith("/blocks/fees/all"):
            return fees_all or httpx.Response(200, json=FEES)
        if u.endswith("/blocks/fees/3y"):
            return httpx.Response(200, json=FEES[1:])
        return httpx.Response(404)
    return h


def ac(h):
    return httpx.AsyncClient(transport=httpx.MockTransport(h))


def test_normalisasi_hashrate_dan_fee():
    hr, adj, cur = normalize_hashrate(HASH)
    assert hr[0][1] == 9273.3 and len(hr) == 3  # hari dengan hashrate 0 dibuang
    assert hr[-1] == [D1, 1.0126e21]
    assert adj[-1] == [1795756640, 977760, 145088938867954.3, 1.07614]
    # hashrate ≈ difficulty × 2^32 / 600: konsisten dengan estimasi (selisih karena estimasi dari waktu blok)
    assert abs(adj[-1][2] * 2**32 / 600 / cur["hashrate"] - 1) < 0.1
    assert normalize_fees(FEES) == [[D1 - DAY, 978326.0, 2534436.0], [D1, 978458.0, 2205107.0]]
    with pytest.raises(PriceSourceError):
        normalize_hashrate({**HASH, "difficulty": list(reversed(HASH["difficulty"]))})
    with pytest.raises(PriceSourceError):
        normalize_fees([{"avgHeight": 1, "timestamp": 1}])


def test_sumber_utama_lalu_cadangan_3_tahun():
    calls = []
    r = asyncio.run(fetch_onchain(ac(handler(calls)), now=NOW, sleep=_nosleep))
    assert (r["fallback_used"], r["truncated"], r["network"], len(calls)) == (False, False, "mainnet (baca-saja)", 2)
    assert r["units"]["hashrate"] == "H/s" and r["current"]["difficulty"] == 145088938867954.3
    r2 = asyncio.run(fetch_onchain(ac(handler([], hash_all=httpx.Response(429))), now=NOW, sleep=_nosleep))
    assert r2["fallback_used"] and r2["truncated"] and len(r2["hashrate"]) == 2
    with pytest.raises(PriceSourceError) as e:
        asyncio.run(fetch_onchain(ac(handler([], down=True)), now=NOW, sleep=_nosleep))
    assert "Semua sumber data on-chain gagal" in e.value.message


def test_endpoint_disimpan_dicache_lalu_basi(tmp_path):
    state = {"down": False}
    calls = []
    ok = handler(calls)
    app.state.http = ac(lambda req: httpx.Response(503) if state["down"] else ok(req))
    app.state.price_sleep = _nosleep
    for k in ("price_cache", "price_locks"):
        if hasattr(app.state, k):
            delattr(app.state, k)
    app.state.price_store = PriceStore(tmp_path / "oc.sqlite")
    c = TestClient(app)
    r = c.get("/api/onchain/mining").json()
    assert r["cached"] is False and len(r["hashrate"]) == 3 and len(r["fees"]) == 2
    assert c.get("/api/onchain/mining").json()["cached"] is True and len(calls) == 2
    kinds = {x["kind"] for x in c.get("/api/price/pipeline").json()["db"]["series"]}
    assert {"hashrate", "difficulty", "fees_sat", "fees_height"} <= kinds
    state["down"] = True
    delattr(app.state, "price_cache")
    s = c.get("/api/onchain/mining").json()
    assert s["stale"] is True and len(s["hashrate"]) == 3 and s["fees"][-1] == [D1, 978458.0, 2205107.0]
    assert s["difficulty"][-1][1] is None and abs(s["difficulty"][-1][3] - 145088938867954.3 / 134823837323272.7) < 1e-12


def test_hanya_get_tanpa_parameter():
    paths = {r.path: r.methods for r in router.routes}
    assert paths == {"/api/onchain/mining": {"GET"}}
