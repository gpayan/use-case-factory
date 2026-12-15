from __future__ import annotations

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import current_user, email_allowed, upsert_user
from ..config import Settings, get_settings
from ..db import get_db
from ..models import User
from ..schemas import DevLoginIn, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])

oauth = OAuth()
_registered = False


def _google(settings: Settings):
    global _registered
    if not _registered:
        oauth.register(
            name="google",
            server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
            client_id=settings.google_client_id,
            client_secret=settings.google_client_secret,
            client_kwargs={"scope": "openid email profile"},
        )
        _registered = True
    return oauth.google


@router.get("/config")
def auth_config(db: Session = Depends(get_db), settings: Settings = Depends(get_settings)):
    """Tells the sign-in screen which method is on. Dev accounts are only listed in dev mode."""
    out: dict = {"mode": settings.auth_mode, "domains": sorted(settings.allowed_domains)}
    if settings.auth_mode == "dev":
        users = db.scalars(select(User).order_by(User.role, User.name)).all()
        out["dev_users"] = [UserOut.model_validate(u).model_dump() for u in users]
    return out


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.post("/dev-login", response_model=UserOut)
def dev_login(
    body: DevLoginIn, request: Request, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)
):
    if settings.auth_mode != "dev":
        raise HTTPException(404, "Not found")
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if user is None:
        raise HTTPException(404, "Unknown demo account")
    request.session["uid"] = user.id
    return user


@router.get("/google/login")
async def google_login(request: Request, settings: Settings = Depends(get_settings)):
    if settings.auth_mode != "google":
        raise HTTPException(404, "Not found")
    base = settings.public_url.rstrip("/") or str(request.base_url).rstrip("/")
    extra = {"prompt": "select_account"}
    if len(settings.allowed_domains) == 1:
        extra["hd"] = next(iter(settings.allowed_domains))
    return await _google(settings).authorize_redirect(request, f"{base}/api/auth/google/callback", **extra)


@router.get("/google/callback")
async def google_callback(request: Request, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)):
    if settings.auth_mode != "google":
        raise HTTPException(404, "Not found")
    try:
        token = await _google(settings).authorize_access_token(request)
    except OAuthError:
        return RedirectResponse("/?auth_error=failed")
    info = token.get("userinfo") or {}
    email = (info.get("email") or "").lower()
    if not email or not info.get("email_verified") or not email_allowed(email, settings):
        return RedirectResponse("/?auth_error=domain")
    user = upsert_user(db, email, info.get("name") or "", settings)
    request.session["uid"] = user.id
    return RedirectResponse("/")


@router.post("/logout")
def logout(request: Request):
    request.session.clear()
    return {"ok": True}
