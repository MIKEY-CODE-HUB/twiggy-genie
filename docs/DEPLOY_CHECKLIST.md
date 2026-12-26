# Deploy Checklist — Render (`twiggy-genie-6ibw.onrender.com`)

## Canonical Service Identity
- **Live URL:** `https://twiggy-genie-6ibw.onrender.com` *(verified `HTTP/2 200` on `/health` and `/health/details`, `db=2ms`, revision `eb32776` on `2026-12-26T10:14:16Z`)*
- **Live Smoke Result:** **`5 PASS, 0 FAIL, 0 SKIP`** (OAuth PRM/AS/`/register`, 8 MCP tools, search/menu/cart/preview/place/track/cancel, auth isolation, guardrails)
- **Cold-Start Behavior:** Render Free tier spins down after inactivity and can take **30–50 s** to cold-start; retry once if the first request times out.
- **Auto-Deploy:** `autoDeployTrigger: "off"` in `render.yaml` (manual deploys triggered via Render dashboard).

## Optional Sync After Documentation-Only Commits
Documentation-only commits do not require a redeploy. After any runtime code change:
1. Open Render dashboard for `twiggy-genie` → **Manual Deploy → Deploy latest commit**.
2. Verify Neon PostgreSQL is awake and env vars (`DATABASE_URL`, stable 64-hex `JWT_SECRET`, `COOKIE_SECURE=true`, `HOST=0.0.0.0`) remain intact.
3. Run:
   ```sh
   curl -fsS --max-time 60 https://twiggy-genie-6ibw.onrender.com/health
   curl -fsS --max-time 60 https://twiggy-genie-6ibw.onrender.com/health/details
   node scripts/smoke.js https://twiggy-genie-6ibw.onrender.com
   ```
4. Confirm Render Free + Neon Free retention stays active through **31 January 2027**.

*Historical note:* Earlier chat drafts mistyped the Render subdomain (`6ilw` / `0kzw`), both returning `HTTP 404`; the canonical service is `twiggy-genie-6ibw.onrender.com`.
