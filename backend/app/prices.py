"""Modul 4: proxy baca-saja data pasar dari API publik gratis, dengan cache, cadangan, rate limit, dan histori SQLite.

Sumber (diperiksa 3 Des 2026, tanpa kunci API):
- Harga BTC/USD harian: CoinGecko `/coins/bitcoin/market_chart?days=365&interval=daily` (API publik hanya 365 hari terakhir)
  dan mempool.space `/api/v1/historical-price?currency=USD` (sejak Juli 2010; data lama mingguan, harian sejak sekitar Feb 2022).
- Kurs USD/IDR harian: Frankfurter v2, penyedia ECB (`/v2/providers/ecb/rates`, kurs referensi ECB lintas EUR, hari kerja,
  sejak 1999). Cadangan: kurs TERSIRAT CoinGecko (harga BTC dalam IDR ÷ harga BTC dalam USD, 365 hari terakhir).
- Harga terkini: CoinGecko `/simple/price?vs_currencies=usd,idr`; cadangan mempool.space `/api/v1/prices` (USD saja; Rupiah
  dihitung dari kurs ECB terakhir yang tersimpan, dan ditandai).

Pipeline tiap endpoint: cache dalam memori (TTL) → satu pengambilan bersamaan per kunci (single-flight) → sumber utama →
cadangan → simpan ke SQLite → bila semua sumber gagal, sajikan data tersimpan dengan tanda `stale`. Tiap langkah dicatat di
`fetch_log` tanpa data pengguna. Ini data edukatif, bukan saran investasi.
"""
import asyncio
import time
from datetime import date, datetime, timezone
from typing import Any, Awaitable, Callable

import httpx
from fastapi import APIRouter, HTTPException, Request

from .pricestore import PriceStore

router = APIRouter()

DAY = 86_400
MAX_BYTES = 4_000_000
RANGES: dict[str, int | None] = {"1y": 365, "3y": 3 * 365 + 1, "5y": 5 * 365 + 1, "max": None}
TTL = {"1y": 600.0, "3y": 3600.0, "5y": 3600.0, "max": 3600.0}
FX_TTL = 6 * 3600.0  # ECB memperbarui kurs sekali per hari kerja
LATEST_TTL = 60.0  # semua tab berbagi satu pengambilan per menit
FX_START = "2010-07-17"
UA = {"User-Agent": "bitcoin-academy-belajar/0.1", "Accept": "application/json"}

COINGECKO = {"id": "coingecko", "label": "CoinGecko", "web": "https://www.coingecko.com/", "max_days": 365,
             "url": "https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily"}
MEMPOOL = {"id": "mempool", "label": "mempool.space", "web": "https://mempool.space/", "max_days": None,
           "url": "https://mempool.space/api/v1/historical-price?currency=USD"}
ECB = {"id": "ecb", "label": "Kurs referensi ECB (lewat Frankfurter)", "web": "https://frankfurter.dev/", "max_days": None,
       "url": f"https://api.frankfurter.dev/v2/providers/ecb/rates?from={FX_START}&base=USD&quotes=IDR"}
CG_IDR = {"id": "coingecko-implied", "label": "CoinGecko (kurs tersirat)", "web": "https://www.coingecko.com/", "max_days": 365,
          "url": "https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=idr&days=365&interval=daily"}
CG_SIMPLE = {"id": "coingecko", "label": "CoinGecko", "web": "https://www.coingecko.com/",
             "url": "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,idr&include_last_updated_at=true"}
GOLD_START = "2013-01-01"  # NBP menerbitkan harga emas harian sejak 2 Januari 2013
NBP_XAU = {"id": "nbp", "label": "Harga emas NBP (lewat Frankfurter)", "web": "https://api.nbp.pl/en.html", "max_days": None,
           "url": f"https://api.frankfurter.dev/v2/providers/nbp/rates?from={GOLD_START}&base=XAU&quotes=USD"}
