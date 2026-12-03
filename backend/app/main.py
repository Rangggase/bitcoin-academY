"""Backend Bitcoin Academy. Proxy baca-saja ke explorer jaringan uji (Modul 3) dan ke API harga publik (Modul 4), dengan cache dan penanganan error.

Aturan keras: tidak ada endpoint yang menerima kunci privat/seed; tidak ada log isi permintaan; tidak ada mainnet untuk dompet,
alamat, atau transaksi. Modul 4 hanya membaca statistik publik (harga, kurs, emas, hashrate/difficulty/fee jaringan utama).
"""
import logging
import os
import re
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel

from .addrcheck import AddressError, validate_address
from .config import NetworkNotAllowed, load_config, resolve_network
from .explorer import EsploraClient, ExplorerError, TTLCache, address_summary, fees_summary, recent_blocks, tx_proof, tx_status
from .noderoutes import router as node_router
from .onchain import router as onchain_router
from .prices import router as price_router
from .txcheck import TxError, explain_reject, parse_hex

CONFIRM_WORD = "SIARKAN"


def broadcast_enabled() -> bool:
    """Penyiaran dimatikan secara bawaan. Pengguna mengaktifkannya sendiri dengan ACADEMY_ALLOW_BROADCAST=1."""
    return os.environ.get("ACADEMY_ALLOW_BROADCAST", "") == "1"

# Matikan access log uvicorn bawaan agar URL (yang memuat alamat) tidak tercatat.
for _name in ("uvicorn.access", "httpx", "httpcore"):
    # httpx mencatat URL tiap permintaan keluar (termasuk alamat) pada level INFO; matikan agar tidak pernah tercatat.
    logging.getLogger(_name).disabled = True

app = FastAPI(title="Bitcoin Academy API", docs_url=None, redoc_url=None)
app.include_router(node_router)
app.include_router(price_router)
app.include_router(onchain_router)


@asynccontextmanager
async def _http_client(request: Request):
    """Klien HTTP per permintaan (aman lintas event loop). Tes dapat menyuntikkan app.state.http."""
    injected = getattr(request.app.state, "http", None)
    if injected is not None:
        yield injected
        return
    async with httpx.AsyncClient(follow_redirects=False, headers={"User-Agent": "bitcoin-academy-belajar/0.1"}) as client:
        yield client


def _cache(request: Request) -> TTLCache:
    if not hasattr(request.app.state, "cache"):
        request.app.state.cache = TTLCache(30.0)
    return request.app.state.cache


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/config")
def config() -> dict:
    try:
        cfg = load_config()
        default = resolve_network(None, cfg)
    except NetworkNotAllowed as e:
        raise HTTPException(status_code=500, detail=str(e)) from e
    return {
        "network": default,
        "network_decided": True,
        "mainnet_allowed": False,
        "broadcast_enabled": broadcast_enabled(),
        "broadcast_confirm_word": CONFIRM_WORD,
        "checked_on": cfg.checked_on,
        "networks": {
            n.id: {"label": n.label, "address_hrp": n.address_hrp, "explorer_web": n.explorer_web, "has_explorer": n.explorer_api is not None,
                   "faucets": [{"name": f.name, "url": f.url, "note": f.note} for f in n.faucets], "note": n.note}
            for n in cfg.networks.values()
        },
    }


@app.get("/api/address/{address}")
async def address(address: str, request: Request, network: str | None = None) -> dict:
    try:
        cfg = load_config()
        net_id = resolve_network(network, cfg)
    except NetworkNotAllowed as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    net = cfg.networks[net_id]
    if net.explorer_api is None:
        raise HTTPException(status_code=501, detail=f"Jaringan {net.label} tidak punya explorer publik. Gunakan node lokal (level Expert).")
    try:
        info = validate_address(address, net.address_hrp)
    except AddressError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    try:
        async with _http_client(request) as http:
            data = await address_summary(EsploraClient(net.explorer_api, http, _cache(request)), info.address)
    except ExplorerError as e:
        raise HTTPException(status_code=e.status if e.status in (404, 429, 504) else 502, detail=e.message) from e
    return {"network": net_id, "network_label": net.label, "address": info.address, "kind": info.kind,
            "explorer_url": f"{net.explorer_web}/address/{info.address}" if net.explorer_web else None, **data}


def _network_with_explorer(network: str | None):
    try:
        cfg = load_config()
        net_id = resolve_network(network, cfg)
    except NetworkNotAllowed as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    net = cfg.networks[net_id]
    if net.explorer_api is None:
        raise HTTPException(status_code=501, detail=f"Jaringan {net.label} tidak punya explorer publik. Gunakan node lokal (level Expert).")
    return net_id, net


def _map_explorer_error(e: ExplorerError) -> HTTPException:
    return HTTPException(status_code=e.status if e.status in (404, 429, 504) else 502, detail=e.message)


@app.get("/api/fees")
async def fees(request: Request, network: str | None = None) -> dict:
    """Estimasi fee dan keadaan mempool (baca-saja)."""
    net_id, net = _network_with_explorer(network)
    try:
        async with _http_client(request) as http:
            data = await fees_summary(EsploraClient(net.explorer_api, http, _cache(request)))
    except ExplorerError as e:
        raise _map_explorer_error(e) from e
    return {"network": net_id, "network_label": net.label, **data}


