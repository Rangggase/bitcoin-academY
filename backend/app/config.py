"""Konfigurasi backend. Jaringan uji TIDAK ditetapkan di kode: dibaca dari env ACADEMY_NETWORK.

Hanya jaringan uji yang diizinkan. Mainnet ditolak. Backend tidak pernah menerima kunci privat atau seed.
"""
import os

ALLOWED_NETWORKS = {"signet", "testnet4", "regtest"}  # tambahkan setelah verifikasi di awal Modul 3
FORBIDDEN_NETWORKS = {"main", "mainnet", "bitcoin", "livenet"}


class NetworkNotAllowed(ValueError):
    pass


def resolve_network(value: str | None) -> str | None:
    """None = belum ditetapkan (diputuskan di awal Modul 3). Nilai terlarang/tak dikenal -> error."""
    if value is None or value.strip() == "":
        return None
    v = value.strip().lower()
    if v in FORBIDDEN_NETWORKS:
        raise NetworkNotAllowed("Mainnet ditolak: aplikasi ini hanya untuk jaringan uji.")
    if v not in ALLOWED_NETWORKS:
        raise NetworkNotAllowed(f"Jaringan '{v}' tidak dikenal. Diizinkan: {sorted(ALLOWED_NETWORKS)}")
    return v


def current_network() -> str | None:
    return resolve_network(os.environ.get("ACADEMY_NETWORK"))
