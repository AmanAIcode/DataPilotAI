"""Lazy, bounded per-process pools; transactions commit/rollback on context exit."""
from threading import Lock
from psycopg_pool import ConnectionPool
from contextlib import contextmanager
_pools={}
_lock=Lock()
@contextmanager
def pooled(name,**kwargs):
    with _lock:
        if name not in _pools:
            _pools[name]=ConnectionPool(kwargs=kwargs,min_size=0,max_size=5,timeout=8,open=True)
        pool=_pools[name]
    with pool.connection() as conn:
        yield conn
