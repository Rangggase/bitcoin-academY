"""Koneksi opsional ke node Bitcoin Core regtest LOKAL milik pengguna (JSON-RPC).

Aturan keras:
- URL RPC wajib loopback (127.0.0.1 / localhost / ::1). Node jarak jauh ditolak.
- Hanya chain "regtest". Bila node melaporkan chain lain (main/test/signet), semua operasi ditolak.
- Kredensial dari env (ACADEMY_NODE_USER/PASS atau ACADEMY_NODE_COOKIE) tidak pernah dicatat atau dikembalikan.
- Tidak ada fungsi dompet node yang dipakai (tidak ada sendtoaddress/dumpprivkey/walletpassphrase): hanya baca rantai,
  generatetoaddress (menambang ke alamat pilihan pengguna), scantxoutset, dan sendrawtransaction untuk transaksi yang sudah ditandatangani di browser.
"""
import base64
import os
from pathlib import Path
from urllib.parse import urlparse

import httpx

LOOPBACK = {"127.0.0.1", "localhost", "::1"}
DEFAULT_URL = "http://127.0.0.1:18443"
MAX_MINE = 200


class NodeError(Exception):
    def __init__(self, status: int, message: str, code: int | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.code = code


def node_url() -> str:
    url = os.environ.get("ACADEMY_NODE_URL", DEFAULT_URL)
    host = urlparse(url).hostname or ""
    if host not in LOOPBACK:
        raise NodeError(400, "ACADEMY_NODE_URL harus alamat loopback (127.0.0.1/localhost). Node jarak jauh tidak didukung.")
    if not url.startswith("http://"):
        raise NodeError(400, "ACADEMY_NODE_URL harus http:// ke localhost.")
    return url


def _auth_header() -> dict[str, str]:
    cookie = os.environ.get("ACADEMY_NODE_COOKIE")
    if cookie:
        try:
            raw = Path(cookie).read_text(encoding="utf-8").strip()
        except OSError as e:
            raise NodeError(503, "Berkas cookie RPC tidak bisa dibaca.") from e
    else:
        user, pw = os.environ.get("ACADEMY_NODE_USER"), os.environ.get("ACADEMY_NODE_PASS")
        if user is None or pw is None:
            raise NodeError(503, "Kredensial RPC belum diatur. Setel ACADEMY_NODE_USER dan ACADEMY_NODE_PASS, atau ACADEMY_NODE_COOKIE (lihat docs/regtest-windows.md).")
        raw = f"{user}:{pw}"
    return {"Authorization": "Basic " + base64.b64encode(raw.encode()).decode()}


class NodeClient:
    def __init__(self, http: httpx.AsyncClient):
        self.http = http
        self.url = node_url()
        self.headers = _auth_header()
        self._checked = False

    async def call(self, method: str, params: list | None = None) -> object:
        try:
            r = await self.http.post(self.url, json={"jsonrpc": "1.0", "id": "academy", "method": method, "params": params or []},
                                     headers=self.headers, timeout=15.0)
        except httpx.HTTPError as e:
            raise NodeError(503, "Node tidak terjangkau di alamat RPC lokal. Pastikan bitcoind -regtest berjalan.") from e
        if r.status_code == 401:
            raise NodeError(503, "Node menolak kredensial RPC.")
        try:
            body = r.json()
        except ValueError as e:
            raise NodeError(502, "Balasan node bukan JSON.") from e
        err = body.get("error")
        if err:
            raise NodeError(422 if r.status_code in (400, 500) else 502, str(err.get("message", "galat RPC")), err.get("code"))
        return body.get("result")

    async def require_regtest(self) -> dict:
        """Setiap operasi memeriksa chain dulu. Selain regtest ditolak."""
        info = await self.call("getblockchaininfo")
        if not isinstance(info, dict) or info.get("chain") != "regtest":
            chain = info.get("chain") if isinstance(info, dict) else "?"
            raise NodeError(403, f"Node melaporkan chain '{chain}'. Hanya regtest yang diizinkan; operasi ditolak.")
        self._checked = True
        return info
