# Contributions & Ownership

This document is strictly based on Git commit history and GitHub repository metadata inspected on **2026-12-26**.

## Repository Metadata (Evidence)
- **GitHub URL:** `https://github.com/MIKEY-CODE-HUB/twiggy-genie`
- **Owner:** `MIKEY-CODE-HUB` (`visibility: public`, `created_at: 2026-12-21T12:01:15Z`)
- **Fork status:** `fork: false`, `parent: null`, `source: null` (original repository, not a fork)
- **Submission type:** Solo submission owned by `MIKEY-CODE-HUB`. All 64 commits prior to this document share the single commit email `sa.krishna264@gmail.com` under two local Git display names: `MIKEY-CODE-HUB` (21–22 Dec, 26 Dec) and `MIKEY` (23–25 Dec).
- **AI coding assistance disclosure:** As previously disclosed in `WALKTHROUGH.md`, AI coding assistance was used during development, testing, debugging, and documentation. Human ownership confirmation is noted below where appropriate.

## Challenge-Provided Assets (Not Authored by Owner)
| Path | Origin | Evidence |
| --- | --- | --- |
| `data/official/restaurants.json`, `restaurants.csv` | India AI Open Round 2 dataset (`twiggy_genie_v1`) | `data/official/README.md` |
| `data/official/dishes.json`, `dishes.csv` | India AI Open Round 2 dataset (`twiggy_genie_v1`) | `data/official/README.md` |
| `data/official/intents.json` | India AI Open Round 2 dataset (`twiggy_genie_v1`) | `data/official/README.md` |
| `data/official/README.md` | India AI Open Round 2 dataset (`twiggy_genie_v1`) | `data/official/README.md` |

## Repository Modules (Commit Evidence)

| Module / Area | Key Paths | Commit Evidence | Author / Status |
| --- | --- | --- | --- |
| Data validation & PostgreSQL seed | `scripts/dataset.js`, `scripts/validate.js`, `scripts/seed.js`, `prisma/schema.prisma`, `prisma/migrations/` | `056e3d4`, `ab13a58`, `08960f7`, `efd5a68` | `MIKEY-CODE-HUB` / `MIKEY` (same email; AI-assisted — needs owner confirmation of exact hand-written share) |
| Auth, profiles, bearer & browser sessions | `src/auth.js`, `src/profiles.js`, `src/browser.js`, `src/fields.js`, `src/policy.js`, `shared/diet.js` | `761af3b`, `6938ad5`, `8f70b1c` | `MIKEY-CODE-HUB` / `MIKEY` (AI-assisted) |
| Catalogue, cart, checkout & simulator | `src/catalogue.js`, `src/cart.js`, `src/checkout.js`, `src/orders.js`, `src/simulator.js`, `src/order-stream.js` | `416b12d`, `80e98e5`, `9c48f09`, `6d8d44a` | `MIKEY-CODE-HUB` (AI-assisted) |
| 8 authenticated MCP tools (`/mcp`) | `src/mcp.js`, `src/catalogue-schemas.js`, `src/commerce-schemas.js` | `416b12d`, `baecfda`, `a88008e` | `MIKEY-CODE-HUB` (AI-assisted) |
| OAuth 2.0 + PKCE + DCR & demo consent | `src/oauth.js`, `prisma/migrations/20261224070000_oauth/` | `efd5a68`, `126cbee`, `1a3f727`, `ce9d3a9` | `MIKEY` (same email; AI-assisted) |
| Genie streaming agent & guardrails | `src/agent/*.js`, `shared/approval.js` | `6938ad5`, `e51540a`, `1f110af`, `d6af3b6`, `a2b29c8`, `f5e30c6`, `3e4bed0`, `99c8305`, `6f54cc1` | `MIKEY-CODE-HUB` / `MIKEY` (AI-assisted) |
| React ordering workspace & UX | `frontend/src/*.jsx`, `frontend/src/api.js`, `frontend/src/style.css` | `503aa15`, `f9c37fd`, `9a428c2`, `8f70b1c`, `9b0f8d9` | `MIKEY-CODE-HUB` / `MIKEY` (AI-assisted) |
| Bonus: voice, groups, memory, IST picks | `frontend/src/voice.jsx`, `src/groups.js`, `frontend/src/groups.jsx`, `src/agent/memory.js`, `shared/moments.js` | `cec2b1a`, `08960f7`, `c72472f`, `615aaa4`, `b7c4804` | `MIKEY-CODE-HUB` (AI-assisted) |
| Evaluation harness & rate metrics | `scripts/eval/*.js`, `test/evaluation.test.js` | `3836c18`, `9403eb3`, `ae74e80`, `d223f11` | `MIKEY-CODE-HUB` (AI-assisted) |
| Deployment, health, smoke & proxy policy | `Dockerfile`, `render.yaml`, `scripts/release.js`, `scripts/smoke.js`, `src/http-policy.js`, `src/config.js`, `src/app.js` | `360d8a1`, `3b6d4c7`, `20fe072`, plus 2026-12-26 health/smoke updates | `MIKEY-CODE-HUB` / `MIKEY` (AI-assisted) |
| Automated tests & verification scripts | `test/*.test.js`, `verification/*.js` | `ab13a58`, `54ac798`, `d655496`, `b7c4804`, `d223f11` | `MIKEY-CODE-HUB` / `MIKEY` (AI-assisted) |

## Items Needing Owner Confirmation
- Confirm personally which modules you wrote directly vs. directed/reviewed with AI coding assistance before using any claim on a resume or interview.
- Confirm whether the two Git display names (`MIKEY-CODE-HUB` and `MIKEY`, both `sa.krishna264@gmail.com`) represent the same solo author.
