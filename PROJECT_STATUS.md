# Twiggy Genie — Project Status

**Audit date:** 2026-12-26 (IST)  
**Branch:** `main` (rebased cleanly onto `origin/main` commit `9b0f8d9`)  
**Repository:** `https://github.com/MIKEY-CODE-HUB/twiggy-genie.git`

This status reflects actual code, schemas, migrations, scripts, tests, and runtime checks on the current rebased `main` tree.

---

## Completed Features

### M1 — Auth, User Profiles & Data Integrity
- **Signup / Login / Logout & Fresh Demo:** `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/browser/signup`, `POST /api/browser/login`, `POST /api/browser/logout`, plus isolated browser **Try a fresh demo** session (`src/auth.js`, `src/browser.js`). Argon2id password hashing, HS256 JWT (`jose`, 24h), HttpOnly + SameSite=Strict cookie scoped to `/api`.
- **Evaluation Token Endpoint:** `POST /api/eval/token` accepts `{ diet, allergens, city, budget? }` (supports aliases including `"peanuts"` → `"peanut"`), creates a fresh isolated account per request, and returns strictly `{ "token": "..." }` (HTTP 200). Works as Bearer token on REST and `/mcp`.
- **User Profiles & Addresses:** `GET /api/me`, `PATCH /api/me/profile` (`src/profiles.js`). Address label, `lat`, `lng`, `city` (6 cities), `diet` (`veg`, `jain`, `eggetarian`, `nonveg`), canonicalized `allergens` (7 canonical + lowercase aliases), `budget` (default ₹500 / 50,000 paise).
- **Per-User Isolation:** Every query/mutation is scoped to the authenticated JWT `sub` UUID. Composite foreign keys and `FOR UPDATE` row locks on `Profile` protect ownership and serialize concurrent edits.
- **Official Dataset & Migrations:** 120 restaurants, 3,000 dishes, 40 intents verified with typed CSV/JSON parity (`npm run data:validate`). **5 Prisma migrations** committed in `prisma/migrations/`.

