from datetime import date

import pytest

from app.services.metrics import month_of, months_between, shift_month

from .conftest import IDEA, advance

THIS = month_of(date.today())
LAST = shift_month(THIS, -1)


def test_month_helpers():
    assert shift_month("2026-12", 1) == "2027-01"
    assert shift_month("2027-01", -1) == "2026-12"
    assert months_between("2026-11", "2027-02") == ["2026-11", "2026-12", "2027-01", "2027-02"]


@pytest.fixture
def live(admin, idea):
    """A deployed project: 30 minutes saved per run, hourly cost 60 -> 30 per run."""
    uc = advance(admin, idea["id"], "deployed")
    key = admin.post(f"/api/use-cases/{uc['id']}/api-key").json()["api_key"]
    return uc, key


def test_ingestion_key_rules(admin, anon, idea, live):
    uc, key = live
    assert key.startswith("ucf_")
    event = {"user": "jane@example.com", "token_cost": 0.5}
    assert anon.post("/api/ingest/events", json=event).status_code == 401
    assert anon.post("/api/ingest/events", json=event, headers={"X-API-Key": "ucf_wrong"}).status_code == 401
    r = anon.post("/api/ingest/events", json=event, headers={"X-API-Key": key})
    assert r.status_code == 202 and r.json() == {"accepted": 1, "use_case_id": uc["id"]}
    # Rotating the key invalidates the old one. The key itself is never returned again.
    new_key = admin.post(f"/api/use-cases/{uc['id']}/api-key").json()["api_key"]
    assert anon.post("/api/ingest/events", json=event, headers={"X-API-Key": key}).status_code == 401
    assert anon.post("/api/ingest/events", json=event, headers={"X-API-Key": new_key}).status_code == 202
    detail = admin.get(f"/api/use-cases/{uc['id']}").json()
    assert detail["api_key_hint"] == new_key[:8]
    assert "api_key_hash" not in detail


def test_no_key_before_development(admin, idea):
    assert admin.post(f"/api/use-cases/{idea['id']}/api-key").status_code == 409


def test_dashboard_aggregates_events(admin, member, anon, live):
    uc, key = live
    h = {"X-API-Key": key}
    batch = {
        "events": [
            {"user": "jane@example.com", "runs": 3, "token_cost": 1.5},
            {"user": "JANE@example.com ", "runs": 1, "token_cost": 0.5},
            {"user": "joe@example.com", "runs": 2, "token_cost": 1.0},
            {"user": "joe@example.com", "runs": 4, "token_cost": 2.0, "occurred_at": f"{LAST}-10T10:00:00Z"},
        ]
    }
    assert anon.post("/api/ingest/events", json=batch, headers=h).json()["accepted"] == 4

    s = member.get("/api/dashboard/summary", params={"from": LAST, "to": THIS}).json()
    t = s["totals"]
    assert t["projects_live"] == 1
    assert t["runs"] == 10
    assert t["unique_users"] == 2  # jane is counted once whatever the casing
    assert t["token_cost"] == pytest.approx(5.0)
    assert t["hours_saved"] == pytest.approx(5.0)  # 10 runs x 30 min
    assert t["savings"] == pytest.approx(300.0)  # 5 h x 60
    assert t["gains"] == pytest.approx(300.0)
    assert t["net_gain"] == pytest.approx(295.0)
    assert t["roi_multiple"] == pytest.approx(60.0)
    assert [m["runs"] for m in s["by_month"]] == [4, 6]
    assert s["by_domain"] == [{"domain": "Publishing", "gains": pytest.approx(300.0), "net_gain": pytest.approx(295.0), "projects": 1}]
    p = s["projects"][0]
    assert p["id"] == uc["id"] and p["runs"] == 10 and p["unique_users"] == 2
    # Expected 1000 savings + 500 revenue per month, live for one month of the period (deployed today).
    assert p["expected_gains"] == pytest.approx(1500.0)

    only_this = member.get("/api/dashboard/summary", params={"from": THIS, "to": THIS}).json()
    assert only_this["totals"]["runs"] == 6
    # The project went live this month, so there is no comparable previous period.
    assert only_this["previous"] is None


def test_manual_figures_override_and_add(admin, member, anon, live):
    uc, key = live
    uid = uc["id"]
    anon.post("/api/ingest/events", json={"user": "jane", "runs": 6, "token_cost": 3.0}, headers={"X-API-Key": key})

    assert member.put(f"/api/use-cases/{uid}/metrics/{THIS}", json={"runs": 1}).status_code == 403
    assert admin.put(f"/api/use-cases/{uid}/metrics/2027-13", json={"runs": 1}).status_code == 422
    body = {"runs": 20, "unique_users": 8, "revenue": 2000, "other_savings": 400, "quality_value": "4.2%"}
    assert admin.put(f"/api/use-cases/{uid}/metrics/{THIS}", json=body).status_code == 200

    t = member.get("/api/dashboard/summary", params={"from": THIS, "to": THIS}).json()
    assert t["totals"]["runs"] == 20  # manual value wins over the 6 reported
    assert t["totals"]["unique_users"] == 8
    assert t["totals"]["token_cost"] == pytest.approx(3.0)  # not overridden -> reported value
    assert t["totals"]["savings"] == pytest.approx(20 * 30 + 400)
    assert t["totals"]["revenue"] == pytest.approx(2000)
    assert t["totals"]["gains"] == pytest.approx(3000)
    assert t["projects"][0]["quality_value"] == "4.2%"

    months = member.get(f"/api/use-cases/{uid}/metrics").json()["months"]
    row = next(m for m in months if m["month"] == THIS)
    assert row["reported"] == {"runs": 6, "token_cost": 3.0, "unique_users": 1}
    assert row["manual"]["runs"] == 20

    # Clearing every field removes the manual row and reported values are back.
    assert admin.put(f"/api/use-cases/{uid}/metrics/{THIS}", json={}).status_code == 200
    t = member.get("/api/dashboard/summary", params={"from": THIS, "to": THIS}).json()
    assert t["totals"]["runs"] == 6 and t["totals"]["revenue"] == 0


def test_only_deployed_projects_count(admin, member, idea):
    advance(admin, idea["id"], "development")
    s = member.get("/api/dashboard/summary").json()
    assert s["totals"]["projects_live"] == 0 and s["projects"] == []
    assert admin.put(f"/api/use-cases/{idea['id']}/metrics/{THIS}", json={"runs": 5}).status_code == 409


def test_period_validation(member):
    assert member.get("/api/dashboard/summary", params={"from": "2027-02", "to": "2027-01"}).status_code == 422
    assert member.get("/api/dashboard/summary", params={"from": "nope"}).status_code == 422
