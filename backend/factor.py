"""Optional authenticator app verification after any primary sign-in."""
import base64
import secrets
import time

from cryptography.hazmat.primitives.hashes import SHA1
from cryptography.hazmat.primitives.twofactor.totp import TOTP
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from accounts import connection, digest, issue_session
from sources import cipher

router = APIRouter(prefix="/auth")


def verify(secret, code, previous):
    generator = TOTP(cipher().decrypt(bytes(secret)), 6, SHA1(), 30)
    current = int(time.time()) // 30
    for step in (current, current-1, current+1):
        if (previous is None or step > previous) and secrets.compare_digest(generator.generate(step*30),code.encode()):
            return step
    return None


class Code(BaseModel):
    code: str = Field(min_length=6,max_length=64)
    challenge: str = Field(default="",max_length=100)


@router.post("/factor/start")
def setup(request: Request, response: Response):
    uid = request.state.user["id"]
    key = secrets.token_bytes(20)
    recovery = secrets.token_hex(16)
    response.headers["Cache-Control"]="no-store"
    with connection() as c:
        if not c.execute("""INSERT INTO pilot_factors(user_id,secret,recovery,expires)
          VALUES(%s,%s,%s,now()+interval '10 minutes')
          ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret,recovery=excluded.recovery,
          attempts=0,expires=excluded.expires WHERE pilot_factors.last_step IS NULL""",
          (uid,cipher().encrypt(key),digest(recovery))).rowcount:
            raise HTTPException(409,"Already enabled")
    return {"key":base64.b32encode(key).decode(),"recovery":recovery}


@router.post("/factor/enable")
def enable(body: Code, request: Request):
    uid=request.state.user["id"]
    with connection() as c:
        row=c.execute("""UPDATE pilot_factors SET attempts=attempts+1 WHERE user_id=%s
          AND last_step IS NULL AND expires>now() AND attempts<5 RETURNING secret""",(uid,)).fetchone()
        step=verify(row[0],body.code,None) if row else None
        if step is not None:
            c.execute("UPDATE pilot_factors SET last_step=%s,expires=NULL,attempts=0 WHERE user_id=%s",(step,uid))
            c.execute("DELETE FROM app_sessions WHERE user_id=%s AND token_hash<>%s",
                      (uid,digest(request.headers["authorization"][7:])))
            return {"ok":True}
    raise HTTPException(400,"Invalid or expired setup. Restart after five attempts.")


@router.post("/factor/disable")
def disable(body: Code, request: Request):
    with connection() as c:
        if not c.execute("DELETE FROM pilot_factors WHERE user_id=%s AND recovery=%s",
                         (request.state.user["id"],digest(body.code))).rowcount:
            raise HTTPException(400,"Enter your recovery key.")
    return {"ok":True}


@router.post("/second-factor")
def finish(body: Code):
    with connection() as c:
        row=c.execute("""UPDATE pilot_factors SET attempts=attempts+1 WHERE challenge=%s
          AND expires>now() AND attempts<5 AND last_step IS NOT NULL
          RETURNING user_id,secret,last_step,recovery""",(digest(body.challenge),)).fetchone()
        if row:
            uid,secret,previous,recovery=row
            if secrets.compare_digest(recovery,digest(body.code)):
                c.execute("DELETE FROM pilot_factors WHERE user_id=%s",(uid,))
                return issue_session(c,uid)
            step=verify(secret,body.code,previous)
            if step is not None:
                c.execute("UPDATE pilot_factors SET challenge=NULL,last_step=%s WHERE user_id=%s",(step,uid))
                return issue_session(c,uid)
    raise HTTPException(401,"Invalid or expired code. Sign in again with a fresh code.")
