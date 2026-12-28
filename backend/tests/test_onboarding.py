import socket

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

import main
import identity
import connectors
import sources
from connectors import Source, destination, mysql_sql
from sql_guard import validate_sql

DB=dict(name="Sales",host="ep-sample.eu-west-2.aws.neon.tech",port=5432,database="sales",
        username="sales_reader",password="test-only")


def test_challenge():
    challenge=identity.issue("login","https://example.com")
    token=identity.bytes_to_base64url(challenge)
    assert identity.consume(token,"login","https://example.com")==challenge
    with pytest.raises(HTTPException):
        identity.consume(token,"login","https://example.com")
    with pytest.raises(HTTPException):
        identity.consume(identity.bytes_to_base64url(identity.issue("enroll","site",1)),"enroll","site",2)


def test_origin_and_auth():
    client=TestClient(main.app)
    assert client.post("/auth/passkey/start",json={},headers={"Origin":"https://example.invalid"}).status_code==403
    assert client.post("/auth/passkey/enroll",json={}).status_code==401
    assert client.post("/sources/test",json=DB).status_code==401
    assert client.post("/auth/login",json={"password":"test-only"}).status_code==422
    assert "test-only" not in client.post("/auth/login",json={"password":"test-only"}).text


def test_policy(monkeypatch):
    monkeypatch.setenv("ENABLE_EXTERNAL_SOURCES","false")
    with pytest.raises(HTTPException):
        destination(Source(**DB))
    monkeypatch.setenv("ENABLE_EXTERNAL_SOURCES","true")
    monkeypatch.setenv("DB_HOST","ep-internal.aws.neon.tech")
    for override in ({"port":42},{"host":"localhost"},{"host":"neon.tech.other.test"},
                     {"host":"ep-internal-pooler.aws.neon.tech"},{"username":"postgres"}):
        with pytest.raises(HTTPException):
            destination(Source(**(DB|override)))
    with pytest.raises(ValidationError):
        Source(**DB,sslmode="disable")
    monkeypatch.setattr(socket,"getaddrinfo",lambda *args:[(0,0,0,0,("10.0.0.1",5432))])
    with pytest.raises(HTTPException):
        destination(Source(**DB))


def test_verified_tls(monkeypatch):
    monkeypatch.setenv("ENABLE_EXTERNAL_SOURCES","true")
    monkeypatch.setattr(socket,"getaddrinfo",lambda *args:[(0,0,0,0,("8.8.8.8",5432))])
    props={}
    def capture(**kwargs):
        props.update(kwargs)
        raise OSError("test-only")
    monkeypatch.setattr(connectors.psycopg,"connect",capture)
    with pytest.raises(HTTPException) as err:
        with connectors.remote(Source(**DB)):pass
    assert props["hostaddr"]=="8.8.8.8" and props["host"]==DB["host"]
    assert props["sslmode"]=="verify-full" and "read_only=on" in props["options"]
    assert "test-only" not in err.value.detail


def test_mysql():
    tables={"orders":[{"name":"amount","type":"decimal"}]}
    assert "FROM orders" in mysql_sql(validate_sql("SELECT SUM(amount) FROM orders",tables))
    assert "public." not in mysql_sql(validate_sql("SELECT amount FROM orders",tables))


def test_owner_isolation(monkeypatch):
    from contextlib import contextmanager
    from cryptography.fernet import Fernet
    import json
    key=Fernet.generate_key()
    monkeypatch.setenv("SOURCE_ENCRYPTION_KEY",key.decode())
    value=Fernet(key).encrypt(json.dumps({"owner":5,"source":DB}).encode())
    @contextmanager
    def conn():
        class DBConn:
            def execute(self,q,params):
                assert "user_id=%s" in q
                return self
            def fetchone(self):return [value.decode()]
        yield DBConn()
    monkeypatch.setattr(sources,"connection",conn)
    assert sources.owned(5,"1").name=="Sales"
    with pytest.raises(HTTPException):
        sources.owned(6,"1")


def test_mysql_socket_and_tls(monkeypatch):
    from unittest.mock import MagicMock
    monkeypatch.setenv("ENABLE_EXTERNAL_SOURCES","true")
    db=Source(**(DB|{"host":"test.mysql.database.azure.com","engine":"mysql","port":3306}))
    monkeypatch.setattr(socket,"getaddrinfo",lambda *args:[(0,0,0,0,("8.8.8.8",3306))])
    sock=MagicMock()
    monkeypatch.setattr(socket,"create_connection",sock)
    connector=MagicMock()
    monkeypatch.setattr(connectors.pymysql,"connect",connector)
    cursor=connector.return_value.cursor.return_value
    cursor.fetchall.return_value=[("GRANT SELECT ON sales.* TO reader",)]
    with connectors.remote(db) as conn:
        assert isinstance(conn,connectors.MySQL)
    sock.assert_called_once_with(("8.8.8.8",3306),timeout=5)
    kwargs=connector.call_args.kwargs
    assert kwargs["ssl_verify_identity"] and kwargs["ssl_verify_cert"] and not kwargs["local_infile"]
    assert cursor.execute.call_args.args==("START TRANSACTION READ ONLY",)
    cursor.fetchall.return_value=[("GRANT ALL PRIVILEGES ON sales.* TO reader",)]
    with pytest.raises(HTTPException):
        with connectors.remote(db):pass
