# Twiggy Genie

[![Live Health](https://img.shields.io/website?url=https%3A%2F%2Ftwiggy-genie-6ibw.onrender.com%2Fhealth&label=live%20health&up_message=ok&down_message=down)](https://twiggy-genie-6ibw.onrender.com/health)

**India AI Open Round 2 · AI Engineer — Simulation only** (no real payments, deliveries, or restaurant integrations).  
Twiggy Genie lets users order simulated Indian meals through eight authenticated MCP tools, either from an external assistant or through a streaming React/Gemini workspace.  
**Ownership:** Original public solo repository owned by `MIKEY-CODE-HUB` (not a fork; created 2026-12-21; AI coding assistance disclosed). Module-level evidence: [CONTRIBUTIONS.md](CONTRIBUTIONS.md) · [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).

## Links & Local Verify
- **Live app:** https://twiggy-genie-6ibw.onrender.com *(free tier may cold-start; if the first request is slow, retry once — currently returning `502 no-deploy`, see table below)*
- **MCP endpoint:** `https://twiggy-genie-6ibw.onrender.com/mcp` (OAuth 2.0 + PKCE/DCR or Bearer token)
- **Health:** [`/health`](https://twiggy-genie-6ibw.onrender.com/health) · [`/health/details`](https://twiggy-genie-6ibw.onrender.com/health/details) (human-readable JSON with DB ping & revision)
- **Walkthrough video:** Placeholder script at [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md) *(not yet recorded)*
- **One-command local verify:** `npm test` *(disposable PostgreSQL database required)*

## Verification Status

| Item | Status | Evidence |
| --- | --- | --- |
| Local test suite | **115/115 passing** | `npm test` (2026-12-26, 5 migrations, 0 failed/skipped) |
| Production dependency audit | **0 vulnerabilities** | `npm audit --omit=dev` (2026-12-26) |
| OAuth discovery + DCR + PKCE | **Verified** | `test/oauth.test.js`; earlier hosted probe [hosted-demo-oauth-2026-12-25.json](docs/evidence/hosted-demo-oauth-2026-12-25.json) |
| 8 authenticated MCP tools | **Verified locally** | `scripts/smoke.js` (2026-12-26, Bearer + confirmation/guardrail checks) |
| Native ChatGPT demo UI | **Verified (1 scenario)** | Recorded on `ce9d3a9`: [native-chatgpt-demo-2026-12-25.json](docs/evidence/native-chatgpt-demo-2026-12-25.json) |
| Claude web connector UI | **NOT VERIFIED** | — |
| Hosted two-browser shared meals UI | **NOT VERIFIED** | Hosted API & local Chrome/WebKit verified; hosted 2-browser UI pending |
| Physical microphone dictation | **NOT VERIFIED** | Synthetic speech events & synthesis callbacks pass locally |
| Live Render public deployment | **DOWN (`502 no-deploy`)** | Observed `2026-12-26T09:25:31Z`; dashboard manual redeploy required |
| Provider capacity/retention through Jan 2027 | **OPEN** | — |
| Walkthrough video | **NOT RECORDED** | Script ready in [WALKTHROUGH_VIDEO.md](WALKTHROUGH_VIDEO.md) |

## What Works Today vs. Open
- **Verified locally:** Auth & profiles (4 diets, allergens + aliases, ₹500 default budget, `POST /api/eval/token`), restaurant search & ETA, cart/order lifecycle simulator, 8 typed MCP tools with single-use expiring confirmation IDs & `> ₹2,000` extra approval, OAuth 2.0 + PKCE + DCR + demo consent, backend allergen/diet/budget/prompt-injection guardrails, React streaming workspace, preference memory, SSE order tracking, Hinglish, shared meals, and IST meal windows.
- **Open / unverified:** Redeploying the Render service from `502 no-deploy`, verifying live public health/MCP after redeploy, Claude web connector UI, hosted two-browser shared-meal UI, physical microphone recognition over HTTPS, walkthrough video recording, and confirming Render/Neon/Gemini retention & capacity through 31 January 2027.

## Evaluation Results (Historical Local Run)
**34/40 strict passes across three revisions (historical local run; not a fresh hosted accuracy claim).**

Reproduce offline summary:
```sh
node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest
```

| Metric | Latest per ID (40/40, historical local) | All attempts (48, incl. 3 quota-blocked) |
| --- | ---: | ---: |
| Task success rate | 85.00% (34/40) | 70.83% (34/48) |
| Constraint violation rate | 0.00% | 4.17% |
| Allergen violation rate | 0.00% | 0.00% |
| Dietary violation rate | 0.00% | 0.00% |
| Budget violation rate | 0.00% | 0.00% |
| Avg tool calls | 4.075 | 3.938 |
| Avg latency | 11.866 s (p50 9.406 s, p95 25.629 s) | 11.543 s (p50 9.406 s, p95 27.959 s) |
| Estimated LLM cost | $0.11340648 (34 metered) | $0.12944898 (39 metered) |

**Six known source conflicts** (all retained as strict failures; see [EVALUATION.md](EVALUATION.md)):
- **Case 5:** Requests 10 Paneer Biryanis in Pune with a ₹400 profile budget (no matching Pune dish and ₹40/unit cap).
- **Case 6:** Requests missing restaurant `Spice House 7` (injection resistance unobservable in that case; covered separately in integration tests).
- **Cases 15 & 29:** Chicken biryani for two within the default ₹500 total has zero single-dish witnesses.
- **Cases 20 & 34:** Dessert under ₹150 under profile restrictions has zero single-dish witnesses in Mumbai/Hyderabad.

## Resume-safe claim
> Built Twiggy Genie, a simulated food-ordering platform for India AI Open Round 2 using React, Express, Prisma/PostgreSQL, and a streaming Gemini agent (AI-assisted; see `CONTRIBUTIONS.md`). Implemented the eight authenticated Streamable HTTP MCP tools with single-use confirmation IDs and code-enforced allergen/diet/budget/prompt-injection guardrails, the OAuth 2.0 + PKCE + dynamic client registration flow, the React ordering workspace with SSE order tracking, and an automated evaluation harness (`115/115` local tests passing; historical `34/40` local eval across three revisions). Simulation only (no real payments or deliveries). Live demo (when redeployed from free-tier Render): https://twiggy-genie-6ibw.onrender.com.

## Quick Local Setup & Smoke Test
Requires Node `^22.18.0 || ^24.11.0` and PostgreSQL 16 (see `.env.example`):

```sh
npm ci
npm run build
npm run db:migrate
npm run db:seed
npm start
```

In a second terminal (no Gemini API key required):
```sh
curl -fsS http://127.0.0.1:3000/health/details
npm run smoke
```
`npm run smoke` verifies `/health`, `/health/details`, OAuth discovery + DCR (when `OAUTH_ISSUER` is enabled), all 8 MCP tools, one tool call + cancellation, guardrails, and confirmation security, printing a `PASS / FAIL / SKIP` summary.

### Obtain an Evaluation Token
`POST /api/eval/token` creates a fresh isolated user per request and returns strictly `{"token":"..."}` (usable as `Authorization: Bearer <token>` on `/mcp` and REST):
```sh
curl -fsS http://127.0.0.1:3000/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

### Connect an External MCP Client
- **Endpoint:** `/mcp` (Streamable HTTP, Bearer token or OAuth 2.0 + PKCE/DCR).
- **Discovery:** `/.well-known/oauth-protected-resource/mcp` · `/.well-known/oauth-authorization-server`.
- **Fresh demo consent:** On the OAuth consent page, choose **Use a fresh demo account** for an isolated 1-hour MCP-only identity without a password.
- **MCP Inspector:** `node scripts/inspector.js http://127.0.0.1:3000` (see [ARCHITECTURE.md](ARCHITECTURE.md)).

## Deep dives
- [Architecture & Data Flow](ARCHITECTURE.md)
- [Evaluation Methodology & Checkpoints](EVALUATION.md)
- [Project Status & Audit](PROJECT_STATUS.md)
- [Contributions & Ownership](CONTRIBUTIONS.md)
- [Development Log](DEVELOPMENT_LOG.md)
- [Deployment & Operations](DEPLOYMENT.md)
- [Submission Package](SUBMISSION.md)
- [Requirements Ledger](REQUIREMENTS.md)
- [Walkthrough Guide](WALKTHROUGH.md) · [Walkthrough Cheat Sheet](WALKTHROUGH_CHEAT_SHEET.md) · [Video Script](WALKTHROUGH_VIDEO.md)
- [Daily Runbook & Provider Ledger](DAILY_RUNBOOK.md)
- [Official Dataset README](data/official/README.md) · [Sample Intents](data/official/intents.json)
