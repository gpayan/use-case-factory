import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="ucf-test-")
# Set TEST_DATABASE_URL to run the suite against another database (e.g. Postgres).
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{_tmp}/test.db"
os.environ["AUTH_MODE"] = "dev"
os.environ["SEED_DEMO_DATA"] = "false"
os.environ["HOURLY_COST"] = "60"
os.environ["ADMIN_EMAILS"] = ""

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _migrated():
    # Entering the client runs the app lifespan, which applies the migrations.
    with TestClient(app):
        yield


@pytest.fixture(autouse=True)
def _clean():
    with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(table.delete())
    with SessionLocal() as db:
        db.add_all(
            [
                User(email="admin@example.com", name="Ada Admin", role="admin"),
                User(email="member@example.com", name="Max Member", role="member"),
                User(email="other@example.com", name="Olga Other", role="member"),
            ]
        )
        db.commit()
    yield


def _client(email: str | None) -> TestClient:
    c = TestClient(app)
    if email:
        r = c.post("/api/auth/dev-login", json={"email": email})
        assert r.status_code == 200, r.text
    return c


@pytest.fixture
def admin():
    return _client("admin@example.com")


@pytest.fixture
def member():
    return _client("member@example.com")


@pytest.fixture
def other():
    return _client("other@example.com")


@pytest.fixture
def anon():
    return _client(None)


IDEA = {
    "title": "Summarise articles",
    "description": "Editors summarise every article by hand.",
    "entity": "Purepeople",
    "domain": "Publishing",
    "minutes_per_occurrence": 12,
    "occurrences_per_month": 100,
    "roi_topline": "low",
    "roi_bottomline": "medium",
    "roi_speed": "high",
    "roi_quality": "medium",
}


@pytest.fixture
def idea(member):
    r = member.post("/api/use-cases", json=IDEA)
    assert r.status_code == 201, r.text
    return r.json()


def advance(admin, use_case_id: int, to: str) -> dict:
    """Walk a use-case forward to `to`, filling what each step requires."""
    order = ["identified", "qualification", "prioritization", "development", "deployed"]
    uc = admin.get(f"/api/use-cases/{use_case_id}").json()
    while uc["stage"] != to:
        nxt = order[order.index(uc["stage"]) + 1]
        if uc["stage"] == "qualification":
            admin.patch(
                f"/api/use-cases/{use_case_id}",
                json={
                    "sop_url": "https://docs.google.com/document/d/abc/edit",
                    "expected_savings_month": 1000,
                    "expected_revenue_month": 500,
                    "minutes_saved_per_run": 30,
                },
            )
        if uc["stage"] == "prioritization":
            admin.patch(f"/api/use-cases/{use_case_id}", json={"priority": "P1", "target_month": "2027-01"})
        if uc["stage"] == "development":
            admin.patch(f"/api/use-cases/{use_case_id}", json={"testers": ["Max Member"], "dev_status": "in_testing"})
        r = admin.post(f"/api/use-cases/{use_case_id}/transition", json={"to_stage": nxt})
        assert r.status_code == 200, r.text
        uc = r.json()
    return uc
