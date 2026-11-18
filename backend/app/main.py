"""Backend Bitcoin Academy. Modul 3 Pemula: proxy baca-saja ke explorer jaringan uji (dengan cache dan penanganan error).

Aturan keras: tidak ada endpoint yang menerima kunci privat/seed; tidak ada log isi permintaan; tidak ada mainnet.
"""
import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, HTTPException, Request

from .addrcheck import AddressError, validate_address
from .config import NetworkNotAllowed, load_config, resolve_network
from .explorer import EsploraClient, ExplorerError, TTLCache, address_summary

# Matikan access log uvicorn bawaan agar URL (yang memuat alamat) tidak tercatat.
for _name in ("uvicorn.access", "httpx", "httpcore"):
    # httpx mencatat URL tiap permintaan keluar (termasuk alamat) pada level INFO; matikan agar tidak pernah tercatat.
    logging.getLogger(_name).disabled = True

app = FastAPI(title="Bitcoin Academy API", docs_url=None, redoc_url=None)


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