BLEND_XAU = {"id": "frankfurter-blend", "label": "Frankfurter (campuran beberapa bank sentral)", "web": "https://frankfurter.dev/", "max_days": None,
             "url": f"https://api.frankfurter.dev/v2/rates?from={GOLD_START}&base=XAU&quotes=USD"}
MP_NOW = {"id": "mempool", "label": "mempool.space", "web": "https://mempool.space/", "url": "https://mempool.space/api/v1/prices"}


class PriceSourceError(Exception):
    def __init__(self, source: str, message: str, status: int = 502):
        super().__init__(message)
        self.source, self.message, self.status = source, message, status


class AgeCache:
    """Cache TTL yang juga melaporkan umur entri (untuk panel pipeline). Jam bisa disuntik untuk tes."""

    def __init__(self, clock: Callable[[], float] = time.monotonic):
        self.clock = clock
        self._d: dict[str, tuple[float, float, Any]] = {}

    def get(self, key: str) -> tuple[Any, float] | None:
        item = self._d.get(key)
        if item is None:
            return None
        at, ttl, value = item
        age = self.clock() - at
        if age >= ttl:
            self._d.pop(key, None)
            return None
        return value, age

    def set(self, key: str, value: Any, ttl: float) -> None:
        self._d[key] = (self.clock(), ttl, value)

    def entries(self) -> list[dict]:
        now = self.clock()
        return [{"key": k, "age_s": round(now - at, 1), "ttl_s": ttl} for k, (at, ttl, _) in sorted(self._d.items()) if now - at < ttl]


def _day(ts_seconds: float) -> int:
    return int(ts_seconds // DAY) * DAY


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="seconds")


def _daily(pairs: list[tuple[float, float]]) -> list[list[float]]:
    """Satu titik per hari UTC: nilai TERAKHIR yang tercatat pada hari itu. Nilai ≤ 0 dibuang."""
    last: dict[int, tuple[float, float]] = {}
    for ts, price in pairs:
        if not (price > 0):
            continue
        d = _day(ts)
        if d not in last or ts >= last[d][0]:
            last[d] = (ts, price)
    return [[d, round(p, 2)] for d, (_, p) in sorted(last.items())]


def normalize_coingecko(data: Any, source: str = "coingecko") -> list[list[float]]:
    try:
        pairs = [(float(ms) / 1000.0, float(p)) for ms, p in data["prices"]]
    except (KeyError, TypeError, ValueError) as e:
        raise PriceSourceError(source, "Format data CoinGecko tidak dikenali.") from e
    if not pairs:
        raise PriceSourceError(source, "CoinGecko tidak mengembalikan data harga.")
    return _daily(pairs)


def normalize_mempool(data: Any) -> list[list[float]]:
    try:
        pairs = [(float(x["time"]), float(x["USD"])) for x in data["prices"]]
    except (KeyError, TypeError, ValueError) as e:
        raise PriceSourceError("mempool", "Format data mempool.space tidak dikenali.") from e
    if not pairs:
        raise PriceSourceError("mempool", "mempool.space tidak mengembalikan data harga.")
    return _daily(pairs)


def normalize_frankfurter(data: Any, base: str = "USD", quote: str = "IDR", source: str = "ecb") -> list[list[float]]:
    """Frankfurter v2: daftar {date, base, quote, rate}. Hanya pasangan `base`→`quote` yang diminta yang diterima."""
    try:
        pairs = []
        for x in data:
            if x["base"] != base or x["quote"] != quote:
                raise ValueError("pasangan kurs salah")
            d = date.fromisoformat(x["date"])
            rate = float(x["rate"])
            if not rate > 0:
                raise ValueError("kurs tidak positif")
            pairs.append((datetime(d.year, d.month, d.day, tzinfo=timezone.utc).timestamp(), rate))
    except (KeyError, TypeError, ValueError) as e:
        raise PriceSourceError(source, "Format data kurs Frankfurter tidak dikenali.") from e
    if not pairs:
        raise PriceSourceError(source, "Frankfurter tidak mengembalikan data kurs.")
    return _daily(pairs)


