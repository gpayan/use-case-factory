"""The five-step pipeline: which moves are allowed and what each one needs."""

from __future__ import annotations

from datetime import date

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import STAGES, StageEvent, UseCase, User, utcnow


def next_stage(uc: UseCase) -> str | None:
    i = STAGES.index(uc.stage)
    return STAGES[i + 1] if i + 1 < len(STAGES) else None


def blockers(uc: UseCase) -> list[str]:
    """What is still missing before this use-case can move to its next step."""
    missing: list[str] = []
    if uc.stage == "qualification":
        if not uc.sop_url:
            missing.append("Link the SOP Google Doc")
        if not any(v for v in (uc.expected_hours_month, uc.expected_savings_month, uc.expected_revenue_month)):
            missing.append("Quantify the expected ROI")
    elif uc.stage == "prioritization":
        if not uc.priority:
            missing.append("Set a priority")
        if not uc.target_month:
            missing.append("Set a target month")
    elif uc.stage == "development":
        if uc.dev_status != "in_testing":
            missing.append("Move the project to testing first")
        elif not uc.testers:
            missing.append("Add at least one tester")
    return missing


def log(db: Session, uc: UseCase, kind: str, actor: User | None, *, from_stage=None, to_stage=None, note=None) -> None:
    db.add(
        StageEvent(
            use_case=uc,
            kind=kind,
            from_stage=from_stage,
            to_stage=to_stage,
            note=(note or "").strip() or None,
            actor_id=actor.id if actor else None,
        )
    )


def transition(db: Session, uc: UseCase, to_stage: str, actor: User, note: str | None = None) -> UseCase:
    if uc.status != "open":
        raise HTTPException(409, "Reopen this use-case before moving it")
    if to_stage == uc.stage:
        raise HTTPException(409, "The use-case is already at this step")

    cur, new = STAGES.index(uc.stage), STAGES.index(to_stage)
    if new > cur:
        if new != cur + 1:
            raise HTTPException(409, "A use-case moves forward one step at a time")
        missing = blockers(uc)
        if missing:
            raise HTTPException(422, {"message": "Not ready for the next step", "blockers": missing})

    previous = uc.stage
    uc.stage = to_stage
    uc.stage_entered_at = utcnow()

    if to_stage == "prioritization" and uc.rank is None:
        top = db.scalar(select(func.max(UseCase.rank)).where(UseCase.stage == "prioritization"))
        uc.rank = (top or 0) + 1
    if to_stage == "development":
        uc.dev_status = uc.dev_status or "in_development"
    if to_stage == "deployed" and uc.deployed_at is None:
        uc.deployed_at = date.today()

    log(db, uc, "moved", actor, from_stage=previous, to_stage=to_stage, note=note)
    return uc


def set_status(db: Session, uc: UseCase, status: str, actor: User, reason: str | None = None) -> UseCase:
    if status == uc.status:
        return uc
    reason = (reason or "").strip() or None
    if status == "declined" and not reason:
        raise HTTPException(422, "Give a reason so the requester understands the decision")
    uc.status = status
    uc.status_reason = reason if status != "open" else None
    kind = {"open": "reopened", "declined": "declined", "on_hold": "on_hold"}[status]
    log(db, uc, kind, actor, from_stage=uc.stage, to_stage=uc.stage, note=reason)
    return uc
