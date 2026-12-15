from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..auth import current_user, require_admin
from ..config import Settings, get_settings
from ..db import get_db
from ..models import DOMAINS, STAGES, Milestone, UseCase, User
from ..schemas import (
    MilestoneCreate,
    MilestoneOut,
    MilestoneUpdate,
    OrderIn,
    StatusIn,
    TransitionIn,
    UseCaseCreate,
    UseCaseDetail,
    UseCaseOut,
    UseCaseUpdate,
    UserOut,
)
from ..services import stages

router = APIRouter(prefix="/api", tags=["use-cases"])

IDENTIFICATION_FIELDS = {
    "title",
    "description",
    "entity",
    "domain",
    "minutes_per_occurrence",
    "occurrences_per_month",
    "roi_topline",
    "roi_bottomline",
    "roi_speed",
    "roi_quality",
}
NOT_NULLABLE = IDENTIFICATION_FIELDS - {"minutes_per_occurrence", "occurrences_per_month"}


def serialize(uc: UseCase, detail: bool = False):
    model = UseCaseDetail if detail else UseCaseOut
    out = model.model_validate(uc)
    if uc.minutes_per_occurrence is not None and uc.occurrences_per_month is not None:
        out.hours_per_month = round(uc.minutes_per_occurrence * uc.occurrences_per_month / 60, 1)
    out.next_stage = stages.next_stage(uc)
    out.blockers = stages.blockers(uc)
    return out


def get_or_404(db: Session, use_case_id: int) -> UseCase:
    uc = db.get(UseCase, use_case_id)
    if uc is None:
        raise HTTPException(404, "Use-case not found")
    return uc


@router.get("/meta")
def meta(db: Session = Depends(get_db), _: User = Depends(current_user), settings: Settings = Depends(get_settings)):
    counts = {s: {"open": 0, "archived": 0} for s in STAGES}
    q = select(UseCase.stage, UseCase.status, func.count()).group_by(UseCase.stage, UseCase.status)
    for stage, status, n in db.execute(q):
        counts[stage]["open" if status == "open" else "archived"] += n
    entities = db.scalars(select(UseCase.entity).distinct().order_by(UseCase.entity)).all()
    return {
        "domains": DOMAINS,
        "stages": STAGES,
        "counts": counts,
        "entities": entities,
        "hourly_cost": settings.hourly_cost,
    }


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db), _: User = Depends(current_user)):
    return db.scalars(select(User).order_by(User.name)).all()


@router.get("/use-cases", response_model=list[UseCaseOut])
def list_use_cases(
    stage: str | None = Query(default=None),
    status: str = Query(default="open", pattern="^(open|archived|all)$"),
    q: str | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(current_user),
):
    query = select(UseCase)
    if stage:
        if stage not in STAGES:
            raise HTTPException(422, "Unknown stage")
        query = query.where(UseCase.stage == stage)
    if status == "open":
        query = query.where(UseCase.status == "open")
    elif status == "archived":
        query = query.where(UseCase.status != "open")
    if q:
        like = f"%{q.strip()}%"
        query = query.where(or_(UseCase.title.ilike(like), UseCase.description.ilike(like), UseCase.entity.ilike(like)))
    if stage == "prioritization":
        query = query.order_by(UseCase.rank.is_(None), UseCase.rank, UseCase.id)
    else:
        query = query.order_by(UseCase.stage_entered_at.desc(), UseCase.id.desc())
    return [serialize(uc) for uc in db.scalars(query).unique()]


@router.post("/use-cases", response_model=UseCaseDetail, status_code=201)
def create_use_case(body: UseCaseCreate, db: Session = Depends(get_db), user: User = Depends(current_user)):
    uc = UseCase(**body.model_dump(), submitter_id=user.id, contacts=[], testers=[])
    db.add(uc)
    stages.log(db, uc, "created", user, to_stage="identified")
    db.commit()
    db.refresh(uc)
    return serialize(uc, detail=True)


@router.get("/use-cases/{use_case_id}", response_model=UseCaseDetail)
def get_use_case(use_case_id: int, db: Session = Depends(get_db), _: User = Depends(current_user)):
    return serialize(get_or_404(db, use_case_id), detail=True)


