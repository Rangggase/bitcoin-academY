"""Konfigurasi jaringan uji. TIDAK ada jaringan yang ditetapkan di kode: semuanya dibaca dari config/networks.json.

Hanya jaringan uji yang diizinkan. Mainnet ditolak. Backend tidak pernah menerima kunci privat atau seed.
Override jaringan bawaan lewat env ACADEMY_NETWORK, dan lokasi berkas lewat ACADEMY_NETWORKS_FILE.
"""
import json
import os
from dataclasses import dataclass, field
from pathlib import Path

FORBIDDEN_NETWORKS = {"main", "mainnet", "bitcoin", "livenet", "testnet", "testnet3"}  # testnet3: tidak diandalkan
DEFAULT_FILE = Path(__file__).resolve().parent.parent / "config" / "networks.json"


class NetworkNotAllowed(ValueError):
    pass


@dataclass(frozen=True)
class Faucet:
    name: str
    url: str
    note: str = ""


@dataclass(frozen=True)
class Network:
    id: str
    label: str
    address_hrp: str
    explorer_api: str | None
    explorer_web: str | None
    faucets: tuple[Faucet, ...] = field(default_factory=tuple)
    note: str = ""


@dataclass(frozen=True)
class NetworkConfig:
    default: str
    checked_on: str
    networks: dict[str, Network]


def load_config(path: Path | str | None = None) -> NetworkConfig:
    p = Path(path or os.environ.get("ACADEMY_NETWORKS_FILE") or DEFAULT_FILE)
    raw = json.loads(p.read_text(encoding="utf-8"))
    nets: dict[str, Network] = {}
    for nid, n in raw["networks"].items():
        if nid.lower() in FORBIDDEN_NETWORKS:
            raise NetworkNotAllowed(f"Konfigurasi memuat jaringan terlarang: {nid}")
        for url in (n.get("explorer_api"), n.get("explorer_web")):
            if url is not None and not url.startswith("https://"):
                raise ValueError(f"URL explorer harus https: {url}")
        nets[nid] = Network(
            id=nid, label=n["label"], address_hrp=n["address_hrp"], explorer_api=n.get("explorer_api"), explorer_web=n.get("explorer_web"),
            faucets=tuple(Faucet(**f) for f in n.get("faucets", [])), note=n.get("note", ""),
        )
    if raw["default"] not in nets:
        raise ValueError("jaringan default tidak ada di daftar")
    return NetworkConfig(default=raw["default"], checked_on=raw.get("checked_on", ""), networks=nets)


def resolve_network(value: str | None, cfg: NetworkConfig | None = None) -> str:
    """Kembalikan id jaringan yang valid. Kosong -> default konfigurasi. Mainnet/tak dikenal -> NetworkNotAllowed."""
    cfg = cfg or load_config()
    if value is None or value.strip() == "":
        value = os.environ.get("ACADEMY_NETWORK") or cfg.default
    v = value.strip().lower()
    if v in FORBIDDEN_NETWORKS:
        raise NetworkNotAllowed("Jaringan ini ditolak: aplikasi hanya untuk jaringan uji (signet, testnet4, regtest). Mainnet dan testnet3 tidak dipakai.")
    if v not in cfg.networks:
        raise NetworkNotAllowed(f"Jaringan '{v}' tidak dikenal. Tersedia: {sorted(cfg.networks)}")
    return v


def current_network() -> str:
    return resolve_network(None)
