from enterprise import RateLimiter,require_access
def test_limit():
    r=RateLimiter()
    assert r.allow("a",2,0)
    assert r.allow("a",2,1)
    assert not r.allow("a",2,2)
    assert r.allow("b",2,2)
    assert r.allow("a",2,60)
def test_roles():
    assert not require_access({"role":"viewer"},"/agent")
    assert require_access({"role":"analyst"},"/agent")
    assert require_access({"role":"viewer"},"/audit")
