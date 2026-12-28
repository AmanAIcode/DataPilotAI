"""Per-process limits and account-scoped audit metadata. No query text or secrets."""
import time, logging
from collections import OrderedDict, deque
from threading import Lock
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import Literal
import os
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
    if path.startswith("/security/users"):return user.get("role")=="admin"
    if user.get("role")=="admin":return True
    if user.get("role")=="analyst" and os.getenv("BUSINESS_ACCESS_MODE","shared-demo")=="shared-demo":return True
    return path in ("/advanced/report/pdf", "/advanced/report/xlsx") or path.startswith("/auth/") or path.startswith("/sources/") or path in ("/audit","/security/status") or path.startswith("/intelligence/") or path.startswith("/history")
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

@audit_router.get("/security/users")
def users(request:Request):
    if request.state.user["role"]!="admin":raise HTTPException(403,"Admin required")
    with connection() as c:
        rows=c.execute("SELECT id,name,email,role FROM app_users ORDER BY id LIMIT 200").fetchall()
    return [dict(zip(("id","name","email","role"),r)) for r in rows]
class RoleChange(BaseModel):
    role:Literal["viewer","analyst"]
@audit_router.post("/security/users/{uid}/role")
def change_role(uid:int,body:RoleChange,request:Request):
    if request.state.user["role"]!="admin":raise HTTPException(403,"Admin required")
    with connection() as c:
        row=c.execute("UPDATE app_users SET role=%s WHERE id=%s AND role<>'admin' RETURNING id",(body.role,uid)).fetchone()
        if not row:raise HTTPException(404,"Non-admin account not found")
        c.execute("DELETE FROM app_sessions WHERE user_id=%s",(uid,))
        c.execute("INSERT INTO app_audit(user_id,route,status,elapsed_ms) VALUES(%s,%s,200,0)",(request.state.user["id"],f"role-change/{uid}/{body.role}"))
    return {"ok":True}
@audit_router.get("/security/status")
def security_status():
    return {"business_access":os.getenv("BUSINESS_ACCESS_MODE","shared-demo"),"audit":"account-scoped","rate_limit":"per-process"}
