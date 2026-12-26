# Development Log

Chronological summary derived strictly from the Git commit history of `https://github.com/MIKEY-CODE-HUB/twiggy-genie`.

> **History note:** This repository's commit history is **not flattened** — it contains incremental commits across six distinct calendar dates (**21–26 December 2026**). All commits prior to 2026-12-26 documentation updates share the email `sa.krishna264@gmail.com` (`MIKEY-CODE-HUB` on 21–22 & 26 Dec; `MIKEY` on 23–25 Dec). No commits were backdated or rewritten.

## 2026-12-21 — 26 commits (`MIKEY-CODE-HUB`)
- Validated official dataset (`twiggy_genie_v1`) and seeded PostgreSQL by source ID (`056e3d4`).
- Added account authentication, profile restriction checks, REST catalogue, and initial Streamable HTTP MCP server (`761af3b`, `416b12d`, `3f60235`).
- Added persistent cart, quote, order invariants, atomic expiring checkout quotes, 5-state simulator, 8 authenticated MCP tools, and private SSE order stream (`ab13a58`, `80e98e5`, `baecfda`, `525c94e`).
- Built agent turn persistence, MCP tool dispatcher, owner-bound approvals, React workspace, and live Gemini Chrome checkout test (`6938ad5`, `503aa15`, `e51540a`, `21826ac`, `1f110af`, `7e42a45`).
- Added Gemini admission bounds, evaluation runner/oracle, first partial official intent run (13 attempted, 7 strict passes, 3 quota-blocked), voice controls, shared meals (4th migration), Hinglish edits, IST meal windows, MCP Inspector check, Docker packaging, and safety holdouts (`d6af3b6` → `db45575`).

## 2026-12-22 — 19 commits (`MIKEY-CODE-HUB`)
- Pinned Prisma CLI's transitive `mysql2` dependency to `3.25.0` to resolve npm audit advisories (`266f50c`).
- Allowed safe withdrawals from invalidated carts while keeping checkout blocked (`9c48f09`).
- Added revision-checked atomic spice preference replacement and negation handling (`6d8d44a`, `3e4bed0`, `2212a27`).
- Scored grounded allergy alternatives, fixed singular `"dessert"` category search, preserved explicit cuisine across retries, and published 32-case follow-up + 3-case retest checkpoints (`9403eb3` → `022c267`, `a225a77`).
- Added exact eligible dish ID surfacing, live spice/negation browser checks, Render free-tier Blueprint, real expiry smoke checks, and speech cancellation/fallback tests (`f9c37fd`, `9a428c2`, `134f49d`, `3b6d4c7`, `b7c4804`, `2f38d05`).

## 2026-12-23 — 2 commits (`MIKEY`)
- Fixed quoted dish prices being misinterpreted as cart budget ceilings (`6f54cc1`).
- Recorded public HTTPS acceptance on Render + Neon PostgreSQL (`da025e6`).

## 2026-12-24 — 6 commits (`MIKEY`)
- Added persistent OAuth 2.0 + PKCE + Dynamic Client Registration (5th migration `20261224070000_oauth`) for external MCP clients (`efd5a68`).
- Recorded public OAuth and controlled Render restart acceptance (`5d9a116`).
- Made OAuth registration authentication explicit and preserved same-origin browser form `Origin` on consent (`126cbee`, `52bb4e3`, `1a3f727`, `5f3c336`).

## 2026-12-25 — 6 commits (`MIKEY`)
- Scoped Render proxy trust (`TRUST_PROXY_HOPS`) for per-client rate limiting (`20fe072`, `a5306e4`).
- Added isolated **Use a fresh demo account** OAuth consent and recorded native ChatGPT demo ordering acceptance (`ce9d3a9`, `09bd2fc`).
- Added isolated web demo sessions for shared-meal acceptance and cleared obsolete group review hints after placement (`8f70b1c`, `9b0f8d9`).

## 2026-12-26 — Credibility, Metrics & Verifiability Updates (`MIKEY-CODE-HUB`)
- Added repository audit and `PROJECT_STATUS.md` (`27c48e4`).
- Added explicit evaluation violation rates (`taskSuccessRate`, `constraintViolationRate`, `allergenViolationRate`, `dietaryViolationRate`, `budgetViolationRate`) and `--summary` terminal formatter (`d223f11`, `1728656`).
- Reconciled status report with upstream OAuth/demo commits, 115/115 passing tests, and live Render `502 (no-deploy)` check (`99c8735`).
- Added `WALKTHROUGH_CHEAT_SHEET.md` with exact code references for organizer walkthrough questions (`2237f62`).
- Added `CONTRIBUTIONS.md`, `DEVELOPMENT_LOG.md`, `WALKTHROUGH_VIDEO.md`, restructured `README.md` with verification table and single resume-safe claim, added human-readable `/health/details` (plus `?verbose=1`) while keeping `/health` backward-compatible, and added OAuth discovery/DCR + PASS/FAIL/SKIP summary checks to `scripts/smoke.js` (`0cc942e`, `0e3da41`, `dbf1399`).
- Verified live Render HTTPS recovery (`HTTP/2 200`, `x-twiggy-revision: 9b0f8d9ae07becaaaef8187d8a2717b9a0bd08a3`), ran live `scripts/smoke.js` (`5 PASS, 0 FAIL, 1 SKIP`) and live prompt-injection probe (`8/8` injected venues, `0` leaks), added `eval token contract covers all four diets with empty allergens and authenticates on MCP` test (`116/116` passing), added `docs/AGENT_TRANSCRIPTS.md`, added Walkthrough Q&A to `WALKTHROUGH_VIDEO.md` and `README.md`, and finalized Phase 10 README layout *(this commit)*.
