from .conftest import IDEA, advance


def test_requires_sign_in(anon):
    assert anon.get("/api/use-cases").status_code == 401
    assert anon.post("/api/use-cases", json=IDEA).status_code == 401
    assert anon.get("/api/dashboard/summary").status_code == 401


def test_anyone_can_submit(member, idea):
    assert idea["stage"] == "identified"
    assert idea["submitter"]["email"] == "member@example.com"
    assert idea["hours_per_month"] == 20.0
    assert idea["next_stage"] == "qualification"
    assert [e["kind"] for e in idea["events"]] == ["created"]
    listed = member.get("/api/use-cases", params={"stage": "identified"}).json()
    assert [u["id"] for u in listed] == [idea["id"]]


def test_submission_is_validated(member):
    assert member.post("/api/use-cases", json={**IDEA, "domain": "Marketing"}).status_code == 422
    assert member.post("/api/use-cases", json={**IDEA, "roi_speed": "huge"}).status_code == 422
    assert member.post("/api/use-cases", json={**IDEA, "title": ""}).status_code == 422


def test_member_cannot_move_or_qualify(member, idea):
    uid = idea["id"]
    assert member.post(f"/api/use-cases/{uid}/transition", json={"to_stage": "qualification"}).status_code == 403
    assert member.post(f"/api/use-cases/{uid}/status", json={"status": "declined", "reason": "x"}).status_code == 403
    assert member.patch(f"/api/use-cases/{uid}", json={"priority": "P1"}).status_code == 403
    assert member.delete(f"/api/use-cases/{uid}").status_code == 403
    assert member.post(f"/api/use-cases/{uid}/api-key").status_code == 403


def test_submitter_can_edit_own_idea_until_picked_up(member, other, admin, idea):
    uid = idea["id"]
    assert member.patch(f"/api/use-cases/{uid}", json={"title": "Better title"}).json()["title"] == "Better title"
    assert other.patch(f"/api/use-cases/{uid}", json={"title": "Hijacked"}).status_code == 403
    advance(admin, uid, "qualification")
    assert member.patch(f"/api/use-cases/{uid}", json={"title": "Too late"}).status_code == 403


def test_qualification_needs_sop_and_numbers(admin, idea):
    uid = idea["id"]
    uc = advance(admin, uid, "qualification")
    assert uc["blockers"] == ["Link the SOP Google Doc", "Quantify the expected ROI"]
    r = admin.post(f"/api/use-cases/{uid}/transition", json={"to_stage": "prioritization"})
    assert r.status_code == 422
    assert r.json()["detail"]["blockers"] == uc["blockers"]

    assert admin.patch(f"/api/use-cases/{uid}", json={"sop_url": "not a link"}).status_code == 422
    uc = admin.patch(f"/api/use-cases/{uid}", json={"sop_url": "https://docs.google.com/document/d/x"}).json()
    assert uc["blockers"] == ["Quantify the expected ROI"]
    uc = admin.patch(f"/api/use-cases/{uid}", json={"expected_hours_month": 40}).json()
    assert uc["blockers"] == []
    assert admin.post(f"/api/use-cases/{uid}/transition", json={"to_stage": "prioritization"}).status_code == 200


def test_cannot_skip_steps_but_can_move_back(admin, idea):
    uid = idea["id"]
    assert admin.post(f"/api/use-cases/{uid}/transition", json={"to_stage": "development"}).status_code == 409
    advance(admin, uid, "prioritization")
    r = admin.post(f"/api/use-cases/{uid}/transition", json={"to_stage": "identified", "note": "Needs rework"})
    assert r.status_code == 200
    assert r.json()["stage"] == "identified"
    assert r.json()["events"][0]["note"] == "Needs rework"


