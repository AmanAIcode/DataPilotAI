from contextlib import contextmanager
from fastapi.testclient import TestClient
import main
import ai
import enterprise


def test_liveness_and_signup(monkeypatch):
    monkeypatch.setenv("ALLOW_SIGNUP", "false")
    client = TestClient(main.app)
    assert client.get("/health").json() == {"status": "ok", "signup_enabled": False}
    assert client.get("/auth/me").status_code == 401


def test_capabilities(monkeypatch):
    monkeypatch.setenv("BUSINESS_ACCESS_MODE", "restricted")
    monkeypatch.setenv("ENABLE_EXTERNAL_SOURCES", "false")
    viewer = {"role": "viewer", "id": 42}
    monkeypatch.setattr(main, "account", lambda _: viewer)
    client = TestClient(main.app)
    assert client.get("/auth/me").json() == {
        **viewer, "business_access": False, "external_sources": False,
    }
    assert client.get("/schema").status_code == 403
    assert enterprise.require_access(viewer, "/advanced/report/pdf")
    assert not enterprise.require_access(viewer, "/advanced/explain")


def test_readiness(monkeypatch):
    monkeypatch.setenv("ENABLE_EXTERNAL_SOURCES","false")
    calls = []

    @contextmanager
    def connect():
        class DB:
            def execute(self, sql):
                calls.append(sql)
        yield DB()

    monkeypatch.setattr(main, "connection", connect)
    monkeypatch.setattr(main, "get_readonly_connection", connect)
    monkeypatch.setattr(main, "_ready_until", 0)
    monkeypatch.setattr(main, "_ready", False)
    monkeypatch.setattr(ai, "AI_ORDER", ("groq",))
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    client = TestClient(main.app)
    assert client.get("/ready").status_code == 503
    monkeypatch.setenv("GROQ_API_KEY", "test-only")
    monkeypatch.setattr(main, "_ready_until", 0)
    assert client.get("/ready").status_code == 200
    assert calls[-1] == "SELECT 1"
    calls.clear()
    assert client.get("/ready").status_code == 200
    assert not calls
