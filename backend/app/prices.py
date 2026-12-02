"""Modul 4: proxy baca-saja histori harga BTC (USD) dari API publik gratis, dengan cache, cadangan, dan rate limit.

Sumber (diperiksa 3 Des 2026, tanpa kunci API):
- CoinGecko `/coins/bitcoin/market_chart?days=365&interval=daily`: API publik hanya melayani 365 hari terakhir.
- mempool.space `/api/v1/historical-price?currency=USD`: riwayat sejak Juli 2010 (data lama mingguan, terbaru per jam).

Rentang 1 tahun memakai CoinGecko lalu mempool.space sebagai cadangan. Rentang lebih panjang memakai mempool.space lalu
CoinGecko (dipotong ke 365 hari, ditandai `truncated`). Bila semua sumber gagal, data terakhir yang berhasil (bila ada)
dikembalikan dengan tanda `stale`. Tidak ada data pengguna yang dikirim ke sumber harga. Ini data edukatif, bukan saran investasi.
"""
import asyncio
import time
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

import httpx
from fastapi import APIRouter, HTTPException, Request

from .explorer import TTLCache

router = APIRouter()

DAY = 86_400
MAX_BYTES = 4_000_000
RANGES: dict[str, int | None] = {"1y": 365, "3y": 3 * 365 + 1, "5y": 5 * 365 + 1, "max": None}
TTL = {"1y": 600.0, "3y": 3600.0, "5y": 3600.0, "max": 3600.0}

COINGECKO = {
    "id": "coingecko",
    "label": "CoinGecko",
    "url": "https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily",
    "web": "https://www.coingecko.com/",
    "max_days": 365,
}
MEMPOOL = {
    "id": "mempool",
    "label": "mempool.space",
    "url": "https://mempool.space/api/v1/historical-price?currency=USD",
    "web": "https://mempool.space/",
    "max_days": None,
}


class PriceSourceError(Exception):
    def __init__(self, source: str, message: str, status: int = 502):
        super().__init__(message)
        self.source, self.message, self.status = source, message, status


