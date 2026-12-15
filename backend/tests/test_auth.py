from app.auth import email_allowed, upsert_user
from app.config import Settings
from app.db import SessionLocal


def test_domain_restriction():
    s = Settings(allowed_email_domains="webedia-group.com, Elephant.fr")
    assert email_allowed("jane@webedia-group.com", s)
    assert email_allowed("jane@ELEPHANT.fr", s)
    assert not email_allowed("jane@gmail.com", s)
    assert not email_allowed("jane@evil-webedia-group.com", s)
    assert not email_allowed("jane@webedia-group.com.evil.io", s)


def test_admin_bootstrap_from_settings():
    s = Settings(admin_emails="Boss@webedia-group.com")
    with SessionLocal() as db:
        boss = upsert_user(db, "boss@webedia-group.com", "The Boss", s)
        staff = upsert_user(db, "staff@webedia-group.com", "", s)
        assert boss.role == "admin"
        assert staff.role == "member" and staff.name == "staff"


def test_google_mode_refuses_default_secret():
    import pytest

    with pytest.raises(RuntimeError):
        Settings(auth_mode="google", google_client_id="x", google_client_secret="y").validate_for_runtime()
    Settings(auth_mode="google", google_client_id="x", google_client_secret="y", secret_key="s3cret").validate_for_runtime()


def test_dev_login_and_logout(anon):
    assert anon.get("/api/auth/me").status_code == 401
    cfg = anon.get("/api/auth/config").json()
    assert cfg["mode"] == "dev" and len(cfg["dev_users"]) == 3
    assert anon.post("/api/auth/dev-login", json={"email": "nobody@example.com"}).status_code == 404
    assert anon.post("/api/auth/dev-login", json={"email": "admin@example.com"}).json()["role"] == "admin"
    assert anon.get("/api/auth/me").json()["email"] == "admin@example.com"
    anon.post("/api/auth/logout")
    assert anon.get("/api/auth/me").status_code == 401
    assert anon.get("/api/auth/google/login").status_code == 404
