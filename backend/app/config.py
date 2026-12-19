from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"  # development | production | test
    database_url: str = "sqlite:///./study_app.db"
    db_pool_size: int = 20
    db_max_overflow: int = 40

    jwt_secret: str = "dev-only-insecure-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Rate limits & Redis (set REDIS_URL in multi-replica production)
    redis_url: str = ""
    auth_rate_limit_per_minute: int = 12
    upload_rate_limit_per_minute: int = 10
    ai_rate_limit_per_minute: int = 20

    # Email Verification & SMTP
    require_email_verification: bool = False
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "noreply@curio.app"

    # Scalable Media Storage (local | s3)
    storage_backend: str = "local"
    s3_bucket: str = ""
    s3_region: str = "us-east-1"
    s3_endpoint_url: str = ""
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""
    media_cdn_url: str = ""

    # Contextual AI Tutor
    ai_provider: str = "fallback"  # fallback | gemini | openai
    gemini_api_key: str = ""
    openai_api_key: str = ""
    ai_model: str = "gemini-2.5-flash"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