def implied_rate(btc_idr: list[list[float]], btc_usd: list[list[float]]) -> list[list[float]]:
    """Kurs tersirat per hari = harga BTC dalam IDR ÷ harga BTC dalam USD (hanya hari yang ada di keduanya)."""
    usd = {d: p for d, p in btc_usd}
    return [[d, round(p / usd[d], 2)] for d, p in btc_idr if d in usd and usd[d] > 0]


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


def _slice(points: list[list[float]], rng: str, now: float) -> list[list[float]]:
    days = RANGES[rng]
    if days is None:
        return points
    start = _day(now) - days * DAY
    return [p for p in points if p[0] >= start]


def _envelope(rng: str, src: dict, i: int, attempts: list, now: float, points: list, note: str) -> dict:
    days = RANGES[rng]
    return {
        "range": rng, "source": src["id"], "source_label": src["label"], "source_web": src["web"],
        "fallback_used": i > 0, "truncated": bool(src["max_days"] is not None and (days is None or src["max_days"] < days)),
        "stale": False, "fetched_at": _iso(now), "attempts": attempts, "resolution_note": note, "points": _slice(points, rng, now),
    }


async def fetch_history(rng: str, http: httpx.AsyncClient, *, now: float | None = None, retries: int = 1,
                        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> dict:
    """Harga BTC/USD harian. Kunci hasil `full_points` berisi deret utuh dari sumber (untuk disimpan ke SQLite)."""
    if rng not in RANGES:
        raise ValueError("rentang tidak dikenal")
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
        note = ("Satu harga per hari (harga terakhir yang tercatat hari itu, UTC). Data mempool.space sebelum sekitar 2022 hanya mingguan."
                if src["id"] == "mempool" else "Satu harga per hari (UTC) dari CoinGecko.")
        return {**_envelope(rng, src, i, attempts, now, points, note), "currency": "USD", "full_points": points}
    raise PriceSourceError("semua", "Semua sumber harga gagal: " + " | ".join(a["error"] for a in attempts))


async def fetch_fx(rng: str, http: httpx.AsyncClient, *, now: float | None = None, retries: int = 1,
                   sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> dict:
    """Kurs USD→IDR harian (Rupiah per 1 USD)."""
    if rng not in RANGES:
        raise ValueError("rentang tidak dikenal")
    now = time.time() if now is None else now
    attempts: list[dict] = []
    try:
        points = normalize_frankfurter(await _get_json(http, ECB, retries, sleep))
        attempts.append({"source": ECB["label"], "ok": True, "error": None})
        note = "Kurs referensi ECB (dihitung lintas EUR), hanya hari kerja ECB; hari libur memakai kurs terakhir sebelumnya."
        return {**_envelope(rng, ECB, 0, attempts, now, points, note), "pair": "USD/IDR", "full_points": points}
    except PriceSourceError as e:
        attempts.append({"source": ECB["label"], "ok": False, "error": e.message})
    try:
        idr = normalize_coingecko(await _get_json(http, CG_IDR, retries, sleep), "coingecko-implied")
        usd = normalize_coingecko(await _get_json(http, COINGECKO, retries, sleep), "coingecko-implied")
        points = implied_rate(idr, usd)
        if not points:
            raise PriceSourceError("coingecko-implied", "Tidak ada hari yang sama untuk menghitung kurs tersirat.")
        attempts.append({"source": CG_IDR["label"], "ok": True, "error": None})
        note = "Kurs TERSIRAT: harga BTC dalam Rupiah ÷ harga BTC dalam USD dari CoinGecko. Bukan kurs resmi; hanya 365 hari terakhir."
        return {**_envelope(rng, CG_IDR, 1, attempts, now, points, note), "pair": "USD/IDR", "full_points": points}
    except PriceSourceError as e:
        attempts.append({"source": CG_IDR["label"], "ok": False, "error": e.message})
    raise PriceSourceError("semua", "Semua sumber kurs gagal: " + " | ".join(a["error"] for a in attempts))


async def fetch_gold(rng: str, http: httpx.AsyncClient, *, now: float | None = None, retries: int = 1,
                     sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> dict:
    """Harga emas dalam USD per troy ounce, harian (hari kerja). Pembanding untuk korelasi di Modul 4 Mahir."""
    if rng not in RANGES:
        raise ValueError("rentang tidak dikenal")
    now = time.time() if now is None else now
    attempts: list[dict] = []
    notes = {
        "nbp": "Harga emas harian NBP (bank sentral Polandia), dikonversi ke USD oleh Frankfurter; hanya hari kerja di Polandia, sejak 2 Januari 2013.",
        "frankfurter-blend": "CADANGAN: gabungan beberapa bank sentral oleh Frankfurter. Angkanya bisa berbeda beberapa persen dari satu sumber; perlakukan sebagai perkiraan.",
    }
    for i, src in enumerate([NBP_XAU, BLEND_XAU]):
        try:
            points = normalize_frankfurter(await _get_json(http, src, retries, sleep), "XAU", "USD", src["id"])
        except PriceSourceError as e:
            attempts.append({"source": src["label"], "ok": False, "error": e.message})
            continue
        attempts.append({"source": src["label"], "ok": True, "error": None})
        return {**_envelope(rng, src, i, attempts, now, points, notes[src["id"]]), "pair": "XAU/USD", "unit": "USD per troy ounce", "full_points": points}
    raise PriceSourceError("semua", "Semua sumber harga emas gagal: " + " | ".join(a["error"] for a in attempts))


async def fetch_latest(http: httpx.AsyncClient, store: PriceStore, *, now: float | None = None, retries: int = 1,
                       sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> dict:
    now = time.time() if now is None else now
    attempts: list[dict] = []
    try:
        raw = await _get_json(http, CG_SIMPLE, retries, sleep)
        b = raw["bitcoin"]
        usd, idr, st = float(b["usd"]), float(b["idr"]), int(b.get("last_updated_at") or 0) or None
        if not (usd > 0 and idr > 0):
            raise PriceSourceError("coingecko", "CoinGecko mengembalikan harga tidak valid.")
        attempts.append({"source": "CoinGecko", "ok": True, "error": None})
        return {"source": "coingecko", "source_label": "CoinGecko", "source_web": CG_SIMPLE["web"], "usd": usd, "idr": idr,
                "idr_source": "coingecko", "idr_note": "Harga Rupiah langsung dari CoinGecko.", "source_time": st,
                "fetched_at": _iso(now), "fallback_used": False, "attempts": attempts, "stale": False}
    except PriceSourceError as e:
        attempts.append({"source": "CoinGecko", "ok": False, "error": e.message})
    except (KeyError, TypeError, ValueError):
        attempts.append({"source": "CoinGecko", "ok": False, "error": "Format harga CoinGecko tidak dikenali."})
    try:
        raw = await _get_json(http, MP_NOW, retries, sleep)
        usd, st = float(raw["USD"]), int(raw.get("time") or 0) or None
        if not usd > 0:
            raise PriceSourceError("mempool", "mempool.space mengembalikan harga tidak valid.")
    except PriceSourceError as e:
        attempts.append({"source": "mempool.space", "ok": False, "error": e.message})
        raise PriceSourceError("semua", "Semua sumber harga terkini gagal: " + " | ".join(a["error"] for a in attempts), e.status) from e
    except (KeyError, TypeError, ValueError) as e:
        attempts.append({"source": "mempool.space", "ok": False, "error": "Format harga mempool.space tidak dikenali."})
        raise PriceSourceError("semua", "Semua sumber harga terkini gagal: " + " | ".join(a["error"] for a in attempts)) from e
    attempts.append({"source": "mempool.space", "ok": True, "error": None})
    fx = store.latest_value("usd_idr")
    idr = round(usd * fx[2], 0) if fx else None
    note = (f"mempool.space tidak menyediakan Rupiah: dihitung dari harga USD × kurs tersimpan {fx[2]:,.0f} ({datetime.fromtimestamp(fx[1], timezone.utc).date()})."
            if fx else "mempool.space tidak menyediakan Rupiah, dan belum ada kurs tersimpan.")
    return {"source": "mempool", "source_label": "mempool.space", "source_web": MP_NOW["web"], "usd": usd, "idr": idr,
            "idr_source": "kurs-tersimpan" if fx else None, "idr_note": note, "source_time": st,
            "fetched_at": _iso(now), "fallback_used": True, "attempts": attempts, "stale": False}


# ---------- Endpoint ----------
def _state(request: Request):
    s = request.app.state
    if not hasattr(s, "price_cache"):
        s.price_cache = AgeCache()
    if not hasattr(s, "price_locks"):
        s.price_locks = {}
    if not hasattr(s, "price_store"):
        s.price_store = PriceStore()
    return s


async def _with_client(request: Request, fn: Callable[[httpx.AsyncClient], Awaitable[dict]]) -> dict:
    injected = getattr(request.app.state, "http", None)
    if injected is not None:
        return await fn(injected)
    async with httpx.AsyncClient(follow_redirects=False, headers=UA) as client:
        return await fn(client)


async def _pipeline(request: Request, endpoint: str, key: str, ttl: float, fetch: Callable[[httpx.AsyncClient], Awaitable[dict]],
                    persist: Callable[[dict], None], fallback: Callable[[PriceSourceError], dict | None]) -> dict:
    """cache → single-flight → sumber → SQLite → data tersimpan bila semua gagal. Setiap langkah dicatat."""
    s = _state(request)
    store: PriceStore = s.price_store
    t0 = time.perf_counter()
    ms = lambda: int((time.perf_counter() - t0) * 1000)  # noqa: E731
    hit = s.price_cache.get(key)
    if hit is not None:
        store.log(endpoint, "cache", None, f"umur {hit[1]:.0f} dtk dari TTL {ttl:.0f} dtk", ms())
        return {**hit[0], "cached": True, "age_s": round(hit[1], 1), "ttl_s": ttl}
    lock = s.price_locks.setdefault(key, asyncio.Lock())
    async with lock:
        hit = s.price_cache.get(key)  # permintaan lain mungkin baru saja mengisinya
        if hit is not None:
            store.log(endpoint, "cache", None, "diisi permintaan bersamaan (single-flight)", ms())
            return {**hit[0], "cached": True, "age_s": round(hit[1], 1), "ttl_s": ttl}
        try:
            data = await _with_client(request, fetch)
        except PriceSourceError as e:
            old = fallback(e)
            if old is not None:
                store.log(endpoint, "sqlite", old.get("source"), e.message, ms())
                return {**old, "cached": True, "age_s": None, "ttl_s": ttl}
            store.log(endpoint, "error", None, e.message, ms())
            raise HTTPException(status_code=e.status if e.status in (429, 504) else 502, detail=e.message) from e
        persist(data)
        data.pop("full_points", None)
        store.log(endpoint, "fallback" if data.get("fallback_used") else "upstream", data.get("source"),
                  " | ".join(f"{a['source']}: {a['error']}" for a in data.get("attempts", []) if not a["ok"]) or None, ms())
        s.price_cache.set(key, data, ttl)
        return {**data, "cached": False, "age_s": 0.0, "ttl_s": ttl}


def _stale_series(store: PriceStore, kind: str, rng: str, e: PriceSourceError, extra: dict) -> dict | None:
    days = RANGES[rng]
    since = None if days is None else _day(time.time()) - days * DAY
    got = store.load_series(kind, since)
    if got is None or not got[1]:
        return None
    source, points, updated = got
    return {"range": rng, "source": source, "source_label": f"{source} (tersimpan di SQLite)", "source_web": extra["web"].get(source, ""),
            "fallback_used": True, "truncated": False, "stale": True, "stale_reason": e.message, "stored_at": _iso(updated),
            "fetched_at": _iso(updated), "attempts": [], "resolution_note": "Data dari penyimpanan SQLite lokal karena semua sumber sedang gagal.",
            "points": points, **extra["fields"]}


def _check_range(rng: str) -> None:
    if rng not in RANGES:
        raise HTTPException(status_code=400, detail=f"Rentang tidak dikenal. Pilih salah satu: {', '.join(RANGES)}.")


@router.get("/api/price/history")
async def price_history(request: Request, range: str = "1y") -> dict:  # noqa: A002 (nama parameter publik)
    _check_range(range)
    s = _state(request)
    sleep = getattr(s, "price_sleep", asyncio.sleep)
    return await _pipeline(
        request, "price/history", f"history:{range}", TTL[range],
        lambda http: fetch_history(range, http, sleep=sleep),
        lambda d: s.price_store.upsert_series("btc_usd", d["source"], d["full_points"]),
        lambda e: _stale_series(s.price_store, "btc_usd", range, e, {"web": {"coingecko": COINGECKO["web"], "mempool": MEMPOOL["web"]}, "fields": {"currency": "USD"}}),
    )


@router.get("/api/fx/history")
async def fx_history(request: Request, range: str = "max") -> dict:  # noqa: A002
    _check_range(range)
    s = _state(request)
    sleep = getattr(s, "price_sleep", asyncio.sleep)
    return await _pipeline(
        request, "fx/history", f"fx:{range}", FX_TTL,
        lambda http: fetch_fx(range, http, sleep=sleep),
        lambda d: s.price_store.upsert_series("usd_idr", d["source"], d["full_points"]),
        lambda e: _stale_series(s.price_store, "usd_idr", range, e, {"web": {"ecb": ECB["web"], "coingecko-implied": CG_IDR["web"]}, "fields": {"pair": "USD/IDR"}}),
    )


@router.get("/api/market/gold")
async def gold_history(request: Request, range: str = "max") -> dict:  # noqa: A002
    _check_range(range)
    s = _state(request)
    sleep = getattr(s, "price_sleep", asyncio.sleep)
    return await _pipeline(
        request, "market/gold", f"gold:{range}", FX_TTL,
        lambda http: fetch_gold(range, http, sleep=sleep),
        lambda d: s.price_store.upsert_series("xau_usd", d["source"], d["full_points"]),
        lambda e: _stale_series(s.price_store, "xau_usd", range, e, {"web": {"nbp": NBP_XAU["web"], "frankfurter-blend": BLEND_XAU["web"]},
                                                                    "fields": {"pair": "XAU/USD", "unit": "USD per troy ounce"}}),
    )


@router.get("/api/price/latest")
async def price_latest(request: Request) -> dict:
    s = _state(request)
    sleep = getattr(s, "price_sleep", asyncio.sleep)
    store: PriceStore = s.price_store

    def persist(d: dict) -> None:
        store.add_tick(time.time(), d["source"], d["usd"], d["idr"], d["idr_source"], d["source_time"])

    def fallback(e: PriceSourceError) -> dict | None:
        t = store.recent_ticks(1)
        if not t:
            return None
        x = t[0]
        return {"source": x["source"], "source_label": f"{x['source']} (tersimpan di SQLite)", "source_web": "", "usd": x["usd"], "idr": x["idr"],
                "idr_source": x["idr_source"], "idr_note": "Harga terakhir yang tersimpan.", "source_time": x["source_time"],
                "fetched_at": _iso(x["at"]), "fallback_used": True, "attempts": [], "stale": True, "stale_reason": e.message}

    return await _pipeline(request, "price/latest", "latest", LATEST_TTL, lambda http: fetch_latest(http, store, sleep=sleep), persist, fallback)


@router.get("/api/price/pipeline")
def price_pipeline(request: Request) -> dict:
    """Keadaan pipeline untuk panel belajar: isi cache, statistik SQLite, jejak pengambilan, dan harga tersimpan."""
    s = _state(request)
    store: PriceStore = s.price_store
    return {"cache": s.price_cache.entries(), "db": store.stats(), "log": store.recent_log(25), "ticks": store.recent_ticks(120),
            "ttl": {"latest": LATEST_TTL, "fx": FX_TTL, "gold": FX_TTL, **{f"history:{k}": v for k, v in TTL.items()}}}
