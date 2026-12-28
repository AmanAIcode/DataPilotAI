import os, hashlib, secrets, time, json, sqlite3
from pathlib import Path
from typing import Literal
import psycopg
from pooling import pooled
from psycopg.types.json import Jsonb
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from config import CORS_ORIGINS

router = APIRouter()
def connection():
    if not os.getenv("APP_DB_PASSWORD"):
        raise HTTPException(503, "Configure the application database first.")
    return pooled("app",host=os.getenv("DB_HOST","localhost"), port=int(os.getenv("DB_PORT","5432")), dbname=os.getenv("APP_DB_NAME","datapilot_app"), user=os.getenv("APP_DB_USER","datapilot_app_user"), password=os.environ["APP_DB_PASSWORD"], connect_timeout=5, sslmode=os.getenv("DB_SSLMODE","prefer"))

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()

def account(request: Request):
    token=request.headers.get("Authorization","")
    if not token.startswith("Bearer "):
        raise HTTPException(401,"Sign in required")
    with connection() as c:
        row=c.execute("SELECT u.id,u.email,u.name,u.workspace,u.role FROM app_users u JOIN app_sessions s ON s.user_id=u.id WHERE s.token_hash=%s AND s.expires_at>now()", (digest(token[7:]),)).fetchone()
    if not row:
        raise HTTPException(401,"Session expired")
    return dict(zip(("id","email","name","workspace","role"),row))

class Credentials(BaseModel):
    email: str = Field(min_length=3,max_length=254)
    password: str = Field(min_length=10,max_length=128)
    name: str = Field(default="",max_length=80)

def session(c, uid):
    token=secrets.token_urlsafe(32)
    c.execute("DELETE FROM app_sessions WHERE expires_at<=now()")
    c.execute("INSERT INTO app_sessions(token_hash,user_id,expires_at) VALUES (%s,%s,now()+interval '12 hours')",(digest(token),uid))
    return {"token":token}

def signup_enabled():
    return os.getenv("ALLOW_SIGNUP", "true").lower() == "true"


@router.post("/auth/signup")
def signup(body: Credentials):
    if not signup_enabled():
        raise HTTPException(403,"Registration is disabled")
    email=body.email.strip().lower()
    if email.count("@")!=1 or not all(email.split("@")) or any(ch.isspace() for ch in email):
        raise HTTPException(400,"Enter a valid email")
    salt=secrets.token_hex(16)
    try:
        with connection() as c:
            c.execute("SELECT pg_advisory_xact_lock(720802)")
            if c.execute("SELECT count(*) FROM app_users").fetchone()[0]>=int(os.getenv("MAX_REGISTERED_USERS","25")):
                raise HTTPException(403,"Registration capacity reached.")
            uid=c.execute("INSERT INTO app_users(email,name,salt,password_hash,role) VALUES (%s,%s,%s,%s,%s) RETURNING id",(email,body.name.strip() or email.split("@")[0],salt,password_hash(body.password,salt),"analyst" if os.getenv("BUSINESS_ACCESS_MODE","shared-demo")=="shared-demo" else "viewer")).fetchone()[0]
            return session(c,uid)
    except psycopg.errors.UniqueViolation:
        raise HTTPException(409,"Account already exists")

@router.post("/auth/login")
def login(body: Credentials):
    with connection() as c:
        row=c.execute("SELECT id,salt,password_hash FROM app_users WHERE email=%s",(body.email.strip().lower(),)).fetchone()
        computed=password_hash(body.password,row[1] if row else "00"*16)
        if not row or not secrets.compare_digest(computed,row[2]):
            raise HTTPException(401,"Invalid credentials")
        return session(c,row[0])

@router.get("/auth/me")
def me(request: Request):
    return {**request.state.user, **request.state.capabilities}

@router.post("/auth/logout")
def logout(request: Request):
    account(request)
    with connection() as c:
        c.execute("DELETE FROM app_sessions WHERE token_hash=%s",(digest(request.headers["Authorization"][7:]),))
    return {"ok":True}

class Profile(BaseModel):
    name: str=Field(min_length=1,max_length=80)
    workspace: str=Field(min_length=1,max_length=80)

@router.post("/auth/profile")
def profile(body: Profile, request: Request):
    user=account(request)
    with connection() as c:
        c.execute("UPDATE app_users SET name=%s,workspace=%s WHERE id=%s",(body.name.strip(),body.workspace.strip(),user["id"]))
    return {**account(request), **request.state.capabilities}

@router.post("/auth/import-history")
def import_history(request: Request):
    user=account(request)
    if os.getenv("ALLOW_LEGACY_HISTORY_IMPORT","false").lower()!="true":
        raise HTTPException(403,"Legacy import is disabled")
    path=Path(os.getenv("DATAPILOT_HISTORY_PATH",str(Path.home()/".datapilot"/"history.sqlite3")))
    if not path.is_file():
        return {"imported":0}
    with connection() as c:
        c.execute("SELECT pg_advisory_xact_lock(8042026)")
        if c.execute("SELECT 1 FROM app_imports WHERE name='legacy'").fetchone():
            raise HTTPException(409,"Legacy history already imported")
        old=sqlite3.connect(path.as_uri()+"?mode=ro",uri=True)
        try:
            rows=old.execute("SELECT id,created,payload,favorite FROM history").fetchall()
        finally:
            old.close()
        for i,t,p,f in rows:
            c.execute("INSERT INTO app_history(id,user_id,mode,created,payload,favorite) VALUES (%s,%s,'analytics',%s,%s,%s) ON CONFLICT DO NOTHING",(i,user["id"],t,Jsonb(json.loads(p)),bool(f)))
        c.execute("INSERT INTO app_imports(name) VALUES ('legacy')")
    return {"imported":len(rows)}
