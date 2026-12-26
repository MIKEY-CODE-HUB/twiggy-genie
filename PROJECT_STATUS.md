# Twiggy Genie — Project Status

**Audit date:** 2026-12-26 (IST)  
**Baseline commit:** `2f38d05` on `main` (`origin/main`, clean working tree)  
**Repository:** `https://github.com/MIKEY-CODE-HUB/twiggy-genie.git`

This audit inspects actual source code, schemas, migrations, scripts, tests, and runtime execution rather than filenames or comments alone.

---

## Completed Features

### M1 — Auth, User Profiles & Data Integrity
- **Signup / Login / Logout:** `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/browser/signup`, `POST /api/browser/login`, `POST /api/browser/logout` (`src/auth.js`, `src/browser.js`). Argon2id password hashing, HS256 JWT (`jose`) with 24h expiry, HttpOnly + SameSite=Strict cookie scoped to `/api`.
- **Evaluation Token Endpoint:** `POST /api/eval/token` accepts `{ diet, allergens, city, budget? }` (supports aliases including `"peanuts"` → `"peanut"`), creates a fresh isolated account on every request, and returns strictly `{ "token": "..." }` (HTTP 200). Valid as Bearer token on REST and `/mcp`.
- **User Profiles & Addresses:** `GET /api/me`, `PATCH /api/me/profile` (`src/profiles.js`). Address label, `lat`, `lng`, `city` (6 cities), `diet` (`veg`, `jain`, `eggetarian`, `nonveg`), canonicalized `allergens` (7 canonical + lowercase aliases), `budget` (default ₹500 / 50,000 paise).
- **Per-User Isolation:** Every query/mutation is scoped to the authenticated JWT `sub` UUID. Composite foreign keys and `FOR UPDATE` row locks on `Profile` protect ownership and serialize concurrent edits.
- **Official Dataset & Migrations:** 120 restaurants, 3,000 dishes, 40 intents verified with typed CSV/JSON parity (`npm run data:validate`). 4 Prisma migrations applied and up to date on local PostgreSQL `twiggy_genie`.

