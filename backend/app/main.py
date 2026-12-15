from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from .config import get_settings
from .db import SessionLocal
from .routers import auth, metrics, use_cases

BACKEND_DIR = Path(__file__).resolve().parent.parent
log = logging.getLogger("uvicorn.error")


def run_migrations() -> None:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    command.upgrade(cfg, "head")


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    settings.validate_for_runtime()
    if settings.auth_mode == "dev":
        log.warning("AUTH_MODE=dev: anyone can sign in as any account. Use AUTH_MODE=google outside development.")
    run_migrations()
    if settings.seed_demo_data:
        from .seed import seed_if_empty

        with SessionLocal() as db:
            seed_if_empty(db)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Use-Case Factory", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.secret_key,
        session_cookie="ucf_session",
        same_site="lax",
        https_only=settings.session_https_only,
        max_age=14 * 24 * 3600,
    )
    app.include_router(auth.router)
    app.include_router(use_cases.router)
    app.include_router(metrics.router)

    @app.get("/api/health")
    def health():
        return {"ok": True}

    dist = (BACKEND_DIR / settings.frontend_dist).resolve()
    if (dist / "index.html").exists():
        app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            if path.startswith("api/"):
                raise HTTPException(404, "Not found")
            candidate = (dist / path).resolve()
            if path and candidate.is_file() and dist in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(dist / "index.html")

    return app


app = create_app()
