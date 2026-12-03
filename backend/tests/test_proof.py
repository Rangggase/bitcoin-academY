"""Tes Capstone: GET /api/tx/{txid}/proof (header blok + bukti Merkle). Tanpa internet (MockTransport).
Data diambil dari respons NYATA mempool.space signet (3 Des 2026, blok 333.498), jadi bukti di bawah memang valid."""
import hashlib

import httpx
from fastapi.testclient import TestClient

from app.explorer import TTLCache
from app.main import app

TXID = "98aa647e870e997c356f65757f22de30de925ed68fa8799bbc1b5cd50155cb12"
BLOCK = "00000010b9e09705c7b73f5bf3ae69a847656f204cb6418951d45c53e9d7b7c6"
HEADER = ("00000020bcf6a7b0d634d78020d9e8cc598f92627750f8b70888b891facb35d51300000040868b5a2fb0f963567077593417d9dc54150930299069aee346ef6ee73e21d1dcc4106b8b82141dc8a8cf05")
PROOF = {"block_height": 333498, "pos": 1, "merkle": [
    "82c0b26cc95f09530b657d62b88ae041ea12c1bbba3b6b01a3670915ce5c01d8", "5eee6ce48f99adbe92f2c5ce43c026e90d00020e115d07d6e21f445194b217dd",
    "8b9cf30ed741ab92a59cac961c9cbf18063309c53e935fc371ada8cb6f562c1f", "8fb80e73c013c9e0a493ce29066f492f1128a04d5914e253e3158b8d7d67e3a4",
    "06aba1cbaf961d7af87f17ed3d22aa841f553d056361e66ce112946c3de205ed", "7d4e1f663ff6033bba5d0c5e4f35914447a0f81cbf17615871a7b022cc76507b",
    "4b2dcf35becfd729f33c143b9aff0b18c07d37a9527273ac93bc05244d743692", "128cbddcb6ccdaad629e4ee15cf974836ae96d0425afc627bfcbaf383e433f9d"]}
STATUS = {"confirmed": True, "block_height": 333498, "block_hash": BLOCK, "block_time": 1796261084}


def make(over=None):
    over = over or {}
    calls = []

    def h(req: httpx.Request) -> httpx.Response:
        p = req.url.path
        calls.append(p)
        for suf, resp in over.items():
            if p.endswith(suf):
                return resp
        if p.endswith(f"/tx/{TXID}/status"):
            return httpx.Response(200, json=STATUS)
        if p.endswith(f"/tx/{TXID}/merkle-proof"):
            return httpx.Response(200, json=PROOF)
        if p.endswith(f"/block/{BLOCK}/header"):
            return httpx.Response(200, text=HEADER)
        return httpx.Response(404, text="not found")
    app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(h))
    app.state.cache = TTLCache(30)
    return TestClient(app), calls


def d(b: bytes) -> bytes:
    return hashlib.sha256(hashlib.sha256(b).digest()).digest()


def test_data_uji_konsisten_dengan_bitcoin():
    """Pastikan fixture benar: hash header = hash blok, dan cabang Merkle menghasilkan akar di header."""
    hb = bytes.fromhex(HEADER)
    assert d(hb)[::-1].hex() == BLOCK
    cur, pos = bytes.fromhex(TXID)[::-1], PROOF["pos"]
    for m in PROOF["merkle"]:
        s = bytes.fromhex(m)[::-1]
        cur = d(s + cur) if pos & 1 else d(cur + s)
        pos >>= 1
    assert cur == hb[36:68]


def test_bukti_berhasil():
    c, calls = make()
    j = c.get(f"/api/tx/{TXID}/proof?network=signet").json()
    assert (j["block_hash"], j["block_height"], j["header_hex"], j["pos"], j["merkle"]) == (BLOCK, 333498, HEADER, 1, PROOF["merkle"])
    assert j["network"] == "signet" and j["explorer_url"].endswith(f"/block/{BLOCK}")
    assert any(p.endswith("/merkle-proof") for p in calls)


def test_belum_terkonfirmasi_409_tanpa_meminta_bukti():
    c, calls = make({f"/tx/{TXID}/status": httpx.Response(200, json={"confirmed": False})})
    r = c.get(f"/api/tx/{TXID}/proof?network=signet")
    assert r.status_code == 409 and "belum terkonfirmasi" in r.json()["detail"]
    assert not any(p.endswith("/merkle-proof") for p in calls)


def test_data_explorer_aneh_ditolak():
    for over in ({f"/block/{BLOCK}/header": httpx.Response(200, text="00" * 79)},
                 {f"/tx/{TXID}/merkle-proof": httpx.Response(200, json={**PROOF, "merkle": ["zz"]})},
                 {f"/tx/{TXID}/merkle-proof": httpx.Response(200, json={**PROOF, "pos": -1})},
                 {f"/tx/{TXID}/status": httpx.Response(200, json={**STATUS, "block_hash": "x"})}):
        c, _ = make(over)
        assert c.get(f"/api/tx/{TXID}/proof?network=signet").status_code == 502


def test_masukan_dan_jaringan_divalidasi():
    c, _ = make()
    assert c.get("/api/tx/bukan-txid/proof?network=signet").status_code == 400
    assert c.get(f"/api/tx/{TXID}/proof?network=mainnet").status_code == 400
    assert c.get(f"/api/tx/{'ab' * 32}/proof?network=signet").status_code == 404
