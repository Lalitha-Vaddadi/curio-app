from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"  # development | production | test
    database_url: str = "sqlite:///./study_app.db"
    db_pool_size: int = 20
    db_max_overflow: int = 40
    auto_seed_if_empty: bool = False

    jwt_secret: str = "dev-only-insecure-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Distributed Rate Limits & Redis
    redis_url: str = ""
    auth_rate_limit_per_minute: int = 12
    upload_rate_limit_per_minute: int = 10
    ai_rate_limit_per_minute: int = 20

    # Email Verification (Resend HTTP API | Brevo HTTP API | SMTP)
    require_email_verification: bool = False
    resend_api_key: str = ""
    brevo_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "onboarding@resend.dev"

    # Scalable Media Storage (local | s3 | cloudinary)
    storage_backend: str = "local"
    s3_bucket: str = ""
    s3_region: str = "us-east-1"
    s3_endpoint_url: str = ""
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""
    media_cdn_url: str = ""
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    # Contextual AI Tutor
    ai_provider: str = "fallback"  # fallback | gemini | openai
    gemini_api_key: str = ""
    openai_api_key: str = ""
    ai_model: str = "gemini-2.5-flash"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def email_provider_configured(self) -> bool:
        return bool(self.resend_api_key or self.brevo_api_key or self.smtp_host)


@lru_cache
def get_settings() -> Settings:
    return Settings()