def _day(ts_seconds: float) -> int:
    return int(ts_seconds // DAY) * DAY


def _daily(pairs: list[tuple[float, float]]) -> list[list[float]]:
    """Satu titik per hari UTC: harga TERAKHIR yang tercatat pada hari itu. Harga ≤ 0 dibuang."""
    last: dict[int, tuple[float, float]] = {}
    for ts, price in pairs:
        if not (price > 0):
            continue
        d = _day(ts)
        if d not in last or ts >= last[d][0]:
            last[d] = (ts, price)
    return [[d, round(p, 2)] for d, (_, p) in sorted(last.items())]


def normalize_coingecko(data: Any) -> list[list[float]]:
    try:
        prices = data["prices"]
        pairs = [(float(ms) / 1000.0, float(p)) for ms, p in prices]
    except (KeyError, TypeError, ValueError) as e:
        raise PriceSourceError("coingecko", "Format data CoinGecko tidak dikenali.") from e
    if not pairs:
        raise PriceSourceError("coingecko", "CoinGecko tidak mengembalikan data harga.")
    return _daily(pairs)


def normalize_mempool(data: Any) -> list[list[float]]:
    try:
        pairs = [(float(x["time"]), float(x["USD"])) for x in data["prices"]]
    except (KeyError, TypeError, ValueError) as e:
        raise PriceSourceError("mempool", "Format data mempool.space tidak dikenali.") from e
    if not pairs:
        raise PriceSourceError("mempool", "mempool.space tidak mengembalikan data harga.")
    return _daily(pairs)


async def _get_json(http: httpx.AsyncClient, source: dict, retries: int, sleep: Callable[[float], Awaitable[None]]) -> Any:
    delay = 1.0
    sid, label = source["id"], source["label"]
    for attempt in range(retries + 1):
        try:
            r = await http.get(source["url"], timeout=15.0)
        except httpx.TimeoutException as e:
            if attempt < retries:
                await sleep(delay); delay *= 2; continue
            raise PriceSourceError(sid, f"{label} tidak menjawab tepat waktu (timeout).", 504) from e
        except httpx.HTTPError as e:
            if attempt < retries:
                await sleep(delay); delay *= 2; continue
            raise PriceSourceError(sid, f"Tidak bisa menghubungi {label} ({type(e).__name__}).") from e
        if r.status_code == 429 or r.status_code >= 500:
            if attempt < retries:
                ra = r.headers.get("Retry-After", "")
                await sleep(min(float(ra), 10.0) if ra.isdigit() else delay); delay *= 2; continue
            raise PriceSourceError(sid, f"{label} membatasi permintaan (rate limit)." if r.status_code == 429 else f"{label} bermasalah (HTTP {r.status_code}).", 429 if r.status_code == 429 else 502)
        if r.status_code != 200:
            raise PriceSourceError(sid, f"Respons tak terduga dari {label} (HTTP {r.status_code}).")
        if len(r.content) > MAX_BYTES:
            raise PriceSourceError(sid, f"Respons {label} terlalu besar; ditolak.")
        try:
            return r.json()
        except ValueError as e:
            raise PriceSourceError(sid, f"Respons {label} bukan JSON yang valid.") from e
    raise PriceSourceError(sid, f"Gagal mengambil data dari {label}.")  # pragma: no cover


async def fetch_history(rng: str, http: httpx.AsyncClient, *, now: float | None = None, retries: int = 1,
                        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> dict:
    if rng not in RANGES:
        raise ValueError("rentang tidak dikenal")
    days = RANGES[rng]
    now = time.time() if now is None else now
    order = [COINGECKO, MEMPOOL] if rng == "1y" else [MEMPOOL, COINGECKO]
    attempts: list[dict] = []
    for i, src in enumerate(order):
        try:
            raw = await _get_json(http, src, retries, sleep)
            points = normalize_coingecko(raw) if src["id"] == "coingecko" else normalize_mempool(raw)
        except PriceSourceError as e:
            attempts.append({"source": src["label"], "ok": False, "error": e.message})
            continue
        attempts.append({"source": src["label"], "ok": True, "error": None})
        start = None if days is None else _day(now) - days * DAY
        if start is not None:
            points = [p for p in points if p[0] >= start]
        truncated = bool(src["max_days"] is not None and (days is None or src["max_days"] < days))
        return {
            "range": rng,
            "currency": "USD",
            "source": src["id"],
            "source_label": src["label"],
            "source_web": src["web"],
            "fallback_used": i > 0,
            "truncated": truncated,
            "stale": False,
            "fetched_at": datetime.fromtimestamp(now, timezone.utc).isoformat(timespec="seconds"),
            "attempts": attempts,
            "resolution_note": ("Satu harga per hari (harga terakhir yang tercatat hari itu, UTC). Data mempool.space sebelum sekitar 2022 hanya mingguan."
                                if src["id"] == "mempool" else "Satu harga per hari (UTC) dari CoinGecko."),
            "points": points,
        }
    raise PriceSourceError("semua", "Semua sumber harga gagal: " + " | ".join(a["error"] for a in attempts))


def _http(request: Request):
    injected = getattr(request.app.state, "http", None)
    return injected


@router.get("/api/price/history")
async def price_history(request: Request, range: str = "1y") -> dict:  # noqa: A002 (nama parameter publik)
    if range not in RANGES:
        raise HTTPException(status_code=400, detail=f"Rentang tidak dikenal. Pilih salah satu: {', '.join(RANGES)}.")
    state = request.app.state
    if not hasattr(state, "price_cache"):
        state.price_cache = TTLCache(600.0)
    if not hasattr(state, "price_last_good"):
        state.price_last_good = {}
    hit = state.price_cache.get(range, TTL[range])
    if hit is not None:
        return {**hit, "cached": True}
    sleep = getattr(state, "price_sleep", asyncio.sleep)
    injected = _http(request)
    try:
        if injected is not None:
            data = await fetch_history(range, injected, sleep=sleep)
        else:
            async with httpx.AsyncClient(follow_redirects=False, headers={"User-Agent": "bitcoin-academy-belajar/0.1", "Accept": "application/json"}) as client:
                data = await fetch_history(range, client, sleep=sleep)
    except PriceSourceError as e:
        old = state.price_last_good.get(range)
        if old is not None:
            return {**old, "stale": True, "cached": True, "stale_reason": e.message}
        raise HTTPException(status_code=e.status if e.status in (429, 504) else 502, detail=e.message) from e
    state.price_cache.set(range, data)
    state.price_last_good[range] = data
    return {**data, "cached": False}
