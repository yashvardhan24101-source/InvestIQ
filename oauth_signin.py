"""Provider sign-in for InvestIQ's loopback web app."""
from base64 import urlsafe_b64encode
from hashlib import sha256
import os
import secrets
import time
from typing import Literal
from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import RedirectResponse

from accounts import current, issue_session
from personal import store

router = APIRouter(prefix="/api/account/oauth")
Provider = Literal["google"]
ATTEMPT_TTL = 600
COOKIE = "investiq_oauth"
PROVIDERS = {
    "google": ("https://accounts.google.com/o/oauth2/v2/auth", "openid profile"),
}
DEFAULT_ORIGIN = "http://127.0.0.1:8765"


def configured_origin():
    origin = os.getenv("INVESTIQ_OAUTH_ORIGIN", DEFAULT_ORIGIN).rstrip("/")
    return origin if origin in {DEFAULT_ORIGIN, "http://localhost:8765"} else None


def configuration(provider):
    prefix = f"INVESTIQ_{provider.upper()}"
    client_id = os.getenv(prefix + "_CLIENT_ID", "").strip()
    secret = os.getenv(prefix + "_CLIENT_SECRET", "").strip()
    if not client_id and not secret:
        from oauth_local import load
        client_id,secret=load(provider)
    origin = configured_origin()
    if not client_id or not secret or origin is None:
        return None
    return client_id, secret, origin


def fingerprint(value):
    return sha256(value.encode()).hexdigest()


@router.get("/providers")
def available(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    origin = str(request.base_url).rstrip("/")
    enabled = {}
    for provider in PROVIDERS:
        config = configuration(provider)
        enabled[provider] = bool(config and config[2] == origin)
    return enabled


@router.post("/{provider}/start")
def start(provider: Provider, request: Request, response: Response):
    config = configuration(provider)
    if not config:
        raise HTTPException(503, "This provider has not been configured.")
    client_id, _, origin = config
    if (str(request.base_url).rstrip("/") != origin or request.headers.get("origin") != origin
            or request.headers.get("x-investiq-user") != "guest" or current(request)):
        raise HTTPException(403, "Open the configured InvestIQ sign-in page as a guest.")

    state, browser, nonce = (secrets.token_urlsafe(32) for _ in range(3))
    verifier = secrets.token_urlsafe(48)
    challenge = urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip("=")
    with store() as db:
        db.execute("DELETE FROM oauth_attempts WHERE expires<=? OR browser=?",
                   (int(time.time()), fingerprint(request.cookies.get(COOKIE, ""))))
        db.execute("INSERT INTO oauth_attempts VALUES (?,?,?,?,?,?)",
                   (fingerprint(state), fingerprint(browser), provider, verifier, nonce, int(time.time()) + ATTEMPT_TTL))
    endpoint, scope = PROVIDERS[provider]
    params = dict(client_id=client_id, response_type="code", scope=scope, state=state,
                  code_challenge=challenge, code_challenge_method="S256",
                  redirect_uri=f"{origin}/api/account/oauth/{provider}/callback")
    if provider == "google":
        params["nonce"] = nonce
    response.set_cookie(COOKIE, browser, max_age=ATTEMPT_TTL, path="/api/account/oauth",
                        httponly=True, samesite="lax")
    response.headers["Cache-Control"] = "no-store"
    return {"url": endpoint + "?" + urlencode(params)}


def exchange_identity(provider, config, attempt, code):
    import requests
    from google.auth.exceptions import GoogleAuthError
    from google.auth.transport.requests import Request as GoogleRequest
    from google.oauth2.id_token import verify_oauth2_token

    client_id, secret, origin = config
    params = dict(code=code, grant_type="authorization_code", code_verifier=attempt["verifier"],
                  redirect_uri=f"{origin}/api/account/oauth/{provider}/callback")
    try:
        result = requests.post("https://oauth2.googleapis.com/token",
                               data={**params, "client_id": client_id, "client_secret": secret},
                               timeout=10, allow_redirects=False)
        if result.status_code != 200:
            return None
        verify_request = GoogleRequest()

        def verify_certificates(*args, **kwargs):
            return verify_request(*args, **{**kwargs, "timeout": 10})

        claims = verify_oauth2_token(result.json()["id_token"], verify_certificates, audience=client_id)
        if claims.get("nonce") != attempt["nonce"]:
            raise ValueError("Invalid OpenID Connect nonce.")
        subject, name = claims["sub"], claims.get("name")
        if not isinstance(subject, str) or not 0 < len(subject) <= 255:
            raise ValueError("Invalid identity subject.")
        display_name = " ".join(name.split())[:80] if isinstance(name, str) else ""
        return subject, display_name or "Google account"
    except (GoogleAuthError, requests.RequestException, KeyError, ValueError, TypeError):
        return None


def redirect_result(status):
    target = "/#dashboard" if status == "ok" else f"/?auth={status}#signin"
    response = RedirectResponse(target, status_code=303, headers={"Cache-Control": "no-store",
                                                               "Referrer-Policy": "no-referrer"})
    response.delete_cookie(COOKIE, path="/api/account/oauth", httponly=True, samesite="lax")
    return response


@router.get("/{provider}/callback")
def callback(provider: Provider, request: Request, state: str = "", code: str = "", error: str = ""):
    config = configuration(provider)
    browser = request.cookies.get(COOKIE, "")
    if not config or str(request.base_url).rstrip("/") != config[2] or not state or not browser:
        return redirect_result("expired")
    with store() as db:
        attempt = db.execute("""DELETE FROM oauth_attempts WHERE state=? AND browser=?
            AND provider=? AND expires>? RETURNING verifier,nonce""",
                             (fingerprint(state), fingerprint(browser), provider, int(time.time()))).fetchone()
    if not attempt:
        return redirect_result("expired")
    if error or not code:
        return redirect_result("cancelled" if error == "access_denied" else "failed")
    try:
        identity = exchange_identity(provider, config, attempt, code)
    except ImportError:
        return redirect_result("failed")
    if not identity:
        return redirect_result("failed")
    subject, name = identity
    response = redirect_result("ok")
    with store() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT owner FROM external_identities WHERE provider=? AND subject=?",
                         (provider, subject)).fetchone()
        if row:
            uid = row["owner"]
            db.execute("UPDATE external_identities SET display_name=? WHERE owner=?", (name, uid))
        else:
            username = f"{provider}-{secrets.token_hex(10)}"
            uid = db.execute("INSERT INTO users(name) VALUES(?) RETURNING id", (username,)).fetchone()[0]
            db.execute("INSERT INTO external_identities VALUES(?,?,?,?)", (provider, subject, uid, name))
        issue_session(db, uid, request, response)
    return response
