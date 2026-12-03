"""Tes Modul 4 Menengah: SQLite, kurs USD/IDR, harga terkini, panel pipeline, single-flight. Tanpa internet (MockTransport).
Bentuk data meniru respons nyata Frankfurter v2, CoinGecko simple/price, dan mempool.space /api/v1/prices (diperiksa 3 Des 2026)."""
import asyncio
import sqlite3

import httpx
import pytest
from fastapi.testclient import TestClient

import app.pricestore as ps
from app.main import app
from app.prices import DAY, AgeCache, PriceSourceError, fetch_fx, fetch_latest, implied_rate, normalize_frankfurter
from app.pricestore import PriceStore

NOW = 1_796_256_000  # 3 Des 2026 00:00 UTC
D1 = NOW - DAY  # 2 Des 2026
FX = [{"date": "2010-07-19", "base": "USD", "quote": "IDR", "rate": 9061},
      {"date": "2026-11-27", "base": "USD", "quote": "IDR", "rate": 18329},
      {"date": "2026-12-02", "base": "USD", "quote": "IDR", "rate": 18412}]
CG_IDR = {"prices": [[(D1 - DAY) * 1000, 1_100_000_000.0], [D1 * 1000, 1_099_000_000.0]]}
CG_USD = {"prices": [[(D1 - DAY) * 1000, 60_000.0], [D1 * 1000, 59_700.0]]}
SIMPLE = {"bitcoin": {"usd": 59748, "idr": 1099898407, "last_updated_at": 1796240361}}
MP_NOW = {"time": 1796240107, "USD": 59713, "EUR": 55104, "GBP": 46041, "CAD": 84951, "CHF": 50732, "AUD": 89944, "JPY": 9572833}


async def _nosleep(_s):
    return None


def mock(calls, **over):
    def h(req: httpx.Request) -> httpx.Response:
        u = str(req.url)
        calls.append(u)
        for key, resp in over.items():
            if key.replace("_", ".") in u or key in u:
                return resp() if callable(resp) else resp
        if "frankfurter" in u:
            return httpx.Response(200, json=FX)
        if "simple/price" in u:
            return httpx.Response(200, json=SIMPLE)
        if "vs_currency=idr" in u:
            return httpx.Response(200, json=CG_IDR)
        if "vs_currency=usd" in u:
            return httpx.Response(200, json=CG_USD)
        if u.endswith("/api/v1/prices"):
            return httpx.Response(200, json=MP_NOW)
        return httpx.Response(404)
    return h


def ac(h):
    return httpx.AsyncClient(transport=httpx.MockTransport(h))


# ---------- SQLite ----------
def test_upsert_tidak_menggandakan_dan_memperbarui_nilai(tmp_path):
    s = PriceStore(tmp_path / "a.sqlite")
    assert s.upsert_series("btc_usd", "mempool", [[D1 - DAY, 100.0], [D1, 200.0]], now=1) == 2
    s.upsert_series("btc_usd", "mempool", [[D1, 210.0], [NOW, 0.0]], now=2)  # nilai 0 dibuang
    src, pts, upd = s.load_series("btc_usd")
    assert src == "mempool" and pts == [[D1 - DAY, 100.0], [D1, 210.0]] and upd == 2
    with sqlite3.connect(tmp_path / "a.sqlite") as c:
        assert c.execute("SELECT COUNT(*) FROM series").fetchone()[0] == 2
    with pytest.raises(ValueError):
        s.upsert_series("eth_usd", "x", [])


def test_load_series_memilih_sumber_dengan_titik_terbanyak_dalam_rentang(tmp_path):
    s = PriceStore(tmp_path / "b.sqlite")
    s.upsert_series("btc_usd", "mempool", [[d, 1.0] for d in range(0, 100 * DAY, DAY)])
    s.upsert_series("btc_usd", "coingecko", [[d, 2.0] for d in range(90 * DAY, 101 * DAY, DAY)])
    assert s.load_series("btc_usd")[0] == "mempool"
    assert s.load_series("btc_usd", since=95 * DAY)[0] == "coingecko"
    assert s.load_series("usd_idr") is None
    assert s.latest_value("btc_usd") == ("coingecko", 100 * DAY, 2.0)


