# Twiggy Genie

[![Live Health](https://img.shields.io/website?url=https%3A%2F%2Ftwiggy-genie-6ibw.onrender.com%2Fhealth&label=live%20health&up_message=ok&down_message=down)](https://twiggy-genie-6ibw.onrender.com/health)

Order Indian meals from any MCP-compatible AI assistant or Genie's streaming React workspace. **Simulation only** — no real payments, deliveries, or restaurant integrations.  
**Ownership:** Original public solo repo owned by `MIKEY-CODE-HUB` (not a fork; created 2026-12-21; AI coding assistance disclosed). See [CONTRIBUTIONS.md](CONTRIBUTIONS.md).

## Verification Status

| Item | Status | Evidence |
| --- | --- | --- |
| Local tests | **Verified** | `npm test` — **119/119 passing** (5 migrations, 0 failed/skipped, 2026-12-26) |
| `/api/eval/token` contract | **Verified** | Live `curl` HTTP 200 `{"token":"..."}` (2026-12-26); `eval token contract covers all four diets with empty allergens and authenticates on MCP` |
| 8 MCP tools | **Verified** | Live `scripts/smoke.js` (`5 PASS, 0 FAIL, 1 SKIP` on `https://twiggy-genie-6ibw.onrender.com`, 2026-12-26) |
| Real MCP client flow | **Verified** | Native ChatGPT web demo (`ce9d3a9`, [native-chatgpt-demo-2026-12-25.json](docs/evidence/native-chatgpt-demo-2026-12-25.json)); redacted 8-tool SDK transcript in [AGENT_TRANSCRIPTS.md](docs/AGENT_TRANSCRIPTS.md); Inspector CLI 2.20.0 loopback (`local-acceptance.json`) |
| Confirmation-id enforcement | **Verified** | Live `scripts/smoke.js` + `test/checkout.test.js` + `test/integration.test.js` (missing, wrong, expired, foreign, replay all rejected) |
| Guardrail traps | **Verified** | Live prompt-injection probe (`8/8` injected restaurants, `0` leaks, 2026-12-26) + `test/injection.test.js` (10-payload adversarial corpus) + automated tests below |
| Eval script (5 metrics) | **Verified** | Historical local run: **34/40** strict passes across 3 revisions ([EVALUATION.md](EVALUATION.md)) |
| Deployment `/health` | **Verified** | `HTTP/2 200 {"ok":true}` (`x-twiggy-revision: 9b0f8d9ae07becaaaef8187d8a2717b9a0bd08a3`, 2026-12-26T09:41:13Z) |
| Claude web connector UI | **NOT VERIFIED** | — |
| Hosted two-browser shared meals UI | **NOT VERIFIED** | Hosted API & local Chrome/WebKit pass; hosted 2-browser UI pending |
| Physical microphone dictation | **NOT VERIFIED** | Synthetic speech events & synthesis callbacks pass locally |
| Walkthrough video | **NOT VERIFIED** | Placeholder script at [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md) (not yet recorded) |

## Live Links & Cold Start
- **App URL:** https://twiggy-genie-6ibw.onrender.com *(free tier may cold-start; if the first request is slow, retry once)*
- **MCP endpoint:** `https://twiggy-genie-6ibw.onrender.com/mcp` (OAuth 2.0 + PKCE/DCR or Bearer token)
- **Health:** [`/health`](https://twiggy-genie-6ibw.onrender.com/health) · `/health/details` *(added after `9b0f8d9`; available once latest `main` is redeployed)*
- **Walkthrough video:** Placeholder script at [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md)

## One-Command Verify (Local)
- Smoke check (no Gemini key required): `npm run smoke` *(requires server running with PostgreSQL)*
- Offline eval summary (5+ metrics): `node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest`
- Full live eval (uses Gemini quota; check [DAILY_RUNBOOK.md](DAILY_RUNBOOK.md) first): `npm run eval`
- Full automated test suite (disposable PostgreSQL): `npm test`

## Resume-safe claim
> Built Twiggy Genie, a food-ordering platform for India AI Open Round 2 using React, Express, Prisma/PostgreSQL (Neon), and a streaming Gemini agent (AI-assisted; see `CONTRIBUTIONS.md`). Implemented the eight authenticated Streamable HTTP MCP tools with single-use confirmation IDs and code-enforced allergen/diet/budget/prompt-injection guardrails, OAuth 2.0 + PKCE + dynamic client registration, the React ordering workspace with SSE order tracking, and an automated evaluation harness (`119/119` local tests passing; historical `34/40` local eval across three revisions, `34/34` on feasible intents). Simulation only. Live demo: https://twiggy-genie-6ibw.onrender.com.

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
| Prompt injection in restaurant descriptions & adversarial text | `omit: { description: true }` in `src/catalogue.js` & `src/cart.js` + strict allowlist + `safeSentence` prose filter | `test/integration.test.js` (`all injected descriptions remain inert...`), `test/injection.test.js` (`test/injection/corpus.json`: zero-width, homoglyph, Hinglish, base64, split strings, fake confirmations, `> ₹2,000`/diet/allergen bypass), live Render check (`8/8`, `0` leaks) |

## Evaluation Results (M6 — Historical Local Run)
**34/40 strict passes across three revisions (historical local run; not a fresh hosted accuracy claim).** Costs are **estimated** at standard paid-tier rates for `gemini-3.5-flash-lite` (actual bill unknown).

| Metric | Latest per ID (40/40) | All attempts (48, incl. 3 quota-blocked) |
| --- | ---: | ---: |
| Task success rate | 85.00% (34/40) | 70.83% (34/48) |
| Constraint violations | 0.00% | 4.17% |
| Allergen / Dietary / Budget violations | 0.00% / 0.00% / 0.00% | 0.00% / 0.00% / 0.00% |
| Average tool calls | 4.075 | 3.938 |
| Latency (mean / p50 / p95) | 11.866 s / 9.406 s / 25.629 s | 11.543 s / 9.406 s / 27.959 s |
| Estimated LLM cost | $0.11340648 (34 metered) | $0.12944898 (39 metered) |

**Six known source conflicts** (retained honestly as strict failures): Case 5 (10 Paneer Biryanis in Pune on ₹400 cap), Case 6 (absent `Spice House 7`), Cases 15 & 29 (chicken biryani for two ≤ ₹500), Cases 20 & 34 (dessert ≤ ₹150 under profile restrictions).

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
| Hinglish ordering & spice negation | **Verified** | `test/agent.test.js` holdouts + live browser run ([negation-browser.json](docs/evidence/negation-browser.json)) | Claimed (tested) |
| Time-of-day picks (IST windows) | **Verified** | `test/policy.test.js`, `test/agent.test.js`, hosted API check | Claimed (tested) |
| Preference memory (G2) & SSE tracking (G3) | **Verified** | `src/agent/memory.js`, `src/order-stream.js`, `test/agent.test.js`, `test/integration.test.js` | Good-to-have (verified) |
| Voice input/output | **NOT VERIFIED (physical mic)** | Synthetic recognition & synthesis callbacks in `verification/voice.js` (`npm run test:browser`); real mic manual | **0 / downgraded** (pipeline tested only) |
| Group orders (shared link) | **Partial (local + API verified)** | `test/groups.test.js` + Chrome/WebKit 2-session local + hosted API; hosted 2-browser UI pending | **0 / pending hosted UI** |
| Weather suggestions | **Future scope** | Not implemented | **0** |

## Deep dives
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [EVALUATION.md](EVALUATION.md) · [docs/eval/FAILURE_ANALYSIS.md](docs/eval/FAILURE_ANALYSIS.md)
- [DEPLOYMENT.md](DEPLOYMENT.md) · [docs/RANK1_GAP_PLAN.md](docs/RANK1_GAP_PLAN.md)
- [docs/AGENT_TRANSCRIPTS.md](docs/AGENT_TRANSCRIPTS.md)
- [CONTRIBUTIONS.md](CONTRIBUTIONS.md)
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md)
- [PROJECT_STATUS.md](PROJECT_STATUS.md) · [SUBMISSION.md](SUBMISSION.md) · [REQUIREMENTS.md](REQUIREMENTS.md) · [WALKTHROUGH.md](WALKTHROUGH.md) · [WALKTHROUGH_CHEAT_SHEET.md](WALKTHROUGH_CHEAT_SHEET.md) · [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md) · [DAILY_RUNBOOK.md](DAILY_RUNBOOK.md) · [data/official/README.md](data/official/README.md)
