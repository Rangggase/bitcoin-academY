import pytest
from fastapi.testclient import TestClient

from app.config import NetworkNotAllowed, resolve_network
from app.main import app

client = TestClient(app)


def test_health():
    assert client.get("/api/health").json() == {"status": "ok"}


@pytest.mark.parametrize("bad", ["main", "mainnet", "Bitcoin", "LIVENET"])
def test_mainnet_ditolak(bad):
    with pytest.raises(NetworkNotAllowed):
        resolve_network(bad)


def test_jaringan_tak_dikenal_ditolak():
    with pytest.raises(NetworkNotAllowed):
        resolve_network("testnet3")  # tidak diandalkan; harus diputuskan sadar di Modul 3


@pytest.mark.parametrize("ok", ["signet", "TESTNET4", " regtest "])
def test_jaringan_uji_diterima(ok):
    assert resolve_network(ok) in {"signet", "testnet4", "regtest"}


def test_belum_ditetapkan_adalah_default(monkeypatch):
    monkeypatch.delenv("ACADEMY_NETWORK", raising=False)
    r = client.get("/api/config").json()
    assert r == {"network": None, "network_decided": False, "mainnet_allowed": False}


def test_config_mainnet_via_env_menghasilkan_error(monkeypatch):
    monkeypatch.setenv("ACADEMY_NETWORK", "mainnet")
    assert client.get("/api/config").status_code == 500


def test_tidak_ada_endpoint_yang_menerima_kunci():
    paths = {r.path for r in app.routes}
    assert not any(w in p for p in paths for w in ("key", "seed", "mnemonic", "wif"))