@router.patch("/use-cases/{use_case_id}", response_model=UseCaseDetail)
def update_use_case(
    use_case_id: int, body: UseCaseUpdate, db: Session = Depends(get_db), user: User = Depends(current_user)
):
    uc = get_or_404(db, use_case_id)
    changes = body.model_dump(exclude_unset=True)

    if user.role != "admin":
        # Requesters can refine their own idea until the team picks it up.
        own_open_idea = uc.submitter_id == user.id and uc.stage == "identified" and uc.status == "open"
        if not own_open_idea or not set(changes) <= IDENTIFICATION_FIELDS:
            raise HTTPException(403, "Only the AI Transformation team can edit this")

    for key in NOT_NULLABLE & set(changes):
        if changes[key] is None:
            raise HTTPException(422, f"{key} cannot be empty")

    new_status = changes.get("dev_status", uc.dev_status)
    new_testers = changes.get("testers", uc.testers)
    if "dev_status" in changes and new_status == "in_testing" and not new_testers:
        raise HTTPException(422, "Add at least one tester before moving to testing")
    if "dev_status" in changes and changes["dev_status"] is None and uc.stage in ("development", "deployed"):
        changes.pop("dev_status")

    for key, value in changes.items():
        if key in ("contacts", "testers") and value is None:
            value = []
        setattr(uc, key, value)
    db.commit()
    db.refresh(uc)
    return serialize(uc, detail=True)


@router.delete("/use-cases/{use_case_id}", status_code=204)
def delete_use_case(use_case_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    db.delete(get_or_404(db, use_case_id))
    db.commit()


@router.post("/use-cases/{use_case_id}/transition", response_model=UseCaseDetail)
def transition(
    use_case_id: int, body: TransitionIn, db: Session = Depends(get_db), user: User = Depends(require_admin)
):
    uc = get_or_404(db, use_case_id)
    stages.transition(db, uc, body.to_stage, user, body.note)
    db.commit()
    db.refresh(uc)
    return serialize(uc, detail=True)


@router.post("/use-cases/{use_case_id}/status", response_model=UseCaseDetail)
def set_status(use_case_id: int, body: StatusIn, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    uc = get_or_404(db, use_case_id)
    stages.set_status(db, uc, body.status, user, body.reason)
    db.commit()
    db.refresh(uc)
    return serialize(uc, detail=True)


@router.put("/prioritization/order", status_code=204)
def reorder(body: OrderIn, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    """Persist the ranking of the prioritization backlog (first id = rank 1)."""
    items = {
        uc.id: uc for uc in db.scalars(select(UseCase).where(UseCase.stage == "prioritization")).unique()
    }
    rank = 0
    for use_case_id in body.ids:
        if use_case_id in items:
            rank += 1
            items.pop(use_case_id).rank = rank
    # Anything not mentioned keeps its relative order after the listed ones.
    for uc in sorted(items.values(), key=lambda u: (u.rank is None, u.rank or 0, u.id)):
        rank += 1
        uc.rank = rank
    db.commit()


# --- Milestones -----------------------------------------------------------


@router.post("/use-cases/{use_case_id}/milestones", response_model=MilestoneOut, status_code=201)
def add_milestone(
    use_case_id: int, body: MilestoneCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)
):
    uc = get_or_404(db, use_case_id)
    m = Milestone(use_case_id=uc.id, title=body.title.strip(), due_date=body.due_date)
    db.add(m)
    db.commit()
    db.refresh(m)
    return m


@router.patch("/milestones/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    milestone_id: int, body: MilestoneUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)
):
    m = db.get(Milestone, milestone_id)
    if m is None:
        raise HTTPException(404, "Milestone not found")
    if body.title is not None:
        m.title = body.title.strip()
    if body.due_date is not None:
        m.due_date = body.due_date
    if body.done is not None:
        m.done_at = (m.done_at or date.today()) if body.done else None
    db.commit()
    db.refresh(m)
    return m


@router.delete("/milestones/{milestone_id}", status_code=204)
def delete_milestone(milestone_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    m = db.get(Milestone, milestone_id)
    if m is None:
        raise HTTPException(404, "Milestone not found")
    db.delete(m)
    db.commit()
