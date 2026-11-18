"""Klien Esplora (mempool.space dan kompatibel) untuk membaca saldo, UTXO, dan riwayat alamat jaringan uji.

Backend hanya MEMBACA data publik. Tidak ada kunci, tidak ada penyiaran di modul ini.
Catatan privasi: explorer pihak ketiga melihat alamat yang Anda periksa dan alamat IP server ini.
"""
import asyncio
import time
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

import httpx

MAX_BYTES = 2_000_000
HISTORY_PAGE = 25  # Esplora mengembalikan maksimal 25 transaksi pertama per permintaan


class ExplorerError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class TTLCache:
    def __init__(self, ttl: float = 30.0, clock: Callable[[], float] = time.monotonic):
        self.ttl, self.clock = ttl, clock
        self._d: dict[str, tuple[float, Any]] = {}

    def get(self, key: str, ttl: float | None = None) -> Any | None:
        item = self._d.get(key)
        if item and self.clock() - item[0] < (self.ttl if ttl is None else ttl):
            return item[1]
        self._d.pop(key, None)
        return None

    def set(self, key: str, value: Any) -> None:
        self._d[key] = (self.clock(), value)


class EsploraClient:
    def __init__(self, base_url: str, http: httpx.AsyncClient, cache: TTLCache, retries: int = 2,
                 sleep: Callable[[float], Awaitable[None]] = asyncio.sleep):
        self.base = base_url.rstrip("/")
        self.http, self.cache, self.retries, self.sleep = http, cache, retries, sleep

    async def _get(self, path: str, ttl: float = 30.0, as_text: bool = False) -> Any:
        url = f"{self.base}{path}"
        hit = self.cache.get(url, ttl)
        if hit is not None:
            return hit
        delay = 1.0
        for attempt in range(self.retries + 1):
            try:
                r = await self.http.get(url, timeout=10.0)
            except httpx.TimeoutException as e:
                if attempt < self.retries:
                    await self.sleep(delay); delay *= 2; continue
                raise ExplorerError(504, "Explorer tidak menjawab tepat waktu (timeout).") from e
            except httpx.HTTPError as e:
                if attempt < self.retries:
                    await self.sleep(delay); delay *= 2; continue
                raise ExplorerError(502, f"Tidak bisa menghubungi explorer ({type(e).__name__}).") from e
            if r.status_code == 429 or r.status_code >= 500:
                if attempt < self.retries:
                    ra = r.headers.get("Retry-After", "")
                    await self.sleep(float(ra) if ra.isdigit() else delay); delay *= 2; continue
                raise ExplorerError(429 if r.status_code == 429 else 502, "Explorer membatasi permintaan (rate limit)." if r.status_code == 429 else f"Explorer bermasalah (HTTP {r.status_code}).")
            if r.status_code == 404:
                raise ExplorerError(404, "Data tidak ditemukan di explorer.")
            if r.status_code != 200:
                raise ExplorerError(502, f"Respons tak terduga dari explorer (HTTP {r.status_code}).")
            if len(r.content) > MAX_BYTES:
                raise ExplorerError(502, "Respons explorer terlalu besar; ditolak.")
            try:
                data: Any = r.text.strip() if as_text else r.json()
            except ValueError as e:
                raise ExplorerError(502, "Respons explorer bukan JSON yang valid.") from e
            self.cache.set(url, data)
            return data
        raise ExplorerError(502, "Gagal mengambil data.")  # pragma: no cover

    async def post_tx(self, raw_hex: str) -> str:
        """Siarkan transaksi bertanda tangan (POST /tx). Tidak diulang otomatis. Mengembalikan txid dari explorer."""
        try:
            r = await self.http.post(f"{self.base}/tx", content=raw_hex.encode(), headers={"Content-Type": "text/plain"}, timeout=15.0)
        except httpx.TimeoutException as e:
            raise ExplorerError(504, "Explorer tidak menjawab tepat waktu saat menyiarkan (status transaksi tidak diketahui; periksa explorer sebelum mencoba lagi).") from e
        except httpx.HTTPError as e:
            raise ExplorerError(502, f"Tidak bisa menghubungi explorer ({type(e).__name__}).") from e
        text = (r.text or "").strip()[:500]
        if r.status_code == 200:
            return text
        if r.status_code == 429:
            raise ExplorerError(429, "Explorer membatasi permintaan (rate limit).")
        if 400 <= r.status_code < 500:
            raise ExplorerError(r.status_code, text or f"Ditolak (HTTP {r.status_code}).")
        raise ExplorerError(502, f"Explorer bermasalah (HTTP {r.status_code}).")

    async def tip_height(self) -> int:
        t = await self._get("/blocks/tip/height", ttl=15.0, as_text=True)
        if not str(t).isdigit():
            raise ExplorerError(502, "Tinggi blok dari explorer tidak valid.")
        return int(t)


def _conf(status: dict, tip: int) -> int:
    return tip - int(status["block_height"]) + 1 if status.get("confirmed") and "block_height" in status else 0


def net_effect(tx: dict, address: str) -> int:
    """Perubahan saldo alamat akibat transaksi: output ke alamat dikurangi input dari alamat (satoshi)."""
    masuk = sum(int(o.get("value", 0)) for o in tx.get("vout", []) if o.get("scriptpubkey_address") == address)
    keluar = sum(int((i.get("prevout") or {}).get("value", 0)) for i in tx.get("vin", []) if (i.get("prevout") or {}).get("scriptpubkey_address") == address)
    return masuk - keluar


async def address_summary(client: EsploraClient, address: str) -> dict:
    tip, stats, utxos, txs = await asyncio.gather(
        client.tip_height(), client._get(f"/address/{address}"), client._get(f"/address/{address}/utxo"), client._get(f"/address/{address}/txs"),
    )
    if not isinstance(utxos, list) or not isinstance(txs, list) or not isinstance(stats, dict):
        raise ExplorerError(502, "Bentuk data explorer tidak sesuai harapan.")
    coins = []
    for u in utxos:
        st = u.get("status", {})
        coins.append({"txid": u["txid"], "vout": int(u["vout"]), "value": int(u["value"]), "confirmed": bool(st.get("confirmed")),
                      "block_height": st.get("block_height"), "confirmations": _conf(st, tip)})
    coins.sort(key=lambda c: -c["value"])
    history = []
    for t in txs:
        st = t.get("status", {})
        history.append({"txid": t["txid"], "net": net_effect(t, address), "fee": t.get("fee"), "confirmed": bool(st.get("confirmed")),
                        "block_height": st.get("block_height"), "block_time": st.get("block_time"), "confirmations": _conf(st, tip)})
    cs, ms = stats.get("chain_stats", {}), stats.get("mempool_stats", {})
    return {
        "tip_height": tip,
        "balance": {"confirmed": sum(c["value"] for c in coins if c["confirmed"]), "unconfirmed": sum(c["value"] for c in coins if not c["confirmed"])},
        "stats": {"tx_count": int(cs.get("tx_count", 0)) + int(ms.get("tx_count", 0)),
                  "received_total": int(cs.get("funded_txo_sum", 0)) + int(ms.get("funded_txo_sum", 0)),
                  "spent_total": int(cs.get("spent_txo_sum", 0)) + int(ms.get("spent_txo_sum", 0))},
        "utxos": coins,
        "history": history,
        "history_truncated": len(txs) >= HISTORY_PAGE,
        "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
