"""Additional identity methods issue the same revocable sessions as password login."""
import json
import os
import re
import secrets
import time
from threading import Lock
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from webauthn import (
    generate_authentication_options, generate_registration_options, options_to_json,
    verify_authentication_response, verify_registration_response,
)
from webauthn.helpers import bytes_to_base64url
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria, ResidentKeyRequirement, UserVerificationRequirement,
)
from accounts import connection, password_hash, session, signup_enabled
from config import CORS_ORIGINS

router = APIRouter(prefix="/auth")
PUBLIC = {"/auth/second-factor", "/auth/options", "/auth/passkey/start", "/auth/passkey/login", "/auth/google"}
# One Uvicorn worker. Expired or lost challenges must be restarted.
_pending = {}
_lock = Lock()


def origin(request):
    value = request.headers.get("origin")
    if value not in CORS_ORIGINS or not value.startswith(("https://", "http://localhost:")):
        raise HTTPException(403, "Untrusted sign-in origin.")
    return value


def issue(kind, site, uid=None):
    with _lock:
        now = time.monotonic()
        for nonce in [n for n, entry in _pending.items() if entry[0] < now]:
            del _pending[nonce]
        if len(_pending) >= 1500:
            raise HTTPException(429, "Too many sign-in requests.")
        challenge = secrets.token_bytes(32)
        _pending[bytes_to_base64url(challenge)] = (now+300, kind, site, uid, challenge)
        return challenge


def consume(nonce, kind, site, uid=None):
    with _lock:
        entry = _pending.pop(nonce, None)
    if not entry or entry[0] < time.monotonic() or entry[1:4] != (kind, site, uid):
        raise HTTPException(401, "Sign-in expired. Please try again.")
    return entry[-1]


def google_id():
    value = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    return value if re.fullmatch(r"[0-9]+-[a-zA-Z0-9]+\.apps\.googleusercontent\.com", value) else None


@router.get("/options")
def options(request: Request):
    site = origin(request)
    return {"google": google_id(), "nonce": bytes_to_base64url(issue("google", site)) if google_id() else None}


class GoogleToken(BaseModel):
    credential: str = Field(max_length=8192)


@router.post("/google")
def google_login(body: GoogleToken, request: Request):
    from google.auth.transport.requests import Request as GoogleRequest
    from google.oauth2.id_token import verify_oauth2_token
    site = origin(request)
    client = google_id()
    if not client:
        raise HTTPException(503, "Google sign-in is not configured.")
    try:
        claims = verify_oauth2_token(body.credential, GoogleRequest(), client)
        if claims.get("email_verified") is not True or not claims.get("sub") or not claims.get("email"):
            raise ValueError()
        email = claims["email"].strip().lower()
        consume(claims.get("nonce"), "google", site)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(401, "Unable to verify Google sign-in.") from None
    with connection() as c:
        c.execute("SELECT pg_advisory_xact_lock(720802)")
        existing = c.execute("SELECT user_id FROM app_identities WHERE provider='google' AND subject=%s", (claims["sub"],)).fetchone()
        if existing:
            return session(c, existing[0])
        if not signup_enabled():
            raise HTTPException(403, "Registration is disabled.")
        # Password accounts have no proof of mailbox ownership. Never auto-link by email.
        if c.execute("SELECT 1 FROM app_users WHERE email=%s", (email,)).fetchone():
            raise HTTPException(409, "Use your existing sign-in method for this email.")
        if c.execute("SELECT count(*) FROM app_users").fetchone()[0] >= int(os.getenv("MAX_REGISTERED_USERS", "25")):
            raise HTTPException(403, "Registration capacity reached.")
        uid = c.execute("""INSERT INTO app_users(email,name,salt,password_hash,role)
            VALUES(%s,%s,%s,%s,'viewer') RETURNING id""",
            (email, (claims.get("name") or email.split("@")[0])[:80], secrets.token_hex(16), secrets.token_hex(64))).fetchone()[0]
        c.execute("INSERT INTO app_identities(provider,subject,user_id) VALUES('google',%s,%s)", (claims["sub"],uid))
        return session(c, uid)


class Password(BaseModel):
    password: str = Field(min_length=10, max_length=128)


class Response(BaseModel):
    challenge: str = Field(max_length=100)
    credential: dict


@router.post("/passkey/enroll")
def enroll(body: Password, request: Request):
    site = origin(request)
    user = request.state.user
    with connection() as c:
        salt, expected = c.execute("SELECT salt,password_hash FROM app_users WHERE id=%s",(user["id"],)).fetchone()
        if not secrets.compare_digest(password_hash(body.password,salt), expected):
            raise HTTPException(401, "Confirm your current password.")
    return json.loads(options_to_json(generate_registration_options(
        rp_id=urlparse(site).hostname, rp_name="DataPilot AI", user_name=user["email"],
        user_id=str(user["id"]).encode(), challenge=issue("enroll",site,user["id"]),
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.REQUIRED, user_verification=UserVerificationRequirement.REQUIRED))))


@router.post("/passkey/save")
def save(body: Response, request: Request):
    site = origin(request)
    uid = request.state.user["id"]
    expected = consume(body.challenge,"enroll",site,uid)
    try:
        verified = verify_registration_response(credential=body.credential,expected_challenge=expected,
            expected_rp_id=urlparse(site).hostname,expected_origin=site,require_user_verification=True)
    except Exception:
        raise HTTPException(400, "Passkey registration failed.") from None
    with connection() as c:
        c.execute("""INSERT INTO app_identities(provider,subject,user_id,public_key,sign_count)
            VALUES('passkey',%s,%s,%s,%s) ON CONFLICT(user_id,provider) DO UPDATE SET
            subject=excluded.subject,public_key=excluded.public_key,sign_count=excluded.sign_count""",
            (bytes_to_base64url(verified.credential_id),uid,verified.credential_public_key,verified.sign_count))
    return {"ok": True}


@router.post("/passkey/start")
def start(request: Request):
    site = origin(request)
    return json.loads(options_to_json(generate_authentication_options(rp_id=urlparse(site).hostname,
        challenge=issue("login",site),user_verification=UserVerificationRequirement.REQUIRED)))


@router.post("/passkey/login")
def login(body: Response, request: Request):
    site = origin(request)
    expected = consume(body.challenge,"login",site)
    subject = body.credential.get("id")
    if not isinstance(subject,str):
        raise HTTPException(401, "Invalid passkey.")
    with connection() as c:
        row = c.execute("""SELECT user_id,public_key,sign_count FROM app_identities
            WHERE provider='passkey' AND subject=%s FOR UPDATE""",(subject,)).fetchone()
        if not row:
            raise HTTPException(401, "Passkey not registered.")
        try:
            result = verify_authentication_response(credential=body.credential,expected_challenge=expected,
                expected_rp_id=urlparse(site).hostname,expected_origin=site,credential_public_key=row[1],
                credential_current_sign_count=row[2],require_user_verification=True)
            if bytes_to_base64url(result.credential_id) != subject:
                raise ValueError()
        except Exception:
            raise HTTPException(401, "Passkey verification failed.") from None
        c.execute("UPDATE app_identities SET sign_count=%s WHERE provider='passkey' AND subject=%s",(result.new_sign_count,subject))
        return session(c,row[0])
