"""Tes proxy harga Modul 4. Tanpa internet: semua panggilan keluar memakai httpx.MockTransport.
Bentuk data meniru respons nyata CoinGecko market_chart dan mempool.space historical-price (diperiksa 3 Des 2026)."""
import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.prices import DAY, AgeCache, PriceSourceError, fetch_history, normalize_coingecko, normalize_mempool
from app.pricestore import PriceStore

NOW = 1_796_256_000  # 3 Des 2026 00:00 UTC
D0 = NOW - 2 * DAY

CG = {"prices": [[(D0) * 1000, 90000.123], [(D0 + DAY) * 1000, 91000.0], [(D0 + DAY + 3600) * 1000, 91500.5], [(NOW + 100) * 1000, 92000.0]],
      "market_caps": [], "total_volumes": []}
MP = {"prices": [
    {"time": 1_279_497_600, "USD": 0.08584},  # 2010-07-19 (mingguan)
    {"time": 1_279_497_600 + 7 * DAY, "USD": 0.0},  # harga 0 dibuang
    {"time": NOW - 400 * DAY, "USD": 40000},
    {"time": D0 + 3600, "USD": 89000}, {"time": D0 + 7200, "USD": 89500},
    {"time": NOW + 3600, "USD": 92100},
], "exchangeRates": {"USDEUR": 0.92}}


async def _nosleep(_s):
    return None


def handler(calls, cg=None, mp=None):
    def h(req: httpx.Request) -> httpx.Response:
        calls.append(req.url.host)
        if req.url.host == "api.coingecko.com":
            return cg() if callable(cg) else (cg or httpx.Response(200, json=CG))
        if req.url.host == "mempool.space":
            return mp() if callable(mp) else (mp or httpx.Response(200, json=MP))
        return httpx.Response(404)
    return h


def run(coro):
    import asyncio
    return asyncio.run(coro)


def fetch(rng, h):
    return run(fetch_history(rng, httpx.AsyncClient(transport=httpx.MockTransport(h)), now=NOW + 7200, sleep=_nosleep))


def test_normalisasi_coingecko_satu_titik_per_hari_harga_terakhir():
    pts = normalize_coingecko(CG)
    assert pts == [[D0, 90000.12], [D0 + DAY, 91500.5], [NOW, 92000.0]]


def test_normalisasi_mempool_membuang_harga_nol_dan_mengurutkan():
    pts = normalize_mempool(MP)
    assert pts[0] == [1_279_497_600 // DAY * DAY, 0.09]
    assert all(p[1] > 0 for p in pts)
    assert [p[0] for p in pts] == sorted(p[0] for p in pts)
    assert [D0, 89500.0] in pts


def test_format_salah_ditolak():
    with pytest.raises(PriceSourceError):
        normalize_coingecko({"prices": "x"})
    with pytest.raises(PriceSourceError):
        normalize_mempool({"foo": []})
    with pytest.raises(PriceSourceError):
        normalize_coingecko({"prices": []})


def test_1y_memakai_coingecko_lebih_dulu():
    calls = []
    r = fetch("1y", handler(calls))
    assert r["source"] == "coingecko" and not r["fallback_used"] and not r["truncated"]
    assert calls == ["api.coingecko.com"]
    assert r["points"][-1] == [NOW, 92000.0]


def test_1y_cadangan_mempool_saat_coingecko_rate_limit():
    calls = []
    r = fetch("1y", handler(calls, cg=httpx.Response(429, headers={"Retry-After": "1"})))
    assert r["source"] == "mempool" and r["fallback_used"]
    assert calls.count("api.coingecko.com") == 2  # satu kali coba ulang
    assert r["attempts"][0]["ok"] is False and "rate limit" in r["attempts"][0]["error"]
    assert all(p[0] >= NOW - 365 * DAY for p in r["points"])  # dipotong ke 365 hari


def test_rentang_panjang_memakai_mempool_dan_cadangan_coingecko_terpotong():
    calls = []
    r = fetch("max", handler(calls))
    assert r["source"] == "mempool" and calls == ["mempool.space"]
    assert r["points"][0][0] < 1_300_000_000 and not r["truncated"]
    calls2 = []
    r2 = fetch("5y", handler(calls2, mp=httpx.Response(503)))
    assert r2["source"] == "coingecko" and r2["fallback_used"] and r2["truncated"]


def test_semua_sumber_gagal():
    with pytest.raises(PriceSourceError) as e:
        fetch("1y", handler([], cg=httpx.Response(500), mp=lambda: (_ for _ in ()).throw(httpx.ConnectError("x"))))
    assert "CoinGecko" in e.value.message and "mempool.space" in e.value.message


def test_respons_bukan_json_atau_terlalu_besar_dianggap_gagal():
    r = fetch("1y", handler([], cg=httpx.Response(200, text="<html>")))
    assert r["source"] == "mempool"
    r2 = fetch("1y", handler([], cg=httpx.Response(200, content=b"1" * 4_100_000)))
    assert r2["source"] == "mempool" and "terlalu besar" in r2["attempts"][0]["error"]


# ---------- Endpoint ----------
def client(h, tmp_path):
    app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(h))
    app.state.price_sleep = _nosleep
    for k in ("price_cache", "price_locks"):
        if hasattr(app.state, k):
            delattr(app.state, k)
    app.state.price_store = PriceStore(tmp_path / "uji.sqlite")
    return TestClient(app)


def test_endpoint_cache_dan_validasi_rentang(tmp_path):
    calls = []
    c = client(handler(calls), tmp_path)
    r1 = c.get("/api/price/history?range=1y")
    r2 = c.get("/api/price/history?range=1y")
    assert r1.status_code == 200 and r2.status_code == 200
    assert r1.json()["cached"] is False and r2.json()["cached"] is True
    assert calls == ["api.coingecko.com"]
    assert c.get("/api/price/history?range=10y").status_code == 400


def test_endpoint_data_tersimpan_sqlite_saat_semua_sumber_gagal(tmp_path):
    state = {"down": False}
    def h(req):
        if state["down"]:
            return httpx.Response(503)
        return handler([])(req)
    c = client(h, tmp_path)
    assert c.get("/api/price/history?range=max").json()["stale"] is False
    app.state.price_cache = AgeCache()  # paksa cache kosong
    state["down"] = True
    r = c.get("/api/price/history?range=max")
    assert r.status_code == 200 and r.json()["stale"] is True and r.json()["stale_reason"]
    assert r.json()["source"] == "mempool" and "SQLite" in r.json()["source_label"]
    assert r.json()["points"][0][0] < 1_300_000_000
    # Penyimpanan baru (mis. berkas dihapus) dan semua sumber mati → galat yang jelas
    app.state.price_store = PriceStore(tmp_path / "kosong.sqlite")
    r2 = c.get("/api/price/history?range=1y")
    assert r2.status_code == 502 and "Semua sumber harga gagal" in r2.json()["detail"]
