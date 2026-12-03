"""Klien Esplora (mempool.space dan kompatibel) untuk membaca saldo, UTXO, dan riwayat alamat jaringan uji.

Backend hanya MEMBACA data publik. Tidak ada kunci, tidak ada penyiaran di modul ini.
Catatan privasi: explorer pihak ketiga melihat alamat yang Anda periksa dan alamat IP server ini.
"""
import asyncio
import re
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


def _num(x, default: float = 0.0) -> float:
    return float(x) if isinstance(x, (int, float)) and not isinstance(x, bool) else default


async def fees_summary(client: EsploraClient) -> dict:
    """Estimasi fee dan keadaan mempool. Memakai API mempool.space bila ada, dengan cadangan /fee-estimates (Esplora)."""
    rec = blocks = est = None
    try:
        rec = await client._get("/v1/fees/recommended", ttl=20.0)
    except ExplorerError as e:
        if e.status in (429, 504):
            raise
    try:
        blocks = await client._get("/v1/fees/mempool-blocks", ttl=20.0)
    except ExplorerError as e:
        if e.status in (429, 504):
            raise
    try:
        est = await client._get("/fee-estimates", ttl=30.0)
    except ExplorerError:
        est = None
    if isinstance(rec, dict) and "fastestFee" in rec:
        recommended = {"fastest": _num(rec.get("fastestFee")), "half_hour": _num(rec.get("halfHourFee")), "hour": _num(rec.get("hourFee")),
                       "economy": _num(rec.get("economyFee")), "minimum": _num(rec.get("minimumFee"))}
        source = "recommended"
    elif isinstance(est, dict) and est:
        pick = lambda k: _num(est.get(k), _num(next(iter(est.values()))))
        recommended = {"fastest": pick("1"), "half_hour": pick("3"), "hour": pick("6"), "economy": pick("144"), "minimum": min(_num(v) for v in est.values())}
        source = "fee-estimates"
    else:
        raise ExplorerError(502, "Explorer tidak menyediakan data estimasi fee.")
    mb = []
    if isinstance(blocks, list):
        for b in blocks[:8]:
            rng = [_num(x) for x in b.get("feeRange", [])] if isinstance(b, dict) else []
            mb.append({"n_tx": int(_num(b.get("nTx"))), "vsize": _num(b.get("blockVSize")), "total_fees": int(_num(b.get("totalFees"))),
                       "fee_min": rng[0] if rng else 0.0, "fee_max": rng[-1] if rng else 0.0, "fee_range": rng})
    targets = {k: _num(v) for k, v in (est or {}).items() if str(k).isdigit()} if isinstance(est, dict) else {}
    return {"recommended": recommended, "recommended_source": source, "mempool_blocks": mb, "estimates_by_target": targets,
            "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}


async def tx_status(client: EsploraClient, txid: str) -> dict:
    """Status transaksi: tidak ada / di mempool / terkonfirmasi (dengan jumlah konfirmasi), plus ukuran, fee, dan sinyal RBF."""
    tx, tip = await asyncio.gather(client._get(f"/tx/{txid}", ttl=10.0), client.tip_height())
    if not isinstance(tx, dict):
        raise ExplorerError(502, "Bentuk data transaksi tidak sesuai harapan.")
    st = tx.get("status", {}) or {}
    weight = int(_num(tx.get("weight")))
    vsize = -(-weight // 4) if weight else int(_num(tx.get("size")))
    fee = tx.get("fee")
    vin = tx.get("vin", []) or []
    out = {
        "txid": tx.get("txid", txid), "confirmed": bool(st.get("confirmed")), "block_height": st.get("block_height"), "block_time": st.get("block_time"),
        "confirmations": (tip - int(st["block_height"]) + 1) if st.get("confirmed") and "block_height" in st else 0,
        "tip_height": tip, "size": int(_num(tx.get("size"))), "weight": weight, "vsize": vsize,
        "fee": int(fee) if isinstance(fee, (int, float)) else None, "fee_rate": (float(fee) / vsize) if isinstance(fee, (int, float)) and vsize else None,
        "rbf_signaled": any(int(_num(i.get("sequence"), 0xFFFFFFFF)) < 0xFFFFFFFE for i in vin if isinstance(i, dict)),
        "n_in": len(vin), "n_out": len(tx.get("vout", []) or []),
        "inputs": [{"txid": i.get("txid"), "vout": i.get("vout"), "value": (i.get("prevout") or {}).get("value"), "sequence": i.get("sequence")} for i in vin if isinstance(i, dict)][:20],
        "outputs": [{"address": o.get("scriptpubkey_address"), "value": o.get("value"), "type": o.get("scriptpubkey_type")} for o in (tx.get("vout") or []) if isinstance(o, dict)][:20],
        "package": None,
    }
    try:  # CPFP/paket: opsional, abaikan bila explorer tidak mendukung
        c = await client._get(f"/v1/cpfp/{txid}", ttl=10.0)
        if isinstance(c, dict):
            out["package"] = {"ancestors": len(c.get("ancestors", []) or []), "descendants": len(c.get("descendants", []) or []),
                              "effective_fee_per_vsize": c.get("effectiveFeePerVsize")}
    except ExplorerError:
        pass
    return out


_HEX64 = re.compile(r"^[0-9a-f]{64}$")


def _block(b: dict) -> dict:
    """Ambil field header dan statistik blok dari Esplora /blocks; validasi tipe agar data aneh tidak lolos ke browser."""
    def i(k: str) -> int:
        v = b.get(k)
        if not isinstance(v, int) or isinstance(v, bool) or v < 0:
            raise ExplorerError(502, f"Field blok '{k}' dari explorer tidak valid.")
        return v

    def h(k: str) -> str:
        v = str(b.get(k, "")).lower()
        if not _HEX64.match(v):
            raise ExplorerError(502, f"Field blok '{k}' dari explorer tidak valid.")
        return v

    return {
        "hash": h("id"), "height": i("height"), "version": i("version"), "prev_hash": h("previousblockhash") if b.get("previousblockhash") else "0" * 64,
        "merkle_root": h("merkle_root"), "time": i("timestamp"), "bits": i("bits"), "nonce": i("nonce"),
        "tx_count": i("tx_count"), "size": i("size"), "weight": i("weight"),
    }


async def recent_blocks(client: EsploraClient, limit: int = 10) -> dict:
    """Blok terbaru (baca-saja). Header lengkap dikirim agar browser dapat menghitung ulang hash blok sendiri."""
    data = await client._get("/blocks", ttl=30.0)
    if not isinstance(data, list):
        raise ExplorerError(502, "Daftar blok dari explorer tidak valid.")
    blocks = [_block(b) for b in data[:limit] if isinstance(b, dict)]
    blocks.sort(key=lambda b: b["height"])
    return {"blocks": blocks, "tip_height": blocks[-1]["height"] if blocks else None}


_HEX160 = re.compile(r"^[0-9a-f]{160}$")


async def tx_proof(client: EsploraClient, txid: str) -> dict:
    """Bukti bahwa transaksi ada di sebuah blok: header 80 byte + cabang Merkle (Esplora /tx/:txid/merkle-proof).

    Backend hanya memeriksa BENTUK data; browser menghitung ulang hash header, proof of work, dan akar Merkle sendiri.
    """
    st = await client._get(f"/tx/{txid}/status", ttl=10.0)
    if not isinstance(st, dict):
        raise ExplorerError(502, "Status transaksi dari explorer tidak valid.")
    if not st.get("confirmed"):
        raise ExplorerError(409, "Transaksi belum terkonfirmasi (atau belum dikenal explorer): belum ada blok yang memuatnya, jadi belum ada bukti Merkle.")
    block_hash = str(st.get("block_hash", "")).lower()
    if not _HEX64.match(block_hash):
        raise ExplorerError(502, "Hash blok dari explorer tidak valid.")
    proof, header = await asyncio.gather(client._get(f"/tx/{txid}/merkle-proof", ttl=300.0), client._get(f"/block/{block_hash}/header", ttl=3600.0, as_text=True))
    header = str(header).strip().lower()
    if not _HEX160.match(header):
        raise ExplorerError(502, "Header blok dari explorer bukan 80 byte heksadesimal.")
    if not isinstance(proof, dict):
        raise ExplorerError(502, "Bukti Merkle dari explorer tidak valid.")
    merkle = [str(x).lower() for x in proof.get("merkle", []) if isinstance(x, str)]
    pos, height = proof.get("pos"), proof.get("block_height")
    if (not all(_HEX64.match(m) for m in merkle) or len(merkle) != len(proof.get("merkle", [])) or len(merkle) > 32
            or not isinstance(pos, int) or isinstance(pos, bool) or pos < 0 or not isinstance(height, int) or isinstance(height, bool)):
        raise ExplorerError(502, "Bukti Merkle dari explorer tidak valid.")
    return {"txid": txid, "block_hash": block_hash, "block_height": height, "header_hex": header, "merkle": merkle, "pos": pos}