@app.get("/api/blocks/recent")
async def blocks_recent(request: Request, network: str | None = None) -> dict:
    """Blok terbaru jaringan uji (baca-saja), untuk visual rantai blok."""
    net_id, net = _network_with_explorer(network)
    try:
        async with _http_client(request) as http:
            data = await recent_blocks(EsploraClient(net.explorer_api, http, _cache(request)))
    except ExplorerError as e:
        raise _map_explorer_error(e) from e
    return {"network": net_id, "network_label": net.label, **data}


TXID_RE = re.compile(r"^[0-9a-f]{64}$")


@app.get("/api/tx/{txid}")
async def tx_info(txid: str, request: Request, network: str | None = None) -> dict:
    """Status transaksi: mempool atau terkonfirmasi (baca-saja)."""
    t = txid.strip().lower()
    if not TXID_RE.match(t):
        raise HTTPException(status_code=400, detail="txid harus 64 karakter heksadesimal.")
    net_id, net = _network_with_explorer(network)
    try:
        async with _http_client(request) as http:
            data = await tx_status(EsploraClient(net.explorer_api, http, _cache(request)), t)
    except ExplorerError as e:
        if e.status == 404:
            raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan di explorer jaringan ini: belum disiarkan, sudah dibuang dari mempool, atau jaringan salah (signet vs testnet4).") from e
        raise _map_explorer_error(e) from e
    return {"network": net_id, "network_label": net.label, "explorer_url": f"{net.explorer_web}/tx/{t}" if net.explorer_web else None, **data}


@app.get("/api/tx/{txid}/proof")
async def tx_block_proof(txid: str, request: Request, network: str | None = None) -> dict:
    """Header blok + bukti Merkle untuk transaksi yang sudah terkonfirmasi (baca-saja, Capstone)."""
    t = txid.strip().lower()
    if not TXID_RE.match(t):
        raise HTTPException(status_code=400, detail="txid harus 64 karakter heksadesimal.")
    net_id, net = _network_with_explorer(network)
    try:
        async with _http_client(request) as http:
            data = await tx_proof(EsploraClient(net.explorer_api, http, _cache(request)), t)
    except ExplorerError as e:
        if e.status == 404:
            raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan di explorer jaringan ini.") from e
        if e.status == 409:
            raise HTTPException(status_code=409, detail=e.message) from e
        raise _map_explorer_error(e) from e
    return {"network": net_id, "network_label": net.label, "explorer_url": f"{net.explorer_web}/block/{data['block_hash']}" if net.explorer_web else None, **data}


class BroadcastRequest(BaseModel):
    network: str
    hex: str
    txid: str  # txid yang dilihat dan dikonfirmasi pengguna; harus sama dengan hasil hitung ulang
    confirm: str


@app.post("/api/broadcast")
async def broadcast(req: BroadcastRequest, request: Request) -> dict:
    """Menyiarkan transaksi yang SUDAH ditandatangani di browser, hanya ke jaringan uji, hanya setelah konfirmasi eksplisit.

    Dimatikan secara bawaan. Isi hex tidak pernah dicatat di log.
    """
    if not broadcast_enabled():
        raise HTTPException(status_code=403, detail="Penyiaran dimatikan secara bawaan. Untuk mengaktifkannya, jalankan backend dengan variabel lingkungan ACADEMY_ALLOW_BROADCAST=1 (keputusan ada pada Anda).")
    try:
        cfg = load_config()
        net_id = resolve_network(req.network, cfg)
    except NetworkNotAllowed as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    net = cfg.networks[net_id]
    if net.explorer_api is None:
        raise HTTPException(status_code=501, detail=f"Jaringan {net.label} tidak punya explorer publik; siarkan lewat node lokal (Expert).")
    if req.confirm != CONFIRM_WORD:
        raise HTTPException(status_code=400, detail=f"Konfirmasi eksplisit diperlukan: kirim kata {CONFIRM_WORD}.")
    try:
        info = parse_hex(req.hex)
    except TxError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    if info.txid != req.txid.strip().lower():
        raise HTTPException(status_code=400, detail="txid yang Anda konfirmasi tidak sama dengan txid transaksi yang dikirim. Penyiaran dibatalkan.")
    try:
        async with _http_client(request) as http:
            txid = await EsploraClient(net.explorer_api, http, _cache(request)).post_tx(req.hex.strip().lower())
    except ExplorerError as e:
        if 400 <= e.status < 500 and e.status not in (404, 429):
            rid, why = explain_reject(e.message)
            raise HTTPException(status_code=422, detail={"reason": rid, "explanation": why, "node_message": e.message}) from e
        raise HTTPException(status_code=e.status if e.status in (404, 429, 504) else 502, detail=e.message) from e
    return {"network": net_id, "network_label": net.label, "txid": txid, "explorer_url": f"{net.explorer_web}/tx/{txid}" if net.explorer_web else None}
