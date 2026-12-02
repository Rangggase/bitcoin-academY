"""Modul 4 Expert: statistik penambangan PUBLIK jaringan utama Bitcoin (hashrate, difficulty, rata-rata fee per blok).

Baca-saja, untuk belajar. Endpoint ini tidak menerima alamat, transaksi, atau masukan pengguna apa pun, tidak menyiarkan apa pun,
dan tidak menyentuh dompet; sama seperti data harga, ini statistik pasar/jaringan yang sudah publik.

Sumber (diperiksa 3 Des 2026, tanpa kunci API, ada rate limit tanpa angka resmi):
- mempool.space `/api/v1/mining/hashrate/all`: `hashrates` = estimasi hashrate harian (H/s, dari `getnetworkhashps` Bitcoin Core
  atas blok hari itu), `difficulty` = setiap penyesuaian [time, height, difficulty, adjustment].
- mempool.space `/api/v1/mining/blocks/fees/all`: rata-rata total fee per blok (satoshi) per ember waktu (1 hari untuk "all").
Cadangan: periode `3y` (didokumentasikan; ember fee 12 jam, diringkas ke hari). Pipeline sama dengan harga: cache → single-flight →
sumber → SQLite → data basi berlabel.
"""
import asyncio
import time
from typing import Any, Awaitable, Callable

import httpx
from fastapi import APIRouter, Request

from .prices import DAY, PriceSourceError, _day, _envelope, _get_json, _iso, _pipeline, _state
from .pricestore import PriceStore

router = APIRouter()

ONCHAIN_TTL = 3600.0  # data harian; lebih sering tidak memberi data baru
WEB = "https://mempool.space/graphs/mining/hashrate-difficulty"
_M = "https://mempool.space/api/v1/mining"
HASH = [{"id": "mempool", "label": "mempool.space (statistik penambangan)", "web": WEB, "max_days": None, "url": f"{_M}/hashrate/all"},
        {"id": "mempool", "label": "mempool.space (statistik penambangan, 3 tahun)", "web": WEB, "max_days": 3 * 365, "url": f"{_M}/hashrate/3y"}]
FEES = [{"id": "mempool", "label": "mempool.space (fee blok)", "web": "https://mempool.space/graphs/mining/block-fees", "max_days": None, "url": f"{_M}/blocks/fees/all"},
        {"id": "mempool", "label": "mempool.space (fee blok, 3 tahun)", "web": "https://mempool.space/graphs/mining/block-fees", "max_days": 3 * 365, "url": f"{_M}/blocks/fees/3y"}]
NOTE = ("Jaringan UTAMA, baca-saja. Hashrate adalah ESTIMASI harian (H/s) dari waktu antar blok dan difficulty, bukan hasil ukur langsung. "
        "Fee = rata-rata total fee per blok dalam satoshi per hari. Difficulty berubah setiap 2.016 blok.")


def normalize_hashrate(data: Any) -> tuple[list[list[float]], list[list[float]], dict]:
    """→ (hashrate harian [[hari, H/s]] > 0, penyesuaian [[waktu, tinggi, difficulty, rasio]], {hashrate, difficulty} terkini)."""
    try:
        last: dict[int, float] = {}
        for x in data["hashrates"]:
            v = float(x["avgHashrate"])
            if v > 0:
                last[_day(float(x["timestamp"]))] = v
        adj = [[int(d["time"]), int(d["height"]), float(d["difficulty"]), float(d["adjustment"])] for d in data["difficulty"]]
        if any(b[1] <= a[1] for a, b in zip(adj, adj[1:])) or any(d[2] <= 0 for d in adj):
            raise ValueError("urutan difficulty tidak wajar")
        cur = {"hashrate": float(data["currentHashrate"]), "difficulty": float(data["currentDifficulty"])}
    except (KeyError, TypeError, ValueError) as e:
        raise PriceSourceError("mempool", "Format data hashrate mempool.space tidak dikenali.") from e
    if len(last) < 2 or not adj:
        raise PriceSourceError("mempool", "mempool.space tidak mengembalikan data hashrate.")
    return [[d, v] for d, v in sorted(last.items())], adj, cur