def test_ticks_dan_log_dipangkas(tmp_path, monkeypatch):
    monkeypatch.setattr(ps, "MAX_TICKS", 3)
    monkeypatch.setattr(ps, "MAX_LOG", 2)
    s = PriceStore(tmp_path / "c.sqlite")
    for i in range(5):
        s.add_tick(i, "coingecko", 100.0 + i, None, None, None)
        s.log("price/latest", "upstream", "coingecko", None, i)
    assert [t["usd"] for t in s.recent_ticks()] == [102.0, 103.0, 104.0]
    assert [x["ms"] for x in s.recent_log()] == [4, 3]
    with pytest.raises(ValueError):
        s.log("x", "entah")
    st = s.stats()
    assert st["ticks"]["rows"] == 3 and st["log_rows"] == 2 and st["bytes"] > 0


# ---------- Kurs ----------
def test_normalisasi_frankfurter():
    assert normalize_frankfurter(FX)[-1] == [D1, 18412.0]
    with pytest.raises(PriceSourceError):
        normalize_frankfurter([{"date": "2026-12-02", "base": "EUR", "quote": "IDR", "rate": 1}])
    with pytest.raises(PriceSourceError):
        normalize_frankfurter([])


def test_kurs_tersirat():
    assert implied_rate([[1, 1_000.0], [2, 2_000.0], [3, 9.0]], [[1, 10.0], [2, 0.0]]) == [[1, 100.0]]


def test_fx_ecb_lalu_cadangan_kurs_tersirat():
    calls = []
    r = asyncio.run(fetch_fx("max", ac(mock(calls)), now=NOW, sleep=_nosleep))
    assert r["source"] == "ecb" and not r["fallback_used"] and r["points"][0][1] == 9061.0 and len(calls) == 1
    calls2 = []
    r2 = asyncio.run(fetch_fx("max", ac(mock(calls2, frankfurter=httpx.Response(503))), now=NOW, sleep=_nosleep))
    assert r2["source"] == "coingecko-implied" and r2["fallback_used"] and r2["truncated"]
    assert r2["points"][-1] == [D1, round(1_099_000_000 / 59_700, 2)]
    with pytest.raises(PriceSourceError) as e:
        asyncio.run(fetch_fx("1y", ac(mock([], frankfurter=httpx.Response(503), coingecko=httpx.Response(429))), now=NOW, sleep=_nosleep))
    assert "Semua sumber kurs gagal" in e.value.message


# ---------- Harga terkini ----------
def test_latest_coingecko_dan_cadangan_mempool_dengan_kurs_tersimpan(tmp_path):
    s = PriceStore(tmp_path / "d.sqlite")
    r = asyncio.run(fetch_latest(ac(mock([])), s, now=NOW, sleep=_nosleep))
    assert (r["source"], r["usd"], r["idr"], r["idr_source"]) == ("coingecko", 59748.0, 1099898407.0, "coingecko")
    r2 = asyncio.run(fetch_latest(ac(mock([], coingecko=httpx.Response(429))), s, now=NOW, sleep=_nosleep))
    assert r2["source"] == "mempool" and r2["idr"] is None and r2["fallback_used"]  # belum ada kurs tersimpan
    s.upsert_series("usd_idr", "ecb", [[D1, 18412.0]])
    r3 = asyncio.run(fetch_latest(ac(mock([], coingecko=httpx.Response(429))), s, now=NOW, sleep=_nosleep))
    assert r3["idr"] == round(59713 * 18412) and r3["idr_source"] == "kurs-tersimpan" and "18,412" in r3["idr_note"]


# ---------- Endpoint ----------
def client(h, tmp_path):
    app.state.http = ac(h)
    app.state.price_sleep = _nosleep
    for k in ("price_cache", "price_locks"):
        if hasattr(app.state, k):
            delattr(app.state, k)
    app.state.price_store = PriceStore(tmp_path / "uji.sqlite")
    return TestClient(app)


