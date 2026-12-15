from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET = "dev-secret-change-me"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./data/ucf.db"
    secret_key: str = DEFAULT_SECRET

    # "dev" shows a local account picker; "google" uses Google SSO.
    auth_mode: Literal["dev", "google"] = "dev"
    google_client_id: str = ""
    google_client_secret: str = ""
    # Comma-separated. Only these Google Workspace domains may sign in.
    allowed_email_domains: str = "webedia-group.com"
    # Comma-separated emails that get the admin role when they sign in.
    admin_emails: str = ""
    # Public base URL of the app, used to build the OAuth redirect URI.
    public_url: str = ""
    session_https_only: bool = False

    # Loaded hourly cost used to turn hours saved into euros.
    hourly_cost: float = 45.0

    seed_demo_data: bool = False
    frontend_dist: str = "../frontend/dist"

    @property
    def allowed_domains(self) -> set[str]:
        return {d.strip().lower() for d in self.allowed_email_domains.split(",") if d.strip()}

    @property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}

    def validate_for_runtime(self) -> None:
        if self.auth_mode == "google":
            if self.secret_key == DEFAULT_SECRET:
                raise RuntimeError("SECRET_KEY must be set when AUTH_MODE=google")
            if not (self.google_client_id and self.google_client_secret):
                raise RuntimeError("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required when AUTH_MODE=google")


@lru_cache
def get_settings() -> Settings:
    return Settings()