def normalize_fees(data: Any) -> list[list[float]]:
    """→ [[hari, rata-rata tinggi blok, rata-rata fee per blok (sat)]], satu baris per hari UTC (ember terakhir hari itu), fee > 0."""
    try:
        last: dict[int, tuple[float, float]] = {}
        for x in data:
            sat = float(x["avgFees"])
            if sat > 0:
                last[_day(float(x["timestamp"]))] = (float(x["avgHeight"]), sat)
    except (KeyError, TypeError, ValueError) as e:
        raise PriceSourceError("mempool", "Format data fee blok mempool.space tidak dikenali.") from e
    if len(last) < 2:
        raise PriceSourceError("mempool", "mempool.space tidak mengembalikan data fee blok.")
    return [[d, h, s] for d, (h, s) in sorted(last.items())]


async def fetch_onchain(http: httpx.AsyncClient, *, now: float | None = None, retries: int = 1,
                        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> dict:
    now = time.time() if now is None else now
    attempts: list[dict] = []
    got: dict[str, Any] = {}
    used_fallback = False
    for name, srcs, norm in (("hash", HASH, normalize_hashrate), ("fees", FEES, normalize_fees)):
        for i, src in enumerate(srcs):
            try:
                got[name] = norm(await _get_json(http, src, retries, sleep))
            except PriceSourceError as e:
                attempts.append({"source": src["label"], "ok": False, "error": e.message})
                continue
            attempts.append({"source": src["label"], "ok": True, "error": None})
            used_fallback |= i > 0
            break
        if name not in got:
            raise PriceSourceError("semua", "Semua sumber data on-chain gagal: " + " | ".join(a["error"] for a in attempts if not a["ok"]))
    hashrate, adj, cur = got["hash"]
    env = _envelope("max", HASH[1 if used_fallback else 0], 1 if used_fallback else 0, attempts, now, [], NOTE)
    env.pop("points", None)
    env["truncated"] = used_fallback
    return {**env, "network": "mainnet (baca-saja)", "hashrate": hashrate, "difficulty": adj, "fees": got["fees"], "current": cur,
            "units": {"hashrate": "H/s", "fees": "satoshi per blok (rata-rata harian)"}}


def _persist(store: PriceStore, d: dict) -> None:
    store.upsert_series("hashrate", "mempool", d["hashrate"])
    store.upsert_series("difficulty", "mempool", [[_day(t), diff] for t, _h, diff, _a in d["difficulty"]])
    store.upsert_series("fees_sat", "mempool", [[day, s] for day, _h, s in d["fees"]])
    store.upsert_series("fees_height", "mempool", [[day, h] for day, h, _s in d["fees"]])


def _stale(store: PriceStore, e: PriceSourceError) -> dict | None:
    h, df, fs, fh = (store.load_series(k) for k in ("hashrate", "difficulty", "fees_sat", "fees_height"))
    if not h or not fs or not df:
        return None
    heights = {d: v for d, v in (fh[1] if fh else [])}
    diffs = df[1]
    adj = [[d, None, v, (v / diffs[i - 1][1]) if i else 0.0] for i, (d, v) in enumerate(diffs)]
    updated = min(h[2], fs[2])
    return {"source": "mempool", "source_label": "mempool.space (tersimpan di SQLite)", "source_web": WEB, "fallback_used": True, "truncated": False,
            "stale": True, "stale_reason": e.message, "stored_at": _iso(updated), "fetched_at": _iso(updated), "attempts": [],
            "resolution_note": "Data dari penyimpanan SQLite lokal karena semua sumber sedang gagal. Tinggi blok per penyesuaian tidak disimpan.",
            "network": "mainnet (baca-saja)", "hashrate": h[1], "difficulty": adj,
            "fees": [[d, heights.get(d), s] for d, s in fs[1]], "current": None,
            "units": {"hashrate": "H/s", "fees": "satoshi per blok (rata-rata harian)"}}


@router.get("/api/onchain/mining")
async def onchain_mining(request: Request) -> dict:
    s = _state(request)
    sleep = getattr(s, "price_sleep", asyncio.sleep)
    store: PriceStore = s.price_store
    return await _pipeline(request, "onchain/mining", "onchain", ONCHAIN_TTL, lambda http: fetch_onchain(http, sleep=sleep),
                           lambda d: _persist(store, d), lambda e: _stale(store, e))


__all__ = ["router", "normalize_hashrate", "normalize_fees", "fetch_onchain", "DAY"]
