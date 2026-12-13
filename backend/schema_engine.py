"""Discover explicitly permitted public base tables, never sample row values."""
import os
import time
from threading import Lock
from db import get_readonly_connection

_lock = Lock()
_cached = None
_expires = 0.0

def discover(refresh=False):
    global _cached, _expires
    with _lock:
        if not refresh and _cached is not None and time.monotonic() < _expires:
            return _cached
        allowed = set(os.getenv("AI_ALLOWED_TABLES", "employees,departments,projects").split(","))
        with get_readonly_connection() as conn, conn.cursor() as cur:
            cur.execute("""
                SELECT c.table_name, c.column_name, c.data_type
                FROM information_schema.columns c
                JOIN information_schema.tables t USING (table_catalog, table_schema, table_name)
                WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
                AND has_table_privilege(format('%I.%I', c.table_schema, c.table_name), 'SELECT')
                ORDER BY c.table_name, c.ordinal_position
            """)
            tables = {}
            for table, column, dtype in cur.fetchall():
                if table in allowed:
                    tables.setdefault(table, []).append({"name": column, "type": dtype})
            cur.execute("""
                SELECT t.relname, a.attname, k.contype, ft.relname, fa.attname
                FROM pg_catalog.pg_constraint k
                JOIN pg_catalog.pg_class t ON t.oid=k.conrelid
                JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
                CROSS JOIN LATERAL unnest(k.conkey) WITH ORDINALITY AS x(attnum, ord)
                JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid AND a.attnum=x.attnum
                LEFT JOIN pg_catalog.pg_class ft ON ft.oid=k.confrelid
                LEFT JOIN pg_catalog.pg_namespace fn ON fn.oid=ft.relnamespace
                LEFT JOIN pg_catalog.pg_attribute fa ON fa.attrelid=ft.oid AND fa.attnum=k.confkey[x.ord::int]
                WHERE n.nspname='public' AND k.contype IN ('p','f')
                AND (k.contype='p' OR fn.nspname='public')
            """)
            keys = [{"table":t,"column":c,"kind":k,"target_table":ft,"target_column":fc}
                    for t,c,k,ft,fc in cur.fetchall() if t in tables and (k=="p" or ft in tables)]
        _cached = {"database":os.getenv("DB_NAME","PostgreSQL"),"tables":tables,"keys":keys}
        _expires = time.monotonic()+60
        return _cached
