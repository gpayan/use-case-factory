from __future__ import annotations

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import Settings, get_settings
from .db import get_db
from .models import User


def upsert_user(db: Session, email: str, name: str, settings: Settings) -> User:
    """Find or create the account for a signed-in person and sync the admin role."""
    email = email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email, name=name or email.split("@")[0], role="member")
        db.add(user)
    elif name and user.name != name:
        user.name = name
    if email in settings.admin_email_set:
        user.role = "admin"
    db.commit()
    return user


def email_allowed(email: str, settings: Settings) -> bool:
    domain = email.rsplit("@", 1)[-1].lower()
    return domain in settings.allowed_domains


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    uid = request.session.get("uid")
    user = db.get(User, uid) if uid else None
    if user is None:
        raise HTTPException(status_code=401, detail="Sign in to continue")
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the AI Transformation team can do this")
    return user


__all__ = ["current_user", "require_admin", "upsert_user", "email_allowed", "get_settings"]
