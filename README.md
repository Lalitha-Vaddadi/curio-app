# Curio — Explore things that interest you.

A mobile-first, installable social learning app (PWA) featuring an Instagram-style Reels discovery feed, hold-and-slide-up lesson breakdowns, auto-triggered Knowledge Checks while scrolling Reels, tactile Saved folders, Focus sprints, Community creators, and a Contextual AI Tutor.

---

## Tech Stack

- **Frontend (Installable PWA)**: React 18, TypeScript, Vite, Tailwind CSS, Service Worker + Web App Manifest (`frontend/`)
- **Backend API**: Python 3.11, FastAPI, Gunicorn + Uvicorn workers, SQLAlchemy 2.0, Alembic, Pydantic v2 (`backend/`)
- **Production Data & Scale**: PostgreSQL 16 (connection pooled), Redis 7 (distributed rate limiting), S3 / Cloudflare R2 object storage + CDN for uploaded video reels (`STORAGE_BACKEND=s3`)

---

## Local Development

### 1. Backend (`backend/`)

```powershell
cd backend
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Frontend (`frontend/`)

```powershell
cd frontend
copy .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` (or test in **Pixel 7 `412×915`** mode in browser DevTools).

---

## Production Deployment & Scaling (Thousands of Users)

### 1. Run with Docker Compose (Postgres + Redis + Multi-Worker API + Nginx PWA)

```bash
export POSTGRES_PASSWORD="strong-db-password"
export JWT_SECRET="$(openssl rand -hex 32)"
export CORS_ORIGINS="https://your-domain.com"
export STORAGE_BACKEND="s3"
export S3_BUCKET="curio-reels-prod"
export MEDIA_CDN_URL="https://cdn.your-domain.com"
docker compose -f docker-compose.prod.yml up -d --build
```

Put a TLS reverse proxy / CDN (Cloudflare, AWS CloudFront, or Caddy/Traefik) in front of port `80` so the app is served over **HTTPS**—which enables PWA installation and Service Worker caching on all phones.

### 2. Installing Curio on Phones (Android & iOS)

Once deployed on HTTPS:
- **Android (Chrome)**: Tap the **"Install Curio app"** prompt inside the app (or Chrome menu → *Install app*).
- **iPhone / iPad (Safari)**: Tap *Share* → *Add to Home Screen*.

Curio launches full-screen (`display: standalone`) with its app icon and splash screen.

### 3. Security & Scaling Highlights

- **Username & Password Constraints**: Usernames enforced (`3–24` chars, starts with a letter, no reserved names); passwords require `8+` chars with uppercase, lowercase, number, and special symbol; PBKDF2-HMAC-SHA256 hashing (`260,000` iterations).
- **Email Verification**: 6-digit hashed expiring verification codes via SMTP (`SMTP_HOST` / `REQUIRE_EMAIL_VERIFICATION=true`).
- **Rate Limiting**: Distributed Redis sliding-window rate limits (with in-memory fallback) on `/api/auth/*`, `/api/media/upload`, and `/api/tutor/ask`.
- **Media & Video Storage**: Validates MIME/magic bytes up to 50 MB and uploads directly to S3-compatible object storage (`STORAGE_BACKEND=s3`) so app servers stay stateless and horizontally scalable.
- **Security Headers & Probe**: Enforces `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production, and exposes `/api/health` + `/api/ready`.

---

## Verification Commands

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v

cd ..\frontend
npm run build
```