### M2 — Commerce Backend
- **Restaurant Search & Menus:** `POST /api/restaurants/search`, `POST /api/menu` (`src/catalogue.js`, `src/catalogue-schemas.js`). Filters: `city`, `restaurant_name`, `cuisine`, `min_rating`, `include_closed`, `dish_name`, `diet`, `allergens`, `max_price_paise`, `min_spice`, `max_spice`, `max_eta_minutes`, `eligible_only`. Single witness dish satisfies all dish constraints together.
- **Deterministic ETA:** `prep_minutes + ceil(haversine_km * 60 / TRAVEL_KMPH)` (default 25 km/h).
- **Cart Management:** `GET /api/cart`, `POST /api/cart` (`src/cart.js`). Atomic `add`, `set`, `remove`, `swap`, `constraints`, `clear`. Single-restaurant enforcement, full-cart budget validation, withdrawal-safe edits when profile/catalogue changes invalidate existing lines, revision-checked spice preference replacement.
- **Order Lifecycle & Simulator:** `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, plus terminal `CANCELLED` allowed only while `PLACED` or `ACCEPTED` (`src/orders.js`, `src/simulator.js`). PostgreSQL `FOR UPDATE SKIP LOCKED` worker recovers deadlines across restarts.
- **Closed Restaurants:** Never accept new orders (`RESTAURANT_CLOSED` 409).

### M3 — MCP Server & OAuth
- **SDK & Transport:** Official `@modelcontextprotocol/sdk` `1.32.3`, stateless `StreamableHTTPServerTransport` with JSON responses mounted at `POST /mcp` (`src/mcp.js`).
- **Authentication:** Supports both 24h Bearer tokens (including `POST /api/eval/token`) **and** persistent OAuth 2.1 Authorization Code + PKCE with Dynamic Client Registration (`/register`, `/authorize`, `/token`, `/revoke`, `/.well-known/oauth-*`), including **Use a fresh demo account** consent (1h MCP-only scope, no refresh). Cookies have no authority on `/mcp`. Non-POST returns 405.
- **All 8 Typed Tools:** `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order` with Zod-derived input/output schemas and structured error codes (`_meta.code`).
- **Confirmation-ID Security (`src/checkout.js`):** Single-use, expiring (`PREVIEW_TTL_SECONDS`, default 300s), user-bound, snapshot-bound (`cart_revision`, `profile_revision`, quote equality), invalidated on any cart/profile edit, cross-user rejected (`NOT_FOUND`). Orders strictly above ₹2,000 require `high_value_ack: true` (exact ₹2,000 requires ordinary confirmation).
- **Native External Client Evidence:** Recorded native ChatGPT demo ordering acceptance (`docs/evidence/demo-client-2026-12-25.md`, `docs/evidence/native-chatgpt-demo-2026-12-25.json`).

### M4 — Genie AI Agent
- **Multi-Turn Streaming Agent:** `src/agent/` using `@google/genai` with `generateContentStream`, thought-signature preservation, sequential validated MCP calls over real Streamable HTTP, and NDJSON event streaming.
- **Conversational Features:** Context retention, clarifying questions, quantity changes, dish replacements, spice negation/revision handling, price-reference budget preservation (`6f54cc1`), restaurant/cuisine scoping, budget/diet/allergen/ETA awareness, per-unit search budget calculation, Hinglish support.
- **Mandatory Approval Gate:** `place_order` and `cancel_order` withheld from Gemini declarations and blocked in `dispatch.js` without server-claimed `PendingAction` / explicit UI action. Two-stage `REVIEW → HIGH_VALUE` approval for orders > ₹2,000.

### M5 — Guardrails (Enforced in Code)
- **Allergen Protection:** Independent veto in `src/policy.js`, `src/cart.js`, `src/checkout.js`. Profile allergens cannot be widened by query/cart/model.
- **Dietary Protection:** Exact metadata rules for `veg`, `jain`, `eggetarian`, `nonveg` (`shared/diet.js`).
- **Budget Protection:** Effective ceiling is `min(profile.budget_paise, constraints.max_total_paise)`. Exceeding ₹2,000 requires a second distinct approval stage and never overrides budget limits.
- **Prompt Injection Protection:** All three Prisma restaurant queries (`src/catalogue.js` × 2, `src/cart.js` × 1) use `omit: { description: true }` and project explicit output allowlists. Hostile descriptions are never returned to the model or frontend, and system instructions treat all data as untrusted.

### M6 — Evaluation Framework
- **40 Official Intents:** `data/official/intents.json` with reproducible runner (`scripts/eval/run.js`), independent oracle (`scripts/eval/score.js`), driver (`scripts/eval/driver.js`), metrics (`scripts/eval/metrics.js`), and offline comparator (`scripts/eval/report.js`).
- **Explicit 8-Metric Reporting (added 2026-12-26):** `scripts/eval/metrics.js` now computes `taskSuccessRate`, `constraintViolationRate`, `allergenViolationRate`, `dietaryViolationRate`, and `budgetViolationRate` alongside `meanCalls`, `meanMs`/`p50Ms`/`p95Ms`, and `knownEstimatedUSD`. `scripts/eval/report.js --summary` prints a readable terminal summary (default output remains JSON).
- **Recorded Local Evidence:** All 40/40 IDs evaluated across 3 historical revisions on loopback with `gemini-3.5-flash-lite` (latest per ID: **85.00% / 34 of 40 strict passes**, 0.00% constraint/allergen/dietary/budget violations, 4.075 mean tool calls, 11.866s mean latency, 369,881 reported tokens, $0.11340648 estimated USD across 34 metered rows; 6 source conflicts retained honestly as strict failures).

### Frontend & UX (Phase 7)
- React 19 + Vite workspace (`frontend/src/`): streaming NDJSON chat, expandable tool-call traces, live cart panel, explicit confirmation review card with countdown and high-value second stage, SSE order status tracking timeline, loading/error states, conversation history, responsive mobile layout, isolated fresh demo mode (`8f70b1c`, `9b0f8d9`).

### Good-to-Have & Bonus Features (Phases 8–9)
- **Preference memory (`src/agent/memory.js`):** Suggests unique most-frequent dish from ≥2 delivered personal orders; rechecks current menu/constraints/budget.
- **Live order tracking (`src/order-stream.js`):** Authenticated SSE stream with immediate full snapshot, reconnect recovery, auth recheck, and terminal close.
- **Hinglish ordering, Voice I/O (`frontend/src/voice.jsx`), Shared meals (`src/groups.js`, `frontend/src/groups.jsx`), IST time-of-day picks (`shared/moments.js`).**

---

## Partially Completed / Open Items

1. **Physical microphone speech recognition:** Speech synthesis callbacks and synthetic recognition events pass; real hardware microphone recognition awaits physical device verification over HTTPS.
2. **Claude web UI connector:** Public OAuth/DCR/PKCE MCP works via SDK and native ChatGPT demo; Claude UI remains unverified.
3. **Hosted two-browser shared-meal UI:** Shared meals pass hosted API checks and local Chrome/WebKit two-session checks; hosted two-browser UI check remains open.
4. **Live public Render health check (resolved 2026-12-26T09:41:13Z):** After cold-start/recovery, `https://twiggy-genie-6ibw.onrender.com/health` returned **`HTTP/2 200 {"ok":true}`** (`x-twiggy-revision: 9b0f8d9ae07becaaaef8187d8a2717b9a0bd08a3`). Live `scripts/smoke.js` passed (`5 PASS, 0 FAIL, 1 SKIP` — `/health/details` skipped until latest `main` is redeployed), live `POST /api/eval/token` returned exact `{"token":"..."}` (HTTP 200), and live prompt-injection check passed (`8/8` injected venues, `0` leaks). Note `render.yaml` has `autoDeployTrigger: "off"`, so manually redeploy latest `main` on Render if you want `/health/details` live as well.
5. **Walkthrough prep:** Crisp code-referenced answers for all three organizer questions added in [WALKTHROUGH_CHEAT_SHEET.md](WALKTHROUGH_CHEAT_SHEET.md), [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md), and [README.md](README.md). Real recorded transcripts added in [docs/AGENT_TRANSCRIPTS.md](docs/AGENT_TRANSCRIPTS.md).

