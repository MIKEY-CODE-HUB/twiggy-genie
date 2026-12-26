# Deploy Checklist — Render (`twiggy-genie-6ibw.onrender.com`)

## Canonical Service Identity
- **Live URL:** `https://twiggy-genie-6ibw.onrender.com` *(verified `HTTP/2 200 {"ok":true}`)*
- **Deprecated/wrong URLs (return `HTTP 404 Not Found`):** `twiggy-genie-0kzw.onrender.com`, `twiggy-genie-6ilw.onrender.com`
- **Auto-deploy setting:** `autoDeployTrigger: "off"` in `render.yaml` (no Render API key or deploy hook is present in this environment)

## Manual Steps to Sync Live Revision to Latest `main`
1. Open the Render dashboard for **`twiggy-genie`** (`https://twiggy-genie-6ibw.onrender.com`).
2. Confirm Neon PostgreSQL is awake and env vars are intact (`DATABASE_URL`, stable 64-hex `JWT_SECRET`, `COOKIE_SECURE=true`, `HOST=0.0.0.0`, `GEMINI_API_KEY` if chat is enabled). Do **not** change billing or upgrade plans.
3. Click **Manual Deploy → Deploy latest commit**.
4. Wait ~1–2 minutes (free tier may cold-start), then verify:
   ```sh
   curl -fsS https://twiggy-genie-6ibw.onrender.com/health
   curl -fsS https://twiggy-genie-6ibw.onrender.com/health/details
   node scripts/smoke.js https://twiggy-genie-6ibw.onrender.com
   ```
   Expected result once synced:
   - `/health` → `{"ok":true}` (`HTTP 200`)
   - `/health/details` → `{"status":"ok","ok":true,"revision":"<latest-40-hex-sha>","db":{"ok":true,"latency_ms":...},"timestamp":"..."}` (`HTTP 200`)
   - `scripts/smoke.js` → **`6 PASS, 0 FAIL, 0 SKIP`**
5. Check Render Free + Neon Free retention/limits through **31 January 2027**.
