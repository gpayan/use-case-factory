from __future__ import annotations

import hashlib
import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth import current_user, require_admin
from ..config import Settings, get_settings
from ..db import get_db
from ..models import MonthlyMetric, UsageEvent, UseCase, User, utcnow
from ..schemas import MONTH_RE, IngestBatch, IngestEvent, MonthlyMetricIn
from ..services import metrics
from .use_cases import get_or_404

router = APIRouter(prefix="/api", tags=["metrics"])


def _check_month(value: str) -> str:
    if not MONTH_RE.match(value):
        raise HTTPException(422, "Months look like 2027-01")
    return value


def hash_key(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def hash_user(user: str, settings: Settings) -> str:
    """People are counted, not stored: only a salted hash of the identifier is kept."""
    return hashlib.sha256(f"{settings.secret_key}:{user.strip().lower()}".encode()).hexdigest()


# --- Dashboard ------------------------------------------------------------


@router.get("/dashboard/summary")
def dashboard_summary(
    start: str | None = Query(default=None, alias="from"),
    end: str | None = Query(default=None, alias="to"),
    db: Session = Depends(get_db),
    _: User = Depends(current_user),
    settings: Settings = Depends(get_settings),
):
    this_month = metrics.month_of(date.today())
    end = _check_month(end) if end else this_month
    if start:
        start = _check_month(start)
    else:
        first = db.scalar(select(func.min(UseCase.deployed_at)).where(UseCase.stage == "deployed"))
        start = metrics.month_of(first) if first else end
    if start > end:
        raise HTTPException(422, "The period starts after it ends")
    if len(metrics.months_between(start, end)) > 120:
        raise HTTPException(422, "Pick a period of 10 years or less")

    out = metrics.summarize(db, start, end, settings.hourly_cost)
    # Same-length period just before, for "vs previous period" deltas.
    span = len(out["period"]["months"])
    prev_end = metrics.shift_month(start, -1)
    prev_start = metrics.shift_month(start, -span)
    first_live = db.scalar(
        select(func.min(UseCase.deployed_at)).where(UseCase.stage == "deployed", UseCase.status == "open")
    )
    comparable = first_live is not None and metrics.month_of(first_live) <= prev_start
    # Comparing with a period before the first deployment would only show meaningless jumps.
    out["previous"] = (
        metrics.summarize(db, prev_start, prev_end, settings.hourly_cost)["totals"] if comparable else None
    )
    return out


# --- Per-project monthly figures -------------------------------------------


@router.get("/use-cases/{use_case_id}/metrics")
def project_metrics(
    use_case_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(current_user),
    settings: Settings = Depends(get_settings),
):
    uc = get_or_404(db, use_case_id)
    end = metrics.month_of(date.today())
    start = metrics.month_of(uc.deployed_at) if uc.deployed_at else end
    first_event = db.scalar(select(func.min(UsageEvent.month)).where(UsageEvent.use_case_id == uc.id))
    first_manual = db.scalar(select(func.min(MonthlyMetric.month)).where(MonthlyMetric.use_case_id == uc.id))
    start = min([m for m in (start, first_event, first_manual) if m])
    start = max(start, metrics.shift_month(end, -35))
    rows = metrics.project_months(db, [uc], start, end, settings.hourly_cost)[uc.id]
    return {
        "hourly_cost": settings.hourly_cost,
        "minutes_saved_per_run": uc.minutes_saved_per_run,
        "months": [rows[m].to_dict() for m in sorted(rows, reverse=True)],
    }


@router.put("/use-cases/{use_case_id}/metrics/{month}")
def set_month(
    use_case_id: int,
    month: str,
    body: MonthlyMetricIn,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    uc = get_or_404(db, use_case_id)
    _check_month(month)
    if uc.stage != "deployed":
        raise HTTPException(409, "Figures can be entered once the project is deployed")
    row = db.scalar(select(MonthlyMetric).where(MonthlyMetric.use_case_id == uc.id, MonthlyMetric.month == month))
    values = body.model_dump()
    for k in ("quality_value", "note"):
        values[k] = (values[k] or "").strip() or None
    if all(v is None for v in values.values()):
        if row is not None:
            db.delete(row)
        db.commit()
        return {"ok": True}
    if row is None:
        row = MonthlyMetric(use_case_id=uc.id, month=month)
        db.add(row)
    for k, v in values.items():
        setattr(row, k, v)
    db.commit()
    return {"ok": True}


# --- Ingestion API ----------------------------------------------------------


@router.post("/use-cases/{use_case_id}/api-key")
def rotate_api_key(use_case_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    """Create (or replace) the project's ingestion key. The key is shown once."""
    uc = get_or_404(db, use_case_id)
    if uc.stage not in ("development", "deployed"):
        raise HTTPException(409, "Keys are available from the development step")
    key = "ucf_" + secrets.token_urlsafe(32)
    uc.api_key_hash = hash_key(key)
    uc.api_key_hint = key[:8]
    db.commit()
    return {"api_key": key, "hint": uc.api_key_hint}


@router.delete("/use-cases/{use_case_id}/api-key", status_code=204)
def revoke_api_key(use_case_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    uc = get_or_404(db, use_case_id)
    uc.api_key_hash = None
    uc.api_key_hint = None
    db.commit()


@router.post("/ingest/events", status_code=202)
def ingest(
    body: IngestEvent | IngestBatch,
    x_api_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Called by deployed workflows. Authenticated by the project's key, not by a person."""
    if not x_api_key:
        raise HTTPException(401, "Missing X-API-Key header")
    uc = db.scalar(select(UseCase).where(UseCase.api_key_hash == hash_key(x_api_key)))
    if uc is None:
        raise HTTPException(401, "Unknown API key")

    events = body.events if isinstance(body, IngestBatch) else [body]
    now = utcnow()
    for e in events:
        when = e.occurred_at
        if when is None:
            when = now
        elif when.tzinfo is not None:
            when = when.astimezone(timezone.utc).replace(tzinfo=None)
        if when > now + timedelta(days=1):
            raise HTTPException(422, "occurred_at is in the future")
        db.add(
            UsageEvent(
                use_case_id=uc.id,
                user_hash=hash_user(e.user, settings),
                occurred_at=when,
                month=f"{when.year:04d}-{when.month:02d}",
                runs=e.runs,
                token_cost=e.token_cost,
                tokens=e.tokens,
            )
        )
    db.commit()
    return {"accepted": len(events), "use_case_id": uc.id}


__all__ = ["router", "hash_user", "hash_key", "datetime"]
