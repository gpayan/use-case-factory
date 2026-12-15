from __future__ import annotations

from datetime import date, datetime, timezone

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

DOMAINS = ["Publishing", "Sales", "Production", "Support", "Tech"]
ROI_LEVELS = ["low", "medium", "high"]
STAGES = ["identified", "qualification", "prioritization", "development", "deployed"]
STATUSES = ["open", "declined", "on_hold"]
PRIORITIES = ["P1", "P2", "P3"]
EFFORTS = ["S", "M", "L", "XL"]
DEV_STATUSES = ["in_development", "in_testing"]


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(16), default="member")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class UseCase(Base):
    __tablename__ = "use_cases"

    id: Mapped[int] = mapped_column(primary_key=True)

    # Step 1 - identification
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    entity: Mapped[str] = mapped_column(String(120), index=True)
    domain: Mapped[str] = mapped_column(String(32), index=True)
    minutes_per_occurrence: Mapped[int | None] = mapped_column(Integer, nullable=True)
    occurrences_per_month: Mapped[int | None] = mapped_column(Integer, nullable=True)
    roi_topline: Mapped[str] = mapped_column(String(8), default="low")
    roi_bottomline: Mapped[str] = mapped_column(String(8), default="low")
    roi_speed: Mapped[str] = mapped_column(String(8), default="low")
    roi_quality: Mapped[str] = mapped_column(String(8), default="low")

    stage: Mapped[str] = mapped_column(String(24), default="identified", index=True)
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)
    status_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitter_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
    stage_entered_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    # Step 2 - qualification
    sop_url: Mapped[str | None] = mapped_column(String(600), nullable=True)
    contacts: Mapped[list[str]] = mapped_column(JSON, default=list)
    expected_hours_month: Mapped[float | None] = mapped_column(Float, nullable=True)
    expected_savings_month: Mapped[float | None] = mapped_column(Float, nullable=True)
    expected_revenue_month: Mapped[float | None] = mapped_column(Float, nullable=True)
    minutes_saved_per_run: Mapped[float | None] = mapped_column(Float, nullable=True)
    quality_indicator: Mapped[str | None] = mapped_column(String(200), nullable=True)
    qualification_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Step 3 - prioritization
    priority: Mapped[str | None] = mapped_column(String(4), nullable=True)
    rank: Mapped[int | None] = mapped_column(Integer, nullable=True)
    target_month: Mapped[str | None] = mapped_column(String(7), nullable=True)  # YYYY-MM
    effort: Mapped[str | None] = mapped_column(String(4), nullable=True)

    # Step 4 - development
    dev_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    lead: Mapped[str | None] = mapped_column(String(120), nullable=True)
    testers: Mapped[list[str]] = mapped_column(JSON, default=list)

    # Step 5 - deployed
    deployed_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    tool_url: Mapped[str | None] = mapped_column(String(600), nullable=True)
    api_key_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    api_key_hint: Mapped[str | None] = mapped_column(String(16), nullable=True)

    submitter: Mapped[User] = relationship(lazy="joined")
    milestones: Mapped[list[Milestone]] = relationship(
        back_populates="use_case", cascade="all, delete-orphan", order_by="Milestone.due_date", lazy="selectin"
    )
    events: Mapped[list[StageEvent]] = relationship(
        back_populates="use_case", cascade="all, delete-orphan", order_by="StageEvent.created_at.desc()"
    )
    usage_events: Mapped[list[UsageEvent]] = relationship(cascade="all, delete-orphan")
    monthly_metrics: Mapped[list[MonthlyMetric]] = relationship(cascade="all, delete-orphan")


class Milestone(Base):
    __tablename__ = "milestones"

    id: Mapped[int] = mapped_column(primary_key=True)
    use_case_id: Mapped[int] = mapped_column(ForeignKey("use_cases.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    due_date: Mapped[date] = mapped_column(Date)
    done_at: Mapped[date | None] = mapped_column(Date, nullable=True)

    use_case: Mapped[UseCase] = relationship(back_populates="milestones")


class StageEvent(Base):
    """Activity log: creation, stage moves and status changes."""

    __tablename__ = "stage_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    use_case_id: Mapped[int] = mapped_column(ForeignKey("use_cases.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(16))  # created | moved | declined | on_hold | reopened
    from_stage: Mapped[str | None] = mapped_column(String(24), nullable=True)
    to_stage: Mapped[str | None] = mapped_column(String(24), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    use_case: Mapped[UseCase] = relationship(back_populates="events")
    actor: Mapped[User | None] = relationship(lazy="joined")


class UsageEvent(Base):
    """One usage record pushed by a deployed workflow through the ingestion API."""

    __tablename__ = "usage_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    use_case_id: Mapped[int] = mapped_column(ForeignKey("use_cases.id", ondelete="CASCADE"), index=True)
    user_hash: Mapped[str] = mapped_column(String(64))
    occurred_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    month: Mapped[str] = mapped_column(String(7), index=True)  # YYYY-MM, derived from occurred_at
    runs: Mapped[int] = mapped_column(Integer, default=1)
    token_cost: Mapped[float] = mapped_column(Float, default=0.0)
    tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)


class MonthlyMetric(Base):
    """Figures entered by hand for one project and one month.

    unique_users / runs / token_cost override what the ingestion API reported
    for that month when set. revenue and other_savings only exist here.
    """

    __tablename__ = "monthly_metrics"
    __table_args__ = (UniqueConstraint("use_case_id", "month"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    use_case_id: Mapped[int] = mapped_column(ForeignKey("use_cases.id", ondelete="CASCADE"), index=True)
    month: Mapped[str] = mapped_column(String(7))
    unique_users: Mapped[int | None] = mapped_column(Integer, nullable=True)
    runs: Mapped[int | None] = mapped_column(Integer, nullable=True)
    token_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    revenue: Mapped[float | None] = mapped_column(Float, nullable=True)
    other_savings: Mapped[float | None] = mapped_column(Float, nullable=True)
    quality_value: Mapped[str | None] = mapped_column(String(200), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
