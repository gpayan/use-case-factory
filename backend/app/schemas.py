from __future__ import annotations

import re
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Domain = Literal["Publishing", "Sales", "Production", "Support", "Tech"]
RoiLevel = Literal["low", "medium", "high"]
Stage = Literal["identified", "qualification", "prioritization", "development", "deployed"]
Priority = Literal["P1", "P2", "P3"]
Effort = Literal["S", "M", "L", "XL"]
DevStatus = Literal["in_development", "in_testing"]

MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def _clean_url(v: str | None) -> str | None:
    if v is None:
        return None
    v = v.strip()
    if not v:
        return None
    if not re.match(r"^https?://\S+$", v):
        raise ValueError("must be a link starting with http:// or https://")
    return v


def _clean_people(v: list[str] | None) -> list[str] | None:
    if v is None:
        return None
    out: list[str] = []
    for item in v:
        item = " ".join(str(item).split())[:120]
        if item and item.lower() not in {o.lower() for o in out}:
            out.append(item)
    return out[:30]


def _clean_month(v: str | None) -> str | None:
    if v is None or v == "":
        return None
    if not MONTH_RE.match(v):
        raise ValueError("must look like 2027-01")
    return v


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    name: str
    role: str


class MilestoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    due_date: date
    done_at: date | None


class MilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    due_date: date


class MilestoneUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    due_date: date | None = None
    done: bool | None = None


class StageEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    kind: str
    from_stage: str | None
    to_stage: str | None
    note: str | None
    actor: UserOut | None
    created_at: datetime


class UseCaseCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=10, max_length=6000)
    entity: str = Field(min_length=1, max_length=120)
    domain: Domain
    minutes_per_occurrence: int | None = Field(default=None, ge=0, le=100_000)
    occurrences_per_month: int | None = Field(default=None, ge=0, le=1_000_000)
    roi_topline: RoiLevel = "low"
    roi_bottomline: RoiLevel = "low"
    roi_speed: RoiLevel = "low"
    roi_quality: RoiLevel = "low"

    @field_validator("title", "entity", "description")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()


class UseCaseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=160)
    description: str | None = Field(default=None, min_length=10, max_length=6000)
    entity: str | None = Field(default=None, min_length=1, max_length=120)
    domain: Domain | None = None
    minutes_per_occurrence: int | None = Field(default=None, ge=0, le=100_000)
    occurrences_per_month: int | None = Field(default=None, ge=0, le=1_000_000)
    roi_topline: RoiLevel | None = None
    roi_bottomline: RoiLevel | None = None
    roi_speed: RoiLevel | None = None
    roi_quality: RoiLevel | None = None

    sop_url: str | None = None
    contacts: list[str] | None = None
    expected_hours_month: float | None = Field(default=None, ge=0)
    expected_savings_month: float | None = Field(default=None, ge=0)
    expected_revenue_month: float | None = Field(default=None, ge=0)
    minutes_saved_per_run: float | None = Field(default=None, ge=0)
    quality_indicator: str | None = Field(default=None, max_length=200)
    qualification_notes: str | None = Field(default=None, max_length=6000)

    priority: Priority | None = None
    target_month: str | None = None
    effort: Effort | None = None

    dev_status: DevStatus | None = None
    lead: str | None = Field(default=None, max_length=120)
    testers: list[str] | None = None

    deployed_at: date | None = None
    tool_url: str | None = None

    @field_validator("sop_url", "tool_url")
    @classmethod
    def _url(cls, v: str | None) -> str | None:
        return _clean_url(v)

    @field_validator("contacts", "testers")
    @classmethod
    def _people(cls, v: list[str] | None) -> list[str] | None:
        return _clean_people(v)

    @field_validator("target_month")
    @classmethod
    def _month(cls, v: str | None) -> str | None:
        return _clean_month(v)


class UseCaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    entity: str
    domain: str
    minutes_per_occurrence: int | None
    occurrences_per_month: int | None
    roi_topline: str
    roi_bottomline: str
    roi_speed: str
    roi_quality: str
    stage: str
    status: str
    status_reason: str | None
    submitter: UserOut
    created_at: datetime
    updated_at: datetime
    stage_entered_at: datetime

    sop_url: str | None
    contacts: list[str]
    expected_hours_month: float | None
    expected_savings_month: float | None
    expected_revenue_month: float | None
    minutes_saved_per_run: float | None
    quality_indicator: str | None
    qualification_notes: str | None

    priority: str | None
    rank: int | None
    target_month: str | None
    effort: str | None

    dev_status: str | None
    lead: str | None
    testers: list[str]

    deployed_at: date | None
    tool_url: str | None
    api_key_hint: str | None

    milestones: list[MilestoneOut]

    # Computed by the API
    hours_per_month: float | None = None
    next_stage: str | None = None
    blockers: list[str] = []


class UseCaseDetail(UseCaseOut):
    events: list[StageEventOut]


class TransitionIn(BaseModel):
    to_stage: Stage
    note: str | None = Field(default=None, max_length=2000)


class StatusIn(BaseModel):
    status: Literal["open", "declined", "on_hold"]
    reason: str | None = Field(default=None, max_length=2000)


class OrderIn(BaseModel):
    ids: list[int] = Field(max_length=2000)


class MonthlyMetricIn(BaseModel):
    unique_users: int | None = Field(default=None, ge=0)
    runs: int | None = Field(default=None, ge=0)
    token_cost: float | None = Field(default=None, ge=0)
    revenue: float | None = Field(default=None, ge=0)
    other_savings: float | None = Field(default=None, ge=0)
    quality_value: str | None = Field(default=None, max_length=200)
    note: str | None = Field(default=None, max_length=2000)


class IngestEvent(BaseModel):
    user: str = Field(min_length=1, max_length=320)
    runs: int = Field(default=1, ge=0, le=100_000)
    token_cost: float = Field(default=0.0, ge=0)
    tokens: int | None = Field(default=None, ge=0)
    occurred_at: datetime | None = None


class IngestBatch(BaseModel):
    events: list[IngestEvent] = Field(min_length=1, max_length=1000)


class DevLoginIn(BaseModel):
    email: str
