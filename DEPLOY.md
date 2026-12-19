# Deploying Curio for Free (Vercel + Render + Neon + Cloudflare R2 + Upstash)

Follow these steps in order to put **Curio — Explore things that interest you.** online 24/7 over HTTPS so anyone can install it on their phone.

---

## Step 1: Push Your Code to GitHub

Initialize a Git repository inside `c:\Users\lalit\study app` (make sure `.env` and `*.db` are not committed) and push it to a GitHub repository.

---

## Step 2: Create Free Cloud Services

### A. PostgreSQL (Neon)
1. Create a free project on **Neon** (`https://neon.tech`).
2. Copy the PostgreSQL connection string and replace `postgresql://` with `postgresql+psycopg://` (required by SQLAlchemy + `psycopg`):
   ```
   postgresql+psycopg://USER:PASSWORD@HOST/neondb?sslmode=require
   ```

### B. Redis (Upstash)
1. Create a free Redis database on **Upstash** (`https://upstash.com`).
2. Copy the `rediss://...` TLS connection URL for `REDIS_URL`.

### C. Reel Video Storage (Cloudflare R2)
1. In **Cloudflare Dashboard → R2**, create a bucket (e.g. `curio-reels`).
2. Enable **Public Development URL** (or attach a custom CDN domain like `https://media.yourdomain.com`) → this is `MEDIA_CDN_URL`.
3. Create an **R2 API Token** with *Object Read & Write* permissions on `curio-reels`:
   - `S3_BUCKET` = `curio-reels`
   - `S3_REGION` = `auto`
   - `S3_ENDPOINT_URL` = `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`
   - `AWS_ACCESS_KEY_ID` = `<R2 Access Key>`
   - `AWS_SECRET_ACCESS_KEY` = `<R2 Secret Key>`

### D. Email Verification SMTP (Brevo or Resend)
1. Create a free account on **Brevo** or **Resend** and grab SMTP credentials (`SMTP_HOST`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`).
2. Or set `REQUIRE_EMAIL_VERIFICATION=false` temporarily until you connect SMTP.

---

## Step 3: Deploy Backend on Render (`render.yaml`)

1. Go to **Render** (`https://render.com`) → **New + → Blueprint**.
2. Select your GitHub repository — Render reads `render.yaml` automatically.
3. Fill in the prompted `sync: false` environment variables:
   - `DATABASE_URL` (from Neon)
   - `REDIS_URL` (from Upstash)
   - `S3_BUCKET`, `S3_ENDPOINT_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `MEDIA_CDN_URL` (from Cloudflare R2)
   - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`
   - `CORS_ORIGINS` (temporarily `*`, then update to your exact Vercel URL like `https://curio.vercel.app` after Step 4!)
   - Optional AI Tutor: set `AI_PROVIDER=gemini` and `GEMINI_API_KEY=<key>` (or leave `fallback`)
4. Deploy and copy your Render URL (e.g. `https://curio-api.onrender.com`).
5. Verify health: open `https://curio-api.onrender.com/api/ready` → `{"status":"ready","storage":"s3"}`.
6. **Seed initial categories, topics & starter lessons once** from your PC (Render's free tier does not include an interactive Shell, so run this once locally pointing at your Neon URL):
   ```powershell
   cd "c:\Users\lalit\study app\backend"
   $env:DATABASE_URL="postgresql+psycopg://USER:PASSWORD@HOST/neondb?sslmode=require"
   .\.venv\Scripts\alembic.exe upgrade head
   .\.venv\Scripts\python.exe -m app.seed --allow-initial-seed
   ```

*(Optional anti-sleep tip: Render's free tier sleeps after 15 minutes of inactivity; a free monitor like cron-job.org pinging `/api/health` every 10 minutes keeps it warm.)*

---

## Step 4: Deploy Frontend PWA on Vercel (`frontend/vercel.json`)

1. Go to **Vercel** (`https://vercel.com`) → **Add New → Project** → select your GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://curio-api.onrender.com/api`
4. Deploy! Vercel detects `frontend/vercel.json` and builds the Vite PWA.
5. Copy your Vercel URL (e.g. `https://curio-app.vercel.app`) and set `CORS_ORIGINS=https://curio-app.vercel.app` in Render.

---

## Step 5: Install Curio on Your Phone

Open `https://curio-app.vercel.app` on your phone:
- **Android (Chrome):** Tap the **Install Curio app** banner (or Chrome `⋮` → *Install app*).
- **iPhone (Safari):** Tap **Share** → **Add to Home Screen**.
