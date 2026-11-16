"""Backend Bitcoin Academy (kerangka). Modul 3/4 menambah proxy explorer, cache, dan penyiaran.

Aturan keras: tidak ada endpoint yang menerima kunci privat/seed; tidak ada log isi permintaan.
"""
import logging

from fastapi import FastAPI, HTTPException

from .config import NetworkNotAllowed, current_network

# Matikan access log uvicorn bawaan agar URL/query tidak tercatat (default aman).
logging.getLogger("uvicorn.access").disabled = True

app = FastAPI(title="Bitcoin Academy API", docs_url=None, redoc_url=None)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/config")
def config() -> dict:
    try:
        net = current_network()
    except NetworkNotAllowed as e:
        raise HTTPException(status_code=500, detail=str(e)) from e
    return {"network": net, "network_decided": net is not None, "mainnet_allowed": False}