def test_full_journey_to_deployed(admin, idea):
    uid = idea["id"]
    uc = advance(admin, uid, "prioritization")
    assert uc["rank"] == 1
    assert uc["blockers"] == ["Set a priority", "Set a target month"]
    assert admin.patch(f"/api/use-cases/{uid}", json={"target_month": "January"}).status_code == 422

    uc = advance(admin, uid, "development")
    assert uc["dev_status"] == "in_development"
    assert uc["blockers"] == ["Move the project to testing first"]
    # Testing needs testers.
    assert admin.patch(f"/api/use-cases/{uid}", json={"dev_status": "in_testing"}).status_code == 422
    uc = admin.patch(
        f"/api/use-cases/{uid}", json={"dev_status": "in_testing", "testers": ["Max Member", "max member", " Olga "]}
    ).json()
    assert uc["testers"] == ["Max Member", "Olga"]

    uc = advance(admin, uid, "deployed")
    assert uc["deployed_at"] is not None
    assert uc["next_stage"] is None
    kinds = [(e["from_stage"], e["to_stage"]) for e in reversed(uc["events"]) if e["kind"] == "moved"]
    assert kinds == [
        ("identified", "qualification"),
        ("qualification", "prioritization"),
        ("prioritization", "development"),
        ("development", "deployed"),
    ]


def test_decline_needs_reason_and_archives(admin, member, idea):
    uid = idea["id"]
    assert admin.post(f"/api/use-cases/{uid}/status", json={"status": "declined"}).status_code == 422
    r = admin.post(f"/api/use-cases/{uid}/status", json={"status": "declined", "reason": "Not for the AI team"})
    assert r.json()["status"] == "declined"
    assert member.get("/api/use-cases", params={"stage": "identified"}).json() == []
    archived = member.get("/api/use-cases", params={"stage": "identified", "status": "archived"}).json()
    assert archived[0]["status_reason"] == "Not for the AI team"
    assert admin.post(f"/api/use-cases/{uid}/transition", json={"to_stage": "qualification"}).status_code == 409
    counts = member.get("/api/meta").json()["counts"]["identified"]
    assert counts == {"open": 0, "archived": 1}
    assert admin.post(f"/api/use-cases/{uid}/status", json={"status": "open"}).json()["status_reason"] is None


def test_ranking(admin, member):
    ids = []
    for i in range(3):
        uc = member.post("/api/use-cases", json={**IDEA, "title": f"Idea {i}"}).json()
        advance(admin, uc["id"], "prioritization")
        ids.append(uc["id"])
    listed = [u["id"] for u in admin.get("/api/use-cases", params={"stage": "prioritization"}).json()]
    assert listed == ids
    new_order = [ids[2], ids[0], ids[1]]
    assert member.put("/api/prioritization/order", json={"ids": new_order}).status_code == 403
    assert admin.put("/api/prioritization/order", json={"ids": new_order}).status_code == 204
    listed = admin.get("/api/use-cases", params={"stage": "prioritization"}).json()
    assert [u["id"] for u in listed] == new_order
    assert [u["rank"] for u in listed] == [1, 2, 3]


def test_milestones(admin, member, idea):
    uid = idea["id"]
    advance(admin, uid, "development")
    assert member.post(f"/api/use-cases/{uid}/milestones", json={"title": "x", "due_date": "2027-01-10"}).status_code == 403
    m2 = admin.post(f"/api/use-cases/{uid}/milestones", json={"title": "Pilot", "due_date": "2027-02-01"}).json()
    m1 = admin.post(f"/api/use-cases/{uid}/milestones", json={"title": "Prototype", "due_date": "2027-01-10"}).json()
    uc = member.get(f"/api/use-cases/{uid}").json()
    assert [m["title"] for m in uc["milestones"]] == ["Prototype", "Pilot"]
    done = admin.patch(f"/api/milestones/{m1['id']}", json={"done": True}).json()
    assert done["done_at"] is not None
    assert admin.patch(f"/api/milestones/{m1['id']}", json={"done": False}).json()["done_at"] is None
    assert admin.delete(f"/api/milestones/{m2['id']}").status_code == 204
    assert len(member.get(f"/api/use-cases/{uid}").json()["milestones"]) == 1