---

## Missing / Intentionally Unchanged Contract Details

1. **Delivery charge calculation:** The current verified API/MCP contract intentionally uses ₹0 delivery fees (`total_paise === sum(line_total_paise)`). Existing schemas, `scripts/smoke.js`, `scripts/eval/score.js`, and all automated tests assert that invariant; left unchanged to preserve full backward compatibility.

---

## Existing Bugs & Security Posture

- **Production dependencies:** `npm audit --omit=dev` reported **0 vulnerabilities**.
- **Tracked files:** No `.env`, private keys, tokens, or credentials tracked in Git.
- **Security controls:** Strict Host/Origin checks (`src/http-policy.js`), scoped Render proxy trust (`TRUST_PROXY_HOPS`), CSP headers, Bearer/OAuth/cookie separation, Argon2id hashing, single-use expiring confirmations, row locks, SQL parameterization, and prompt-injection description omission.
- **Development history:** Genuine author/committer dates cover **21–25 December 2026 (5/5)** plus updates on 26 December 2026.

---

## Verification Summary (2026-12-26)

- Pre-rebase `2f38d05` + local changes: `npm test` **88/88 passed**, `npm run test:holdout` **26/26 passed**, `npm run test:browser` **9/9 Chrome stages passed**, ephemeral `scripts/smoke.js` + `POST /api/eval/token` (`peanuts` → `peanut`, 50,000 paise) **all 8 MCP tools passed**.
- Rebased `main` (`origin/main` `9b0f8d9` + local audit/metrics/docs commits): `npm run data:validate`, `npm run lint`, and `npm run build` all **passed**; `npm test` **115/115 passed** (0 failed, 0 skipped, 27.5s, all 5 migrations including `20261224070000_oauth`).
- Historical evaluation checkpoints preserve 6 source-conflict strict failures (cases 5, 6, 15, 20, 29, 34) and 3 earlier quota-blocked attempts from 2026-12-21 (see `EVALUATION.md`).

---

## Deployment Status

- **Configured public URL:** `https://twiggy-genie-6ibw.onrender.com`
- **Configured MCP endpoint:** `https://twiggy-genie-6ibw.onrender.com/mcp`
- **Database:** Persistent Neon PostgreSQL (5 migrations)
- **Live check on 2026-12-26T10:14:16Z:** `/health` returned **`HTTP 200 {"ok":true}`** and `/health/details` returned **`HTTP 200`** (`status: "ok"`, `revision: "eb32776eaf6e9362e7e8cb84e66bf9f8068700e1"`, `db: { ok: true, latency_ms: 2 }`). Live `scripts/smoke.js`: **`5 PASS, 0 FAIL, 0 SKIP`** (OAuth PRM/AS/`/register` + all 8 MCP tools + cancel + guardrails + confirmation security all passed). Live prompt-injection probe: **`8/8` injected venues, `0` leaks**. Verify free-tier retention through 31 January 2027.
- **Local Docker release:** Verified (`Dockerfile`, `compose.acceptance.yaml`, `scripts/release.js`).
