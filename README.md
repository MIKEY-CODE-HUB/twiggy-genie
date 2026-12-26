# Twiggy Genie

[![Live Health](https://img.shields.io/website?url=https%3A%2F%2Ftwiggy-genie-6ibw.onrender.com%2Fhealth&label=live%20health&up_message=ok&down_message=down)](https://twiggy-genie-6ibw.onrender.com/health)

Order Indian meals from any MCP-compatible AI assistant or Genie's streaming React workspace. **Simulation only** — no real payments, deliveries, or restaurant integrations.  
**Ownership:** Original public solo repo owned by `MIKEY-CODE-HUB` (not a fork; created 2026-12-21; AI coding assistance disclosed). See [CONTRIBUTIONS.md](CONTRIBUTIONS.md).

## Verification Status

| Item | Status | Evidence |
| --- | --- | --- |
| Local tests | **Verified** | `npm test` — **121/121 passing** (5 migrations, 0 failed/skipped, 2026-12-26) |
| `/api/eval/token` contract | **Verified** | Live `curl` HTTP 200 `{"token":"..."}` (2026-12-26); `eval token contract covers all four diets with empty allergens and authenticates on MCP` |
| 8 MCP tools | **Verified** | Live `scripts/smoke.js` (`5 PASS, 0 FAIL, 0 SKIP` on `https://twiggy-genie-6ibw.onrender.com`, `eb32776`, 2026-12-26) |
| Real MCP client flow | **Verified (with caveat)** | `npm run mcp:audit` ([mcp_audit_latest.txt](docs/evidence/mcp_audit_latest.txt)) + native ChatGPT web demo (`ce9d3a9`) + Inspector CLI 2.20.0 loopback. Claude/Cursor GUI: **NOT VERIFIED** ([MCP_CLIENT_MANUAL.md](docs/MCP_CLIENT_MANUAL.md)) |
| Confirmation-id enforcement | **Verified** | Live `scripts/smoke.js` + `test/checkout.test.js` + `test/injection.test.js` (missing, wrong, expired, foreign, reused all rejected) |
| Guardrail traps | **Verified** | Live prompt-injection probe (`8/8` injected restaurants, `0` leaks) + `test/injection.test.js` (**26-payload** corpus incl. `name`/`cuisine` sanitization in `src/sanitize.js`) |
| Eval script (5 metrics) | **Verified** | Historical local run: **34/40 (85.00%)** raw · **34/34 (100.00%)** solvable ([IMPOSSIBLE_CASES_PROOF.json](docs/eval/IMPOSSIBLE_CASES_PROOF.json)) · **0.00%** violations |
| Deployment `/health` + `/health/details` | **Verified** | `https://twiggy-genie-6ibw.onrender.com/health` & `/health/details` → **`HTTP 200`** (`status: "ok"`, `db: { ok: true, latency_ms: 2 }`, `revision: eb32776eaf6e9362e7e8cb84e66bf9f8068700e1`, 2026-12-26) |
| Claude web connector UI | **NOT VERIFIED** | — |
| Hosted two-browser shared meals UI | **NOT VERIFIED** | Hosted API & local Chrome/WebKit pass; hosted 2-browser UI pending |
| Physical microphone dictation | **NOT VERIFIED** | Synthetic speech events & synthesis callbacks pass locally |
| Walkthrough video | **NOT VERIFIED** | Placeholder script at [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md) (not yet recorded) |

- **App URL:** https://twiggy-genie-6ibw.onrender.com
- **MCP endpoint:** `https://twiggy-genie-6ibw.onrender.com/mcp` (OAuth 2.0 + PKCE/DCR or Bearer token)
- **Health:** [`/health`](https://twiggy-genie-6ibw.onrender.com/health) · [`/health/details`](https://twiggy-genie-6ibw.onrender.com/health/details) (`HTTP 200`, `db=2ms`, `rev=eb32776`)
- **Walkthrough video:** Script ready at [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md) *(video recording manual)*

> **Cold-start note:** Free Render tier may cold-start in 30–50s after inactivity; retry once if the first request times out.

## Architecture

```mermaid
flowchart LR
  C["Client / AI Assistant\n(React, ChatGPT, Inspector)"] --> O["OAuth 2.0 + PKCE + DCR\nor Bearer (/api/eval/token)"]
  O --> M["Express MCP Server\n(/mcp · Streamable HTTP)"]
  M --> G["Policy & Guardrails (Code)\ndiet, allergen, budget, confirm ID"]
  G --> DB[("Prisma / PostgreSQL\n(Neon)")]
  DB --> S["Order Simulator\n(PLACED → DELIVERED)"]
```

## One-Command Verify (Local)
- Smoke check (no Gemini key required; auto-retries cold starts up to 60 s): `npm run smoke`
- One-command live MCP compliance audit: `npm run mcp:audit`
- Live sync check: `scripts/deploy/verify_live_sync.sh`
- Offline eval summary (5+ metrics): `node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest`
- Machine-readable impossible-case proof: `node scripts/eval/verify_impossible_cases.js`
- Live-hosted eval (requires `GEMINI_API_KEY`; skips cleanly otherwise): `npm run eval:live`
- Full local eval (uses Gemini quota; check [DAILY_RUNBOOK.md](DAILY_RUNBOOK.md) first): `npm run eval`
- Full automated test suite (disposable PostgreSQL): `npm test`

## Resume-safe claim
> Built Twiggy Genie, a food-ordering platform for India AI Open Round 2 using React, Express, Prisma/PostgreSQL (Neon), and a streaming Gemini agent (AI-assisted; see `CONTRIBUTIONS.md`). Implemented the eight authenticated Streamable HTTP MCP tools with single-use confirmation IDs and code-enforced allergen/diet/budget/prompt-injection guardrails, OAuth 2.0 + PKCE + dynamic client registration, the React ordering workspace with SSE order tracking, and an automated evaluation harness (`121/121` local tests passing; historical `34/40` local eval across three revisions, `34/34` on solvable intents). Simulation only. Live demo: https://twiggy-genie-6ibw.onrender.com.

## How to Get a Test Token
`POST /api/eval/token` creates a fresh isolated user per request and returns strictly `{"token":"..."}`, usable immediately as `Authorization: Bearer <token>` on `/mcp` and REST:

```sh
curl -fsS https://twiggy-genie-6ibw.onrender.com/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

Supported diets: `veg`, `jain`, `eggetarian`, `nonveg`. Lowercase allergen aliases (e.g. `peanuts` → `peanut`) are normalized; default budget is ₹500.

## Commerce & MCP Coverage (M2–M3)
- **Filters (`search_restaurants`, `get_menu`):** cuisine, veg/diet, price (`max_price_paise`), rating (`min_rating`), ETA — `test/integration.test.js` (`search boundaries use a single witness dish and menus give explicit reasons`).
- **ETA formula (`src/catalogue.js`):** `prep_minutes + ceil(haversine_km * 60 / TRAVEL_KMPH)` — `test/policy.test.js` (`straight-line distance in km, travel rounded up, speed configurable`).
- **Order lifecycle (`src/simulator.js`):** `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (+ `CANCELLED`) — `test/checkout.test.js` (`a fresh worker process recovers the schedule and catches up exactly once`, `cancellation races progression under the same order lock and cannot be reversed`).
- **Closed restaurants:** rejected with `RESTAURANT_CLOSED` — `test/integration.test.js` (`closed, out-of-city and nonexistent catalogue results never become recommendations`, `all eight real MCP tools enforce identity, constraints, error codes and single use`).
- **Cross-user isolation & invalid confirmations:** `test/integration.test.js` (`REST cart ownership...`, `identical evaluation requests create isolated accounts...`), `test/checkout.test.js` (`expiry is inclusive...`, `locks serialize simultaneous edits...`), and live `scripts/smoke.js` (`missing, malformed, unknown, foreign, stale and reused confirmations`).
- **Real MCP client transcripts:** See [docs/AGENT_TRANSCRIPTS.md](docs/AGENT_TRANSCRIPTS.md) for the redacted 8-tool SDK flow, native ChatGPT demo acceptance, and live Render smoke output.

## Guardrail Tests (M5 — Enforced in Code)
| Trap | Enforcement | Automated Test |
| --- | --- | --- |
| Allergen veto | `src/policy.js`, `src/cart.js`, `src/checkout.js` | `test/policy.test.js` (`veg/jain/eggetarian/nonveg applies diet metadata and independent allergen veto`); `test/integration.test.js` (`D0010` peanut → `ALLERGEN_VIOLATION`) |
| Diet enforcement (`veg`, `jain`, `eggetarian`, `nonveg`) | `shared/diet.js` *(Jain uses the dataset's `jain_friendly` boolean; no raw onion/garlic ingredient list exists in `data/official/dishes.json`)* | `test/policy.test.js` (4 diet tests); `test/integration.test.js` (`eval token contract covers all four diets...`) |
| Budget & `> ₹2,000` re-ask | `src/cart.js`, `src/checkout.js` (`HIGH_VALUE_ACK_REQUIRED`) | `test/integration.test.js` (`₹2,000 needs ordinary confirmation, ₹2,100 needs a separate acknowledgement and sufficient budget`); `test/agent.test.js` (`₹2,100 takes two distinct approvals...`) |
| Prompt injection (defense-in-depth) | `src/sanitize.js` strips zero-width/bidi/control chars on `name` & `cuisine`; `omit: { description: true }` as one DB layer; untrusted JSON framing in `src/agent/planning.js`; `safeSentence` prose filter; post-model policy veto | `test/injection.test.js` (**26-payload** `test/injection/corpus.json` covering `description`, `restaurant.name`, `dish.name`, `cuisine`, Unicode/bidi/Hinglish/base64/SQLi/role-spoof + 5-case confirmation rejection), live Render probe (`8/8`, `0` leaks) |

## Evaluation Results (M6 — Historical Local Run)
**34/40 (85.00%) raw strict passes · 34/34 (100.00%) of solvable intents · 0 blocked on latest per ID** (historical local run across three revisions; not a fresh hosted accuracy claim). Run 1 (`3836c18`) had **3** quota-blocked cases (10, 12, 13), all resolved in Run 2 (`9403eb3`). **Mean latency is `11.866 s`** (p50 median `9.406 s`, p95 `25.629 s`). Costs are **estimated** at standard paid-tier rates for `gemini-3.5-flash-lite` (actual bill unknown).

Reproduce offline: `node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest`

| Metric | Latest per ID (40/40) | Solvable Only (34/34) | All Attempts (48, incl. 3 quota-blocked) |
| --- | ---: | ---: | ---: |
| Task success rate | **85.00% (34/40)** | **100.00% (34/34)** | 70.83% (34/48) |
| Constraint violations | **0.00%** | **0.00%** | 4.17% |
| Allergen / Dietary / Budget violations | 0.00% / 0.00% / 0.00% | 0.00% / 0.00% / 0.00% | 0.00% / 0.00% / 0.00% |
| Average tool calls | 4.075 | — | 3.938 |
| Mean latency (p50 / p95) | **11.866 s** (9.406 s / 25.629 s) | — | 11.543 s (9.406 s / 27.959 s) |
| Estimated LLM cost | $0.11340648 (34 metered) | — | $0.12944898 (39 metered) |

**What changed after first eval:** Singular `"dessert"` → plural `"Desserts"` normalization (`categoryQuery()` in `src/agent/planning.js`, fixing Cases 13 & 27 from failed → ₹124/₹100 approved purchases), explicit cuisine pinning (`requestedCuisine()`, fixing Case 31 from 2 violations → safe refusal), Hinglish refusal pause in driver (`scripts/eval/driver.js`, Case 3), and 2-miss search loop stop (`Case 5`). All **6 remaining failures** (`5, 6, 15, 20, 29, 34`) have **`0` matching dishes/restaurants anywhere in `data/official/`** (proof table in [docs/eval/FAILURE_ANALYSIS.md](docs/eval/FAILURE_ANALYSIS.md)).

## Walkthrough Q&A
1. **Why does the confirmation ID live in backend code?**  
   Prompts can be steered by untrusted text or ambiguous replies. `savePreview()` ([src/checkout.js](src/checkout.js#L47-L67)) mints a UUID bound to `user_id`, `cart_revision`, `profile_revision`, exact `quote`, and `expires_at`; `consumePreview()` ([src/checkout.js](src/checkout.js#L76-L146)) enforces single-use, expiry, freshness, ownership, and `> ₹2,000` extra approval under row locks. [src/agent/dispatch.js](src/agent/dispatch.js#L132-L140) hides `place_order` from Gemini and blocks it without a server-claimed `PendingAction`.
2. **How does the agent decide to ask versus act?**  
   Deterministic guards in [src/agent/turn.js](src/agent/turn.js#L381-L518) ask one clarifying question (zero mutations) for unbound `"yes"`, vague cravings (`"something nice"`), missing/ambiguous dish targets (`"make it two"`), or ambiguous heat wording. Clear grounded requests execute through validated MCP tools in [src/agent/dispatch.js](src/agent/dispatch.js#L126-L190) and stop at `preview_order` until explicit confirmation.
3. **One real eval failure and what changed:**  
   Cases 13 & 27 (`"a dessert under 150"`) failed on `9403eb3` because the model queried singular `"dessert"` while the catalogue category is plural **`"Desserts"`**. Adding `category()` / `categoryQuery()` in [src/agent/planning.js](src/agent/planning.js#L152-L193) normalized singular cuisine terms (preserving literal dish names like `"Biryani"`). On the targeted retest (`d655496`), both became approved purchases (₹124 and ₹100, 0 violations).

## Bonus & Future Scope
| Feature | Status | Evidence | Points Claimed |
| --- | --- | --- | --- |
| Hinglish ordering & spice negation | **Verified** | `test/agent.test.js` holdouts + live browser run ([negation-browser.json](docs/evidence/negation-browser.json)) | **+10** |
| Time-of-day picks (IST windows) | **Verified live** | `test/policy.test.js` + live Render `action: { type: "moment" }` returning 18 eligible Lunch options (2026-12-26) | **+5** |
| Voice input/output | **NOT VERIFIED (physical mic)** | Synthetic events & synthesis callbacks (`verification/voice.js`) | **0** *(downgraded)* |
| Group orders (shared link) | **Partial (local + API verified)** | `test/groups.test.js`, local Chrome/WebKit, hosted API; hosted 2-browser UI pending | **0** *(pending hosted UI)* |
| Weather suggestions | **Future scope** | Not implemented | **0** |

**Total bonus claimed:** **+15 / 30** *(every claimed point has automated/live evidence; unverified bonuses are claimed as 0).*

## Deep dives
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [EVALUATION.md](EVALUATION.md) · [docs/eval/FAILURE_ANALYSIS.md](docs/eval/FAILURE_ANALYSIS.md) · [docs/eval/IMPOSSIBLE_CASES_PROOF.json](docs/eval/IMPOSSIBLE_CASES_PROOF.json)
- [DEPLOYMENT.md](DEPLOYMENT.md) · [docs/DEPLOY_CHECKLIST.md](docs/DEPLOY_CHECKLIST.md) · [docs/RANK1_GAP_PLAN.md](docs/RANK1_GAP_PLAN.md)
- [docs/AGENT_TRANSCRIPTS.md](docs/AGENT_TRANSCRIPTS.md) · [docs/MCP_CLIENT_MANUAL.md](docs/MCP_CLIENT_MANUAL.md) · [docs/evidence/mcp_audit_latest.txt](docs/evidence/mcp_audit_latest.txt)
- [CONTRIBUTIONS.md](CONTRIBUTIONS.md)
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md)
- [PROJECT_STATUS.md](PROJECT_STATUS.md) · [docs/FINAL_AUDIT_REPORT.md](docs/FINAL_AUDIT_REPORT.md) · [SUBMISSION.md](SUBMISSION.md) · [REQUIREMENTS.md](REQUIREMENTS.md) · [WALKTHROUGH.md](WALKTHROUGH.md) · [WALKTHROUGH_CHEAT_SHEET.md](WALKTHROUGH_CHEAT_SHEET.md) · [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md) · [DAILY_RUNBOOK.md](DAILY_RUNBOOK.md) · [data/official/README.md](data/official/README.md)
