"""Outbound database policy. Re-check and pin the destination for every connection."""
import ipaddress
import os
import re
import socket
from contextlib import contextmanager
from threading import BoundedSemaphore

import certifi
import psycopg
import pymysql
import sqlglot
from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlglot import exp
from typing import Literal

PROVIDERS = {
    "postgres": (".neon.tech", ".postgres.database.azure.com", ".pooler.supabase.com"),
    "mysql": (".mysql.database.azure.com", ".connect.psdb.cloud"),
}
_slots = BoundedSemaphore(4)


class Source(BaseModel):
    engine: Literal["postgres", "mysql"] = "postgres"
    name: str = Field(min_length=1,max_length=100)
    host: str = Field(min_length=1,max_length=253)
    port: int
    database: str = Field(pattern=r"^[a-zA-Z0-9_.-]{1,100}$")
    username: str = Field(min_length=1,max_length=100)
    password: str = Field(min_length=1,max_length=500,repr=False)
    sslmode: Literal["verify-full"] = "verify-full"


def destination(s):
    if os.getenv("ENABLE_EXTERNAL_SOURCES","false").lower() != "true":
        raise HTTPException(403,"External database connections are disabled.")
    host = s.host.strip().lower()
    own = os.getenv("DB_HOST","").lower().replace("-pooler.",".")
    extra = {h.strip().lower() for h in os.getenv("SOURCE_ALLOWED_HOSTS","").split(",") if h.strip()}
    if (host.replace("-pooler.",".")==own or s.port != (5432 if s.engine=="postgres" else 3306)
        or not all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?",part) for part in host.split("."))
        or not (host in extra or host.endswith(PROVIDERS[s.engine]))):
        raise HTTPException(400,"Use a supported public database hostname and the standard port.")
    if s.username.lower() in ("root","postgres","admin","neondb_owner") or "\x00" in s.username+s.password:
        raise HTTPException(400,"Use a dedicated read-only database account.")
    records = socket.getaddrinfo(host,s.port,socket.AF_INET,socket.SOCK_STREAM)
    addresses = [ipaddress.IPv4Address(r[4][0]) for r in records]
    if not addresses or any(not a.is_global or a.is_multicast or a.is_reserved for a in addresses):
        raise HTTPException(400,"The database must have a public IPv4 address.")
    return host,str(addresses[0])


def check_postgres(c):
    unsafe = c.execute("""
        SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls
          OR has_schema_privilege('public','CREATE')
          OR EXISTS(SELECT 1 FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace
            WHERE n.nspname='public' AND t.relkind IN ('r','p','v','f')
            AND has_table_privilege(t.oid,'INSERT,UPDATE,DELETE,TRUNCATE'))
          OR current_setting('transaction_read_only') <> 'on'
        FROM pg_roles WHERE rolname=current_user
    """).fetchone()
    if not unsafe or unsafe[0]:
        raise HTTPException(403,"Use a SELECT-only role without administration or schema creation privileges.")


class MySQL:
    def __init__(self, conn):
        self.conn = conn

    def execute(self, query):
        cur = self.conn.cursor()
        cur.execute(query)
        return cur


@contextmanager
def remote(s):
    if not _slots.acquire(blocking=False):
        raise HTTPException(429,"Database connectors busy. Please retry shortly.")
    try:
        host,ip = destination(s)
        if s.engine=="postgres":
            with psycopg.connect(host=host,hostaddr=ip,port=s.port,dbname=s.database,user=s.username,
                password=s.password,sslmode="verify-full",sslrootcert=certifi.where(),gssencmode="disable",
                connect_timeout=5,prepare_threshold=None,
                options="-c default_transaction_read_only=on -c statement_timeout=5000 -c search_path=pg_catalog,public") as c:
                check_postgres(c)
                yield c
        else:
            conn = pymysql.connect(host=host,user=s.username,password=s.password,database=s.database,
                port=s.port,ssl_ca=certifi.where(),ssl_verify_identity=True,ssl_verify_cert=True,
                local_infile=False,read_timeout=7,write_timeout=5,defer_connect=True)
            with socket.create_connection((ip,s.port),timeout=5) as sock:
                conn.connect(sock=sock)
                with conn:
                    db = MySQL(conn)
                    grants = db.execute("SHOW GRANTS").fetchall()
                    if not grants or any(not re.fullmatch(r"GRANT (?:SELECT|USAGE)(?:, (?:SHOW VIEW|SELECT))* ON .+ TO .+",g[0],re.I)
                                         or "GRANT OPTION" in g[0].upper() for g in grants):
                        raise HTTPException(403,"Use a dedicated MySQL user with only SELECT privileges.")
                    db.execute("SET SESSION MAX_EXECUTION_TIME=5000")
                    db.execute("START TRANSACTION READ ONLY")
                    yield db
    except (psycopg.Error,pymysql.MySQLError,OSError,ValueError,UnicodeError):
        raise HTTPException(400,"Connection or query failed. Check the host, trusted TLS certificate, network access and read-only credentials.") from None
    finally:
        _slots.release()


def mysql_sql(validated):
    # Input has already passed the shared schema and function checks.
    tree=sqlglot.parse_one(validated,read="postgres")
    for table in tree.find_all(exp.Table):
        table.set("db",None)
    return tree.sql(dialect="mysql",unsupported_level=sqlglot.ErrorLevel.RAISE,comments=False)
