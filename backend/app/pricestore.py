"""Modul 4 Menengah: penyimpanan histori harga dan kurs ke SQLite (pustaka standar `sqlite3`).

Isi berkas hanya data pasar publik (harga BTC, kurs USD/IDR) dan catatan pipeline (waktu, endpoint, hasil, sumber, durasi).
Tidak ada data pengguna, alamat, atau kunci. Lokasi: ACADEMY_PRICE_DB, bawaan `backend/data/prices.sqlite` (diabaikan git).

Tabel:
- series(kind, source, day, value, updated_at): satu nilai per hari UTC per sumber. Ditulis dengan UPSERT, jadi mengambil ulang
  data yang sama tidak menggandakan baris, dan nilai yang dikoreksi sumber ikut diperbarui.
- ticks(at, source, usd, idr, idr_source, source_time): hasil penyegaran harga terkini (auto refresh), dipangkas ke MAX_TICKS.
- fetch_log(at, endpoint, outcome, source, detail, ms): jejak pipeline (cache, upstream, cadangan, sqlite, galat), dipangkas ke MAX_LOG.
"""
import os
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from typing import Iterable

DEFAULT_PATH = Path(__file__).resolve().parent.parent / "data" / "prices.sqlite"
MAX_TICKS = 5_000
MAX_LOG = 500
KINDS = ("btc_usd", "usd_idr", "xau_usd", "hashrate", "difficulty", "fees_sat", "fees_height")
OUTCOMES = ("cache", "upstream", "fallback", "sqlite", "error")

SCHEMA = """
CREATE TABLE IF NOT EXISTS series (
  kind TEXT NOT NULL,
  source TEXT NOT NULL,
  day INTEGER NOT NULL,
  value REAL NOT NULL CHECK (value > 0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (kind, source, day)
);
CREATE TABLE IF NOT EXISTS ticks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  source TEXT NOT NULL,
  usd REAL NOT NULL CHECK (usd > 0),
  idr REAL,
  idr_source TEXT,
  source_time INTEGER
);
CREATE TABLE IF NOT EXISTS fetch_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  endpoint TEXT NOT NULL,
  outcome TEXT NOT NULL,
  source TEXT,
  detail TEXT,
  ms INTEGER
);
"""


def _size(p: Path) -> int:
    """Ukuran berkas, 0 bila berkas hilang di antara glob dan stat (SQLite bisa menghapus -wal/-journal kapan saja)."""
    try:
        return p.stat().st_size if p.is_file() else 0
    except OSError:
        return 0


