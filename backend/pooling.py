"""Lazy per-process pools for the application and read-only databases."""
from contextlib import contextmanager
import logging
import socket
from threading import Lock

from fastapi import HTTPException
import psycopg
from psycopg_pool import ConnectionPool, PoolTimeout

_pools = {}
_lock = Lock()
_log = logging.getLogger(__name__)


class DatabaseConnection(psycopg.Connection):
    @classmethod
    def connect(cls, conninfo="", **kwargs):
        host = (kwargs.get("host") or "").strip()
        if host.endswith(".neon.tech") and not kwargs.get("hostaddr"):
            # Render has no IPv6 route. Resolve on every new connection so
            # Neon can rotate addresses. Keep the DNS name for TLS and routing.
            if kwargs.get("options"):
                # The reader requires session-level startup settings.
                host = host.replace("-pooler.", ".", 1)
            try:
                records = socket.getaddrinfo(host, kwargs.get("port", 5432),
                                             socket.AF_INET, socket.SOCK_STREAM)
            except socket.gaierror:
                raise psycopg.OperationalError("Neon IPv4 DNS lookup failed") from None
            addresses = list(dict.fromkeys(record[4][0] for record in records))
            if not addresses:
                raise psycopg.OperationalError("No Neon IPv4 address available")
            kwargs["host"] = ",".join([host] * len(addresses))
            kwargs["hostaddr"] = ",".join(addresses)
        return super().connect(conninfo, **kwargs)


@contextmanager
def pooled(name, **kwargs):
    with _lock:
        if name not in _pools:
            _pools[name] = ConnectionPool(
                connection_class=DatabaseConnection, kwargs=kwargs,
                min_size=0, max_size=5, timeout=12, open=True,
                check=ConnectionPool.check_connection,
            )
        pool = _pools[name]
    try:
        with pool.connection() as conn:
            yield conn
    except PoolTimeout as exc:
        _log.warning("Database pool timeout for %s", name)
        raise HTTPException(503, "Database temporarily unavailable. Please retry.") from exc