def test_endpoint_fx_disimpan_ke_sqlite_dan_dicache(tmp_path):
    calls = []
    c = client(mock(calls), tmp_path)
    r = c.get("/api/fx/history?range=max").json()
    assert r["pair"] == "USD/IDR" and r["cached"] is False and "full_points" not in r
    assert c.get("/api/fx/history?range=max").json()["cached"] is True and len(calls) == 1
    st = c.get("/api/price/pipeline").json()
    assert any(x["kind"] == "usd_idr" and x["source"] == "ecb" and x["rows"] == 3 for x in st["db"]["series"])
    assert [x["outcome"] for x in st["log"][:2]] == ["cache", "upstream"]
    assert any(x["key"] == "fx:max" for x in st["cache"])
    assert c.get("/api/fx/history?range=2y").status_code == 400


def test_endpoint_latest_ttl_tick_dan_data_basi(tmp_path):
    state = {"down": False}
    calls = []
    def h(req):
        if state["down"]:
            return httpx.Response(503)
        return mock(calls)(req)
    c = client(h, tmp_path)
    a = c.get("/api/price/latest").json()
    b = c.get("/api/price/latest").json()
    assert a["cached"] is False and b["cached"] is True and b["ttl_s"] == 60.0 and b["age_s"] >= 0
    assert len(calls) == 1
    assert c.get("/api/price/pipeline").json()["ticks"][-1]["usd"] == 59748.0
    app.state.price_cache = AgeCache()
    state["down"] = True
    s = c.get("/api/price/latest").json()
    assert s["stale"] is True and s["usd"] == 59748.0 and "SQLite" in s["source_label"]
    assert c.get("/api/price/pipeline").json()["log"][0]["outcome"] == "sqlite"
    app.state.price_store = PriceStore(tmp_path / "kosong.sqlite")
    r = c.get("/api/price/latest")
    assert r.status_code == 502 and "Semua sumber harga terkini gagal" in r.json()["detail"]


def test_single_flight_permintaan_bersamaan_hanya_sekali_ke_sumber(tmp_path):
    calls = []

    async def slow(req: httpx.Request) -> httpx.Response:
        calls.append(str(req.url))
        await asyncio.sleep(0.05)
        return httpx.Response(200, json=SIMPLE)

    for k in ("price_cache", "price_locks"):
        if hasattr(app.state, k):
            delattr(app.state, k)
    app.state.price_store = PriceStore(tmp_path / "sf.sqlite")

    async def go():
        app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(slow))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            rs = await asyncio.gather(*[c.get("/api/price/latest") for _ in range(5)])
        return [r.json() for r in rs]

    out = asyncio.run(go())
    assert len(calls) == 1
    assert sum(1 for r in out if r["cached"] is False) == 1 and all(r["usd"] == 59748.0 for r in out)
    log = app.state.price_store.recent_log(10)
    assert sum(1 for x in log if "single-flight" in (x["detail"] or "")) == 4


def test_tidak_ada_endpoint_harga_yang_menerima_data_pengguna():
    from app.prices import router
    paths = {r.path: r.methods for r in router.routes}
    assert set(paths) == {"/api/price/history", "/api/fx/history", "/api/market/gold", "/api/price/latest", "/api/price/pipeline"}
    assert all(m <= {"GET", "HEAD"} for m in paths.values())


def test_stats_tahan_berkas_wal_hilang(tmp_path, monkeypatch):
    # SQLite bisa menghapus berkas -wal di antara glob dan stat; stats() tidak boleh gagal (dulu: 500 di /api/price/pipeline).
    s = PriceStore(tmp_path / "w.sqlite")
    (tmp_path / "w.sqlite-wal").write_bytes(b"x" * 10)
    real_stat = ps.Path.stat

    def flaky(self, *a, **k):
        if self.name.endswith("-wal"):
            raise FileNotFoundError(self)
        return real_stat(self, *a, **k)

    monkeypatch.setattr(ps.Path, "stat", flaky)
    st = s.stats()
    assert st["bytes"] > 0 and st["file"] == "w.sqlite"

