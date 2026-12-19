from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings
from app.database import SessionLocal, get_db
from app.routers import auth, discover, focus, lessons, library, quizzes, tutor, users
from app.seed import seed_database

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.app_env == "production" and settings.jwt_secret == "dev-only-insecure-secret-change-me":
        raise RuntimeError("JWT_SECRET must be set to a strong secret when APP_ENV=production.")
    if settings.auto_seed_if_empty:
        db = SessionLocal()
        try:
            seed_database(db, force_in_prod=True)
        finally:
            db.close()
    yield


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if settings.app_env == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response


app = FastAPI(
    title="Curio API",
    version="1.0.0",
    description="Curio — Explore things that interest you. Production API for reels, knowledge checks, library, and AI tutor.",
    lifespan=lifespan,
)

app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

uploads_dir = Path(__file__).resolve().parents[1] / "uploads"
uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=str(uploads_dir)), name="media")

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(discover.router)
app.include_router(lessons.router)
app.include_router(quizzes.router)
app.include_router(library.router)
app.include_router(tutor.router)
app.include_router(focus.router)


@app.get("/api/health")
def healthcheck():
    return {"status": "ok", "app": "Curio", "env": settings.app_env}


@app.get("/api/ready")
def readiness_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        ) from exc

    return {"status": "ready", "storage": settings.storage_backend}