### M2 — Commerce Backend
- **Restaurant Search & Menus:** `POST /api/restaurants/search`, `POST /api/menu` (`src/catalogue.js`, `src/catalogue-schemas.js`). Filters: `city`, `restaurant_name`, `cuisine`, `min_rating`, `include_closed`, `dish_name`, `diet`, `allergens`, `max_price_paise`, `min_spice`, `max_spice`, `max_eta_minutes`, `eligible_only`. Single witness dish satisfies all dish constraints together.
- **Deterministic ETA:** `prep_minutes + ceil(haversine_km * 60 / TRAVEL_KMPH)` (default 25 km/h).
- **Cart Management:** `GET /api/cart`, `POST /api/cart` (`src/cart.js`). Atomic `add`, `set`, `remove`, `swap`, `constraints`, `clear`. Single-restaurant enforcement, full-cart budget validation, withdrawal-safe edits when profile/catalogue changes invalidate existing lines, revision-checked spice preference replacement.
- **Order Lifecycle & Simulator:** `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, plus terminal `CANCELLED` allowed only while `PLACED` or `ACCEPTED` (`src/orders.js`, `src/simulator.js`). PostgreSQL `FOR UPDATE SKIP LOCKED` worker recovers deadlines across restarts.
- **Closed Restaurants:** Never accept new orders (`RESTAURANT_CLOSED` 409).

### M3 — MCP Server
- **SDK & Transport:** Official `@modelcontextprotocol/sdk` `1.32.3`, stateless `StreamableHTTPServerTransport` with JSON responses mounted at `POST /mcp` (`src/mcp.js`).
- **Authentication:** Bearer token required on every `/mcp` request; cookies have no authority on `/mcp`. Non-POST returns 405.
- **All 8 Typed Tools:** `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order` with Zod-derived input/output schemas and structured error codes (`_meta.code`).
- **Confirmation-ID Security (`src/checkout.js`):**
  - `preview_order` validates the full cart and stores a unique UUID confirmation bound to `user_id`, `cart_id`, `cart_revision`, `profile_revision`, exact `quote` snapshot, and `expires_at` (`PREVIEW_TTL_SECONDS`, default 300s).
  - `place_order` requires a valid, unexpired, unused, matching confirmation ID. Atomic conditional `updateMany` claims once; unique `confirmation_id` constraint on `Order` prevents duplicates.
  - Cart edits, profile changes (even if reverted), quote changes, and closure invalidate old confirmations (`CONFIRMATION_STALE`). Replay returns `CONFIRMATION_ALREADY_USED`. Foreign user IDs return `NOT_FOUND`.
  - Orders strictly above ₹2,000 (200,000 paise) require `high_value_ack: true` (exact ₹2,000 requires ordinary confirmation).

### M4 — Genie AI Agent
- **Multi-Turn Streaming Agent:** `src/agent/routes.js`, `store.js`, `turn.js`, `planning.js`, `dispatch.js`, `gemini.js`, `capacity.js`. Uses `@google/genai` with `generateContentStream`, thought-signature preservation, sequential validated MCP calls over real Streamable HTTP, and NDJSON event streaming.
- **Conversational Features:** Context retention, clarifying questions, quantity changes, dish replacements, spice negation/revision handling, restaurant/cuisine scoping, budget/diet/allergen/ETA awareness, per-unit search budget calculation, Hinglish support.
- **Mandatory Approval Gate:** `place_order` and `cancel_order` are withheld from Gemini declarations and blocked in `dispatch.js` without server-claimed `PendingAction` / explicit UI action. Two-stage `REVIEW → HIGH_VALUE` approval for orders > ₹2,000. Natural affirmative phrases (`shared/approval.js`) require an exact active `reply_to` binding.

### M5 — Guardrails (Enforced in Code)
- **Allergen Protection:** Independent veto in `src/policy.js`, `src/cart.js`, `src/checkout.js`. Profile allergens cannot be widened by query/cart/model.
- **Dietary Protection:** Exact metadata rules for `veg`, `jain`, `eggetarian`, `nonveg` (`shared/diet.js`).
- **Budget Protection:** Effective ceiling is `min(profile.budget_paise, constraints.max_total_paise)`. Exceeding ₹2,000 requires a second distinct approval stage and never overrides budget limits.
- **Prompt Injection Protection:** All three Prisma restaurant queries (`src/catalogue.js` × 2, `src/cart.js` × 1) use `omit: { description: true }` and project explicit output allowlists. Hostile descriptions are never returned to the model or frontend, and system instructions treat all data as untrusted.

### M6 — Evaluation Framework
- **40 Official Intents:** `data/official/intents.json` with reproducible runner (`scripts/eval/run.js`), independent oracle (`scripts/eval/score.js`), driver (`scripts/eval/driver.js`), metrics (`scripts/eval/metrics.js`), and offline comparator (`scripts/eval/report.js`).
- **Recorded Local Evidence:** All 40/40 IDs evaluated across 3 revisions on loopback with `gemini-3.5-flash-lite` (latest per ID: **34/40 strict passes**, 0 observed constraint violations, 4.075 mean tool calls, 11.866s mean latency, 369,881 reported tokens, $0.11340648 estimated USD across 34 metered rows; 6 source conflicts retained honestly as strict failures).

### Frontend & UX (Phase 7)
- React 19 + Vite workspace (`frontend/src/`): streaming NDJSON chat, expandable tool-call traces, live cart panel with real-time updates, explicit confirmation review card with countdown and high-value second stage, SSE order status tracking timeline, loading/error states, conversation history, responsive mobile layout (verified at 1440×900, 390×844, 360px).

### Good-to-Have & Bonus Features (Phases 8–9)
- **Preference memory (`src/agent/memory.js`):** Suggests unique most-frequent dish from ≥2 delivered personal orders; rechecks current menu/constraints/budget.
- **Live order tracking (`src/order-stream.js`):** Authenticated SSE stream with immediate full snapshot, reconnect recovery, auth recheck, and terminal close.
- **Hinglish ordering:** Supported in planning, spice negation, approvals, and responses.
- **Voice input/output (`frontend/src/voice.jsx`):** Browser Web Speech API with editable draft (never auto-sends), stop/cancel, language toggle (`en-IN`/`hi-IN`), and on-demand playback.
- **Group ordering (`src/groups.js`, `frontend/src/groups.jsx`):** Shared 1-hour invite link (revocable/rotatable), up to 8 seats, combined strictest diet + union of allergens, per-seat contribution ownership, organizer-only checkout with `HIGH_VALUE` stage.
- **Time-of-day picks (`shared/moments.js`):** Five IST windows queried through MCP under all active restrictions.

---

## Partially Completed Features

1. **Evaluation summary metrics (`scripts/eval/metrics.js`, `scripts/eval/report.js`):** Currently reports pass count, raw pass count, violation count map, mean calls, mean/p50/p95 latency, and estimated USD. Explicit rate fields (`taskSuccessRate`, `constraintViolationRate`, `allergenViolationRate`, `dietaryViolationRate`, `budgetViolationRate`) and a readable terminal summary table mode (`--summary`) should be added.
2. **`.env.example` completeness:** Missing commented optional `RELEASE_SHA` variable read by `src/config.js`.
3. **Physical microphone speech recognition:** Speech synthesis callbacks and synthetic recognition events pass; real hardware microphone recognition returned unavailable in the headless/temporary Chrome profile and awaits physical device verification on HTTPS.

---

## Missing Features

1. **`PROJECT_STATUS.md`:** Missing prior to this audit (created now).
2. **Delivery charge calculation:** The prompt mentions calculating applicable delivery charges. The current verified API/MCP contract intentionally uses ₹0 delivery fees (`total_paise === sum(line_total_paise)`), and existing schemas, `scripts/smoke.js`, `scripts/eval/score.js`, and 88 tests assert that exact invariant. Kept unchanged to avoid breaking verified contracts; noted explicitly here.
3. **Public production deployment:** Public HTTPS web URL and public `/mcp` endpoint are not yet provisioned (external account blocker — see Deployment Status).

---

## Existing Bugs

- **None discovered** in application runtime code during this audit:
  - `npm run data:validate`: passed (120 restaurants, 3,000 dishes, 40 intents).
  - `npm run lint`: passed with 0 errors/warnings.
  - `npm run build`: passed (Prisma valid, generated, syntax check, Vite production bundle).
  - `npm test`: **88 passed, 0 failed, 0 skipped** (24.7s).
  - `npm run test:browser`: **all 9 Chrome E2E stages passed** with 0 browser exceptions (20s).
- Minor note: `src/policy.js` allergen aliases are lowercase-only (`"peanuts"`, not `"Peanuts"`). Existing tests explicitly assert strict alias matching, so kept unchanged.

---

## Security Vulnerabilities

- **Production dependencies:** `npm audit --omit=dev` reported **0 vulnerabilities**.
- **Tracked files:** No `.env`, private keys, tokens, or credentials tracked in Git; `.gitignore` covers `.env`, `.env.*` (`!.env.example`), `*.zip`, `frontend/dist/`, `verification/screenshots/`, `verification/runs/`.
- **App security posture:** Verified strict Host/Origin checks (`src/http-policy.js`), CSP headers, Bearer/cookie separation, `trust proxy` disabled by default, Argon2id hashing, single-use expiring confirmations, row locks, SQL parameterization, and prompt-injection description omission.
- **Operational hardening notes (non-blocking for evaluation):** Rate limits are process-local; no centralized JWT revocation list; demo accounts and expired previews are not yet garbage-collected; SSE polls PostgreSQL at 1s intervals.

---

## Test Failures

- **0 failures** in current local verification:
  - `npm test`: 88/88 passed (0 failed, 0 skipped).
  - `npm run test:browser`: 9/9 stages passed.
  - `npm run lint`: 0 errors.
  - `npm run data:validate`: passed.
  - `npm run build`: passed.
- Historical evaluation checkpoints preserve 6 source-conflict strict failures (cases 5, 6, 15, 20, 29, 34) and 3 earlier quota-blocked attempts from the 2026-12-21 sweep (documented transparently in `EVALUATION.md`).

---

## Deployment Status

- **Local Docker release:** Verified (`Dockerfile`, `compose.acceptance.yaml`, `scripts/release.js` — non-root user, migrations, seed verification, catalogue equality check, restart recovery, and `X-Twiggy-Revision` header).
- **Render Blueprint:** Prepared in `render.yaml` for a free Docker web service awaiting external Neon Free PostgreSQL + Render account connection.
- **Public hosting blocker:** Connected Railway trial expired and refused new project creation on 21–22 Dec 2026 (no billing or plan changes made). Public HTTPS web URL and public `/mcp` URL remain unavailable until an authorized free host + persistent PostgreSQL database are connected.

---

## Exact Implementation Plan

Following the rule **do not rebuild what already works**, apply minimal high-value finishing changes:

1. **Audit & status report (this milestone):** Commit and push `PROJECT_STATUS.md`.
2. **Evaluation metrics & `.env.example`:**
   - Extend `summarize()` in `scripts/eval/metrics.js` to explicitly output `taskSuccessRate`, `constraintViolationRate`, `allergenViolationRate`, `dietaryViolationRate`, and `budgetViolationRate` (preserving all existing fields).
   - Add `--summary` human-readable terminal table output to `scripts/eval/report.js` (keeping default JSON output unchanged).
   - Add unit assertions for the new rate fields in `test/evaluation.test.js`.
   - Document optional `RELEASE_SHA` in `.env.example`.
3. **Docs polish:**
   - Link `PROJECT_STATUS.md` and show the 8-metric summary + `--summary` command in `README.md`.
   - Update `PROJECT_STATUS.md` with post-change verification results.
4. **Full verification:**
   - Run `npm run lint`, `npm run build`, `npm test`, `npm run test:holdout`, `npm run test:browser`, and `scripts/smoke.js` against an ephemeral loopback server backed by a disposable PostgreSQL database (no pollution of `twiggy_genie` and zero unnecessary Gemini spend).
5. **Commit & push:** Push each verified milestone cleanly to `origin/main` and verify remote SHA.
