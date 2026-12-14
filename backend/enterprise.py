"""Per-process limits and account-scoped audit metadata. No query text or secrets."""
import time, logging
from collections import OrderedDict, deque
from threading import Lock
from fastapi import APIRouter, Request
from accounts import connection
logger=logging.getLogger(__name__)
security_headers={"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Cache-Control":"no-store"}
class RateLimiter:
    def __init__(self):
        self.entries=OrderedDict()
        self.lock=Lock()
    def allow(self,key,limit,now=None):
        now=time.monotonic() if now is None else now
        with self.lock:
            q=self.entries.setdefault(key,deque())
            self.entries.move_to_end(key)
            while q and now-q[0]>=60:q.popleft()
            while len(self.entries)>10000:self.entries.popitem(last=False)
            if len(q)>=limit:return False
            q.append(now)
            return True
limiter=RateLimiter()
def require_access(user,path):
    # Viewer cannot invoke business database or AI endpoints. Personal data remains accessible.
    if user.get("role") in ("analyst","admin"):return True
    return path.startswith("/auth/") or path=="/audit" or path.startswith("/intelligence/") or path.startswith("/history")
def audit(uid,path,status,elapsed):
    try:
        with connection() as c:
            c.execute("INSERT INTO app_audit(user_id,route,status,elapsed_ms) VALUES(%s,%s,%s,%s)",(uid,path[:200],status,elapsed))
    except Exception:
        logger.warning("Audit write failed")
audit_router=APIRouter()
@audit_router.get("/audit")
def get_audit(request:Request):
    with connection() as c:
        rows=c.execute("SELECT created_at,route,status,elapsed_ms FROM app_audit WHERE user_id=%s ORDER BY id DESC LIMIT 100",(request.state.user["id"],)).fetchall()
    return [dict(zip(("created_at","route","status","elapsed_ms"),r)) for r in rows]
