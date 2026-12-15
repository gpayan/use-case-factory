"""Usage and gains for deployed projects.

For each project and month:
  runs / token cost / unique users  = manual value if entered, else what the ingestion API reported
  hours saved    = runs x minutes saved per run / 60          (Speed)
  savings        = hours saved x hourly cost + other savings  (Bottom-line)
  revenue        = entered by hand                            (Top-line)
  gains          = savings + revenue
  net gain       = gains - token cost
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import asdict, dataclass, field
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import MonthlyMetric, UsageEvent, UseCase


def month_of(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def shift_month(month: str, delta: int) -> str:
    y, m = int(month[:4]), int(month[5:7])
    idx = y * 12 + (m - 1) + delta
    return f"{idx // 12:04d}-{idx % 12 + 1:02d}"


def months_between(start: str, end: str) -> list[str]:
    out, cur = [], start
    while cur <= end:
        out.append(cur)
        cur = shift_month(cur, 1)
    return out


@dataclass
class MonthRow:
    month: str
    unique_users: int = 0
    runs: int = 0
    token_cost: float = 0.0
    hours_saved: float = 0.0
    time_savings: float = 0.0
    other_savings: float = 0.0
    savings: float = 0.0
    revenue: float = 0.0
    gains: float = 0.0
    net_gain: float = 0.0
    quality_value: str | None = None
    note: str | None = None
    reported: dict = field(default_factory=dict)  # from the ingestion API
    manual: dict = field(default_factory=dict)  # entered by hand

    def to_dict(self) -> dict:
        return asdict(self)


def project_months(
    db: Session, use_cases: list[UseCase], start: str, end: str, hourly_cost: float
) -> dict[int, dict[str, MonthRow]]:
    """Return {use_case_id: {month: MonthRow}} for every month in [start, end]."""
    ids = [u.id for u in use_cases]
    months = months_between(start, end)
    if not ids or not months:
        return {i: {} for i in ids}

    reported: dict[tuple[int, str], dict] = {}
    q = (
        select(
            UsageEvent.use_case_id,
            UsageEvent.month,
            func.coalesce(func.sum(UsageEvent.runs), 0),
            func.coalesce(func.sum(UsageEvent.token_cost), 0.0),
            func.count(func.distinct(UsageEvent.user_hash)),
        )
        .where(UsageEvent.use_case_id.in_(ids), UsageEvent.month >= start, UsageEvent.month <= end)
        .group_by(UsageEvent.use_case_id, UsageEvent.month)
    )
    for uc_id, month, runs, cost, users in db.execute(q):
        reported[(uc_id, month)] = {"runs": int(runs), "token_cost": float(cost), "unique_users": int(users)}

    manual: dict[tuple[int, str], MonthlyMetric] = {}
    mq = select(MonthlyMetric).where(
        MonthlyMetric.use_case_id.in_(ids), MonthlyMetric.month >= start, MonthlyMetric.month <= end
    )
    for row in db.scalars(mq):
        manual[(row.use_case_id, row.month)] = row

    out: dict[int, dict[str, MonthRow]] = {}
    for uc in use_cases:
        per_run = (uc.minutes_saved_per_run or 0) / 60
        rows: dict[str, MonthRow] = {}
        for month in months:
            rep = reported.get((uc.id, month), {})
            man = manual.get((uc.id, month))

            def pick(name: str, default=0):
                value = getattr(man, name) if man is not None else None
                return value if value is not None else rep.get(name, default)

            r = MonthRow(month=month)
            r.unique_users = int(pick("unique_users"))
            r.runs = int(pick("runs"))
            r.token_cost = float(pick("token_cost", 0.0))
            r.hours_saved = r.runs * per_run
            r.time_savings = r.hours_saved * hourly_cost
            r.other_savings = float(man.other_savings or 0) if man else 0.0
            r.savings = r.time_savings + r.other_savings
            r.revenue = float(man.revenue or 0) if man else 0.0
            r.gains = r.savings + r.revenue
            r.net_gain = r.gains - r.token_cost
            r.quality_value = man.quality_value if man else None
            r.note = man.note if man else None
            r.reported = rep
            if man is not None:
                r.manual = {
                    k: getattr(man, k)
                    for k in ("unique_users", "runs", "token_cost", "revenue", "other_savings", "quality_value", "note")
                    if getattr(man, k) is not None
                }
            rows[month] = r
        out[uc.id] = rows
    return out


def period_unique_users(db: Session, use_cases: list[UseCase], start: str, end: str, rows) -> dict[int, int]:
    """Unique users per project over the whole period.

    Distinct users are known exactly from ingested events. When a month was
    corrected by hand we can no longer de-duplicate across months, so we fall
    back to the busiest month as a floor.
    """
    ids = [u.id for u in use_cases]
    distinct: dict[int, int] = defaultdict(int)
    if ids:
        q = (
            select(UsageEvent.use_case_id, func.count(func.distinct(UsageEvent.user_hash)))
            .where(UsageEvent.use_case_id.in_(ids), UsageEvent.month >= start, UsageEvent.month <= end)
            .group_by(UsageEvent.use_case_id)
        )
        distinct.update({uc_id: int(n) for uc_id, n in db.execute(q)})
    out: dict[int, int] = {}
    for uc in use_cases:
        months = rows.get(uc.id, {}).values()
        has_manual = any("unique_users" in m.manual for m in months)
        busiest = max((m.unique_users for m in months), default=0)
        out[uc.id] = busiest if has_manual else max(distinct[uc.id], 0)
    return out


TOTAL_KEYS = ("runs", "token_cost", "hours_saved", "savings", "revenue", "gains", "net_gain")


def summarize(db: Session, start: str, end: str, hourly_cost: float) -> dict:
    use_cases = list(
        db.scalars(
            select(UseCase).where(UseCase.stage == "deployed", UseCase.status == "open").order_by(UseCase.deployed_at)
        )
    )
    months = months_between(start, end)
    rows = project_months(db, use_cases, start, end, hourly_cost)
    uniques = period_unique_users(db, use_cases, start, end, rows)

    by_month = {m: {"month": m, **{k: 0.0 for k in TOTAL_KEYS}} for m in months}
    by_domain: dict[str, dict] = {}
    projects = []
    totals = {k: 0.0 for k in TOTAL_KEYS}
    totals["unique_users"] = 0

    for uc in use_cases:
        p = {k: 0.0 for k in TOTAL_KEYS}
        quality_value = None
        for m in months:
            r = rows[uc.id][m]
            for k in TOTAL_KEYS:
                v = getattr(r, k)
                p[k] += v
                by_month[m][k] += v
            if r.quality_value:
                quality_value = r.quality_value
        for k in TOTAL_KEYS:
            totals[k] += p[k]
        totals["unique_users"] += uniques[uc.id]

        live_from = max(start, month_of(uc.deployed_at)) if uc.deployed_at else start
        months_live = len(months_between(live_from, end))
        expected_month = (uc.expected_savings_month or 0) + (uc.expected_revenue_month or 0)
        d = by_domain.setdefault(uc.domain, {"domain": uc.domain, "gains": 0.0, "net_gain": 0.0, "projects": 0})
        d["gains"] += p["gains"]
        d["net_gain"] += p["net_gain"]
        d["projects"] += 1

        projects.append(
            {
                "id": uc.id,
                "title": uc.title,
                "entity": uc.entity,
                "domain": uc.domain,
                "deployed_at": uc.deployed_at.isoformat() if uc.deployed_at else None,
                "tool_url": uc.tool_url,
                "unique_users": uniques[uc.id],
                **p,
                "runs": int(p["runs"]),
                "expected_gains": expected_month * months_live if expected_month else None,
                "months_live": months_live,
                "quality_indicator": uc.quality_indicator,
                "quality_value": quality_value,
                "roi": {
                    "topline": uc.roi_topline,
                    "bottomline": uc.roi_bottomline,
                    "speed": uc.roi_speed,
                    "quality": uc.roi_quality,
                },
                "has_api_key": bool(uc.api_key_hash),
                "trend": [rows[uc.id][m].gains for m in months],
            }
        )

    totals["runs"] = int(totals["runs"])
    totals["projects_live"] = len(use_cases)
    totals["roi_multiple"] = (totals["gains"] / totals["token_cost"]) if totals["token_cost"] > 0 else None
    for m in by_month.values():
        m["runs"] = int(m["runs"])
    projects.sort(key=lambda x: x["net_gain"], reverse=True)

    return {
        "period": {"from": start, "to": end, "months": months},
        "hourly_cost": hourly_cost,
        "totals": totals,
        "by_month": list(by_month.values()),
        "by_domain": sorted(by_domain.values(), key=lambda x: x["gains"], reverse=True),
        "projects": projects,
    }
