import json

import pytest
from fastapi.testclient import TestClient

from app.config import NetworkNotAllowed, load_config, resolve_network
from app.main import app

client = TestClient(app)


def test_health():
    assert client.get("/api/health").json() == {"status": "ok"}


@pytest.mark.parametrize("bad", ["main", "mainnet", "Bitcoin", "LIVENET", "testnet", "testnet3"])
def test_mainnet_dan_testnet3_ditolak(bad):
    with pytest.raises(NetworkNotAllowed):
        resolve_network(bad)


def test_jaringan_tak_dikenal_ditolak():
    with pytest.raises(NetworkNotAllowed):
        resolve_network("jaringan-khayalan")


@pytest.mark.parametrize("ok", ["signet", "TESTNET4", " regtest "])
def test_jaringan_uji_diterima(ok):
    assert resolve_network(ok) in {"signet", "testnet4", "regtest"}


def test_default_dibaca_dari_berkas_konfigurasi_bukan_kode(monkeypatch, tmp_path):
    monkeypatch.delenv("ACADEMY_NETWORK", raising=False)
    f = tmp_path / "n.json"
    f.write_text(json.dumps({"default": "testnet4", "networks": {"testnet4": {"label": "T4", "address_hrp": "tb", "explorer_api": "https://x.example/api", "explorer_web": "https://x.example"}}}))
    monkeypatch.setenv("ACADEMY_NETWORKS_FILE", str(f))
    assert resolve_network(None) == "testnet4"


def test_env_menimpa_default(monkeypatch):
    monkeypatch.setenv("ACADEMY_NETWORK", "testnet4")
    assert resolve_network(None) == "testnet4"


def test_env_mainnet_menghasilkan_error(monkeypatch):
    monkeypatch.setenv("ACADEMY_NETWORK", "mainnet")
    assert client.get("/api/config").status_code == 500


def test_berkas_konfigurasi_dengan_mainnet_atau_http_ditolak(tmp_path):
    bad = {"default": "x", "networks": {"mainnet": {"label": "M", "address_hrp": "bc", "explorer_api": None, "explorer_web": None}}}
    f = tmp_path / "b.json"
    f.write_text(json.dumps(bad))
    with pytest.raises(NetworkNotAllowed):
        load_config(f)
    bad2 = {"default": "s", "networks": {"s": {"label": "S", "address_hrp": "tb", "explorer_api": "http://insecure.example", "explorer_web": None}}}
    f.write_text(json.dumps(bad2))
    with pytest.raises(ValueError):
        load_config(f)


def test_config_endpoint(monkeypatch):
    monkeypatch.delenv("ACADEMY_NETWORK", raising=False)
    r = client.get("/api/config").json()
    assert r["network"] == "signet" and r["mainnet_allowed"] is False
    assert set(r["networks"]) == {"signet", "testnet4", "regtest"}
    assert r["networks"]["signet"]["faucets"][0]["url"].startswith("https://")
    assert r["networks"]["regtest"]["has_explorer"] is False
    assert "explorer_api" not in r["networks"]["signet"]


def test_tidak_ada_endpoint_yang_menerima_kunci():
    paths = " ".join(r.path for r in app.routes)
    assert not any(w in paths for w in ("key", "seed", "mnemonic", "wif", "sign", "broadcast"))
