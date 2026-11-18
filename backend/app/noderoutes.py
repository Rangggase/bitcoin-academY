"""Rute /api/node/*: node regtest lokal opsional (lihat app/node.py untuk aturan keras)."""
import os
import re

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from .addrcheck import AddressError, validate_address
from .node import MAX_MINE, NodeClient, NodeError
from .txcheck import TxError, parse_hex

router = APIRouter(prefix="/api/node")
CONFIRM_WORD = "SIARKAN"
HEX64 = re.compile(r"^[0-9a-f]{64}$")


def _write_enabled() -> bool:
    return os.environ.get("ACADEMY_ALLOW_BROADCAST", "") == "1"


def _err(e: NodeError) -> HTTPException:
    return HTTPException(status_code=e.status, detail=e.message)


async def _run(request: Request, fn):
    """Menjalankan fn(NodeClient). Klien HTTP per permintaan; tes dapat menyuntikkan app.state.http."""
    injected = getattr(request.app.state, "http", None)
    closer = None
    try:
        if injected is not None:
            client = NodeClient(injected)
        else:
            closer = httpx.AsyncClient(follow_redirects=False)
            client = NodeClient(closer)
        return await fn(client)
    except NodeError as e:
        raise _err(e) from e
    finally:
        if closer is not None:
            await closer.aclose()


def _need_write(confirm: str) -> None:
    if not _write_enabled():
        raise HTTPException(status_code=403, detail="Operasi tulis dimatikan bawaan. Jalankan backend dengan ACADEMY_ALLOW_BROADCAST=1.")
    if confirm != CONFIRM_WORD:
        raise HTTPException(status_code=400, detail=f"Konfirmasi eksplisit diperlukan: kirim kata {CONFIRM_WORD}.")


@router.get("/status")
async def status(request: Request) -> dict:
    async def go(n: NodeClient) -> dict:
        i = await n.require_regtest()
        return {"chain": i["chain"], "blocks": i["blocks"], "headers": i.get("headers"), "bestblockhash": i["bestblockhash"]}

    return await _run(request, go)


@router.get("/block/{height}")
async def block(height: int, request: Request) -> dict:
    """Header 80 byte (hex) dan daftar txid, agar browser memverifikasi PoW dan akar Merkle sendiri."""
    if height < 0 or height > 10_000_000:
        raise HTTPException(status_code=400, detail="Tinggi blok tidak valid.")

    async def go(n: NodeClient) -> dict:
        await n.require_regtest()
        h = await n.call("getblockhash", [height])
        header = await n.call("getblockheader", [h, False])
        b = await n.call("getblock", [h, 1])
        return {"height": height, "hash": h, "header_hex": header, "txids": b["tx"], "merkleroot": b["merkleroot"]}

    return await _run(request, go)


@router.get("/utxos/{address}")
async def utxos(address: str, request: Request) -> dict:
    try:
        info = validate_address(address, "bcrt")
    except AddressError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    async def go(n: NodeClient) -> dict:
        await n.require_regtest()
        r = await n.call("scantxoutset", ["start", [f"addr({info.address})"]])
        coins = [{"txid": u["txid"], "vout": u["vout"], "value": round(float(u["amount"]) * 1e8), "height": u.get("height"), "coinbase": bool(u.get("coinbase", False))} for u in r.get("unspents", [])]
        return {"address": info.address, "tip": r.get("height"), "coins": coins, "total": sum(c["value"] for c in coins)}

    return await _run(request, go)


class MineRequest(BaseModel):
    address: str
    blocks: int
    confirm: str


@router.post("/mine")
async def mine(req: MineRequest, request: Request) -> dict:
    """Menambang blok regtest ke alamat bcrt pilihan pengguna (koin regtest tak bernilai)."""
    _need_write(req.confirm)
    if not 1 <= req.blocks <= MAX_MINE:
        raise HTTPException(status_code=400, detail=f"Jumlah blok harus 1 sampai {MAX_MINE}.")
    try:
        info = validate_address(req.address, "bcrt")
    except AddressError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    async def go(n: NodeClient) -> dict:
        await n.require_regtest()
        hashes = await n.call("generatetoaddress", [req.blocks, info.address])
        return {"mined": len(hashes), "last": hashes[-1] if hashes else None}

    return await _run(request, go)


class NodeBroadcast(BaseModel):
    hex: str
    txid: str
    confirm: str


@router.post("/broadcast")
async def node_broadcast(req: NodeBroadcast, request: Request) -> dict:
    """Menyiarkan transaksi bertanda tangan ke node regtest LOKAL. Hanya setelah konfirmasi eksplisit."""
    _need_write(req.confirm)
    try:
        info = parse_hex(req.hex)
    except TxError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    if info.txid != req.txid.strip().lower():
        raise HTTPException(status_code=400, detail="txid yang Anda konfirmasi tidak sama dengan txid transaksi yang dikirim. Penyiaran dibatalkan.")

    async def go(n: NodeClient) -> dict:
        await n.require_regtest()
        txid = await n.call("sendrawtransaction", [req.hex.strip().lower()])
        return {"txid": txid, "network": "regtest"}

    return await _run(request, go)


@router.get("/tx/{txid}")
async def node_tx(txid: str, request: Request) -> dict:
    t = txid.strip().lower()
    if not HEX64.match(t):
        raise HTTPException(status_code=400, detail="txid harus 64 karakter heksadesimal.")

    async def go(n: NodeClient) -> dict:
        await n.require_regtest()
        try:
            r = await n.call("getrawtransaction", [t, True])
        except NodeError as e:
            if e.code == -5:
                raise NodeError(404, "Transaksi tidak ditemukan di mempool node (untuk yang sudah terkonfirmasi, node perlu -txindex=1).") from e
            raise
        return {"txid": t, "confirmations": r.get("confirmations", 0), "blockhash": r.get("blockhash")}

    return await _run(request, go)