class PriceStore:
    def __init__(self, path: str | os.PathLike | None = None):
        self.path = Path(path or os.environ.get("ACADEMY_PRICE_DB") or DEFAULT_PATH)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._conn()) as c, c:
            c.execute("PRAGMA journal_mode=WAL")
            c.executescript(SCHEMA)

    def _conn(self) -> sqlite3.Connection:
        return sqlite3.connect(self.path, timeout=5.0)

    # ---------- deret harian ----------
    def upsert_series(self, kind: str, source: str, points: Iterable[list[float] | tuple[float, float]], now: float | None = None) -> int:
        if kind not in KINDS:
            raise ValueError("jenis deret tidak dikenal")
        at = int(time.time() if now is None else now)
        rows = [(kind, source, int(d), float(v), at) for d, v in points if v > 0]
        with closing(self._conn()) as c, c:
            c.executemany(
                "INSERT INTO series(kind, source, day, value, updated_at) VALUES (?,?,?,?,?) "
                "ON CONFLICT(kind, source, day) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
                rows,
            )
        return len(rows)

    def load_series(self, kind: str, since: int | None = None) -> tuple[str, list[list[float]], int] | None:
        """Deret tersimpan dari sumber dengan titik terbanyak sejak `since`. Hasil: (sumber, titik, updated_at terbaru)."""
        lo = -1 if since is None else since
        with closing(self._conn()) as c:
            best = c.execute(
                "SELECT source, COUNT(*) n, MAX(updated_at) FROM series WHERE kind=? AND day>=? GROUP BY source ORDER BY n DESC, source LIMIT 1",
                (kind, lo),
            ).fetchone()
            if not best:
                return None
            pts = c.execute("SELECT day, value FROM series WHERE kind=? AND source=? AND day>=? ORDER BY day", (kind, best[0], lo)).fetchall()
        return best[0], [[d, v] for d, v in pts], int(best[2])

    def latest_value(self, kind: str) -> tuple[str, int, float] | None:
        with closing(self._conn()) as c:
            r = c.execute("SELECT source, day, value FROM series WHERE kind=? ORDER BY day DESC, updated_at DESC LIMIT 1", (kind,)).fetchone()
        return None if r is None else (r[0], int(r[1]), float(r[2]))

    # ---------- penyegaran harga terkini ----------
    def add_tick(self, at: float, source: str, usd: float, idr: float | None, idr_source: str | None, source_time: int | None) -> None:
        with closing(self._conn()) as c, c:
            c.execute("INSERT INTO ticks(at, source, usd, idr, idr_source, source_time) VALUES (?,?,?,?,?,?)",
                      (int(at), source, usd, idr, idr_source, source_time))
            c.execute("DELETE FROM ticks WHERE id <= (SELECT MAX(id) FROM ticks) - ?", (MAX_TICKS,))

    def recent_ticks(self, n: int = 60) -> list[dict]:
        with closing(self._conn()) as c:
            rows = c.execute("SELECT at, source, usd, idr, idr_source, source_time FROM ticks ORDER BY id DESC LIMIT ?", (n,)).fetchall()
        return [{"at": a, "source": s, "usd": u, "idr": i, "idr_source": iso, "source_time": st} for a, s, u, i, iso, st in reversed(rows)]

    # ---------- jejak pipeline ----------
    def log(self, endpoint: str, outcome: str, source: str | None = None, detail: str | None = None, ms: int | None = None, now: float | None = None) -> None:
        if outcome not in OUTCOMES:
            raise ValueError("hasil tidak dikenal")
        with closing(self._conn()) as c, c:
            c.execute("INSERT INTO fetch_log(at, endpoint, outcome, source, detail, ms) VALUES (?,?,?,?,?,?)",
                      (int(time.time() if now is None else now), endpoint, outcome, source, (detail or "")[:300] or None, ms))
            c.execute("DELETE FROM fetch_log WHERE id <= (SELECT MAX(id) FROM fetch_log) - ?", (MAX_LOG,))

    def recent_log(self, n: int = 20) -> list[dict]:
        with closing(self._conn()) as c:
            rows = c.execute("SELECT at, endpoint, outcome, source, detail, ms FROM fetch_log ORDER BY id DESC LIMIT ?", (n,)).fetchall()
        return [{"at": a, "endpoint": e, "outcome": o, "source": s, "detail": d, "ms": m} for a, e, o, s, d, m in rows]

    def stats(self) -> dict:
        with closing(self._conn()) as c:
            series = [
                {"kind": k, "source": s, "rows": n, "first_day": f, "last_day": l, "updated_at": u}
                for k, s, n, f, l, u in c.execute(
                    "SELECT kind, source, COUNT(*), MIN(day), MAX(day), MAX(updated_at) FROM series GROUP BY kind, source ORDER BY kind, source")
            ]
            ticks = c.execute("SELECT COUNT(*), MIN(at), MAX(at) FROM ticks").fetchone()
            logs = c.execute("SELECT COUNT(*) FROM fetch_log").fetchone()[0]
        size = sum(_size(p) for p in self.path.parent.glob(self.path.name + "*"))
        return {"file": self.path.name, "bytes": size, "series": series,
                "ticks": {"rows": ticks[0], "first_at": ticks[1], "last_at": ticks[2]}, "log_rows": logs}
