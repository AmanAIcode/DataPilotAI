from enterprise import require_access
def test_restricted(monkeypatch):
    monkeypatch.setenv("BUSINESS_ACCESS_MODE","restricted")
    assert not require_access({"role":"analyst"},"/agent")
    assert require_access({"role":"admin"},"/agent")
    assert require_access({"role":"viewer"},"/security/status")
    assert not require_access({"role":"analyst"},"/security/users")
