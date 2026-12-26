# Contributions & Ownership

Grounded strictly in Git commit history and GitHub repository metadata.

## Repository Identity
- **GitHub URL:** `https://github.com/MIKEY-CODE-HUB/twiggy-genie`
- **Owner:** `MIKEY-CODE-HUB` (public, non-fork, created `2026-12-21T12:01:15Z`)
- **Submission type:** Solo submission by `MIKEY-CODE-HUB` (same author email `sa.krishna264@gmail.com` across display names `MIKEY-CODE-HUB` and `MIKEY`).
- **Development workflow:** Owner-led architecture, debugging, verification, and release management, built with AI coding assistance (disclosed transparently in [README.md](README.md)).

## Challenge-Provided Assets
| Path | Origin |
| --- | --- |
| `data/official/restaurants.{json,csv}` | India AI Open Round 2 dataset (`twiggy_genie_v1`) |
| `data/official/dishes.{json,csv}` | India AI Open Round 2 dataset (`twiggy_genie_v1`) |
| `data/official/intents.json`, `data/official/README.md` | India AI Open Round 2 dataset (`twiggy_genie_v1`) |

## Module Ownership (Commit Evidence)

| Module / Area | Key Paths | Commit Evidence | Attribution |
| --- | --- | --- | --- |
| Data validation & PostgreSQL seed | `scripts/dataset.js`, `scripts/validate.js`, `scripts/seed.js`, `prisma/schema.prisma`, `prisma/migrations/` | `056e3d4`, `ab13a58`, `08960f7`, `efd5a68`, `c7e3d23` | `MIKEY-CODE-HUB` (AI-assisted) |
| Auth, profiles, bearer & browser sessions | `src/auth.js`, `src/profiles.js`, `src/browser.js`, `src/fields.js`, `src/policy.js`, `shared/diet.js` | `761af3b`, `6938ad5`, `8f70b1c` | `MIKEY-CODE-HUB` (AI-assisted) |
| Catalogue, cart, checkout & simulator | `src/catalogue.js`, `src/cart.js`, `src/checkout.js`, `src/orders.js`, `src/simulator.js`, `src/order-stream.js` | `416b12d`, `80e98e5`, `9c48f09`, `6d8d44a`, `6148a30`, `c7e3d23` | `MIKEY-CODE-HUB` (AI-assisted) |
| 8 authenticated MCP tools (`/mcp`) | `src/mcp.js`, `src/catalogue-schemas.js`, `src/commerce-schemas.js` | `416b12d`, `baecfda`, `a88008e` | `MIKEY-CODE-HUB` (AI-assisted) |
| OAuth 2.0 + PKCE + DCR & demo consent | `src/oauth.js`, `prisma/migrations/20261224070000_oauth/` | `efd5a68`, `126cbee`, `1a3f727`, `ce9d3a9` | `MIKEY-CODE-HUB` (`MIKEY`, AI-assisted) |
| Genie agent, safety extraction & guardrails | `src/agent/*.js`, `src/sanitize.js`, `shared/approval.js` | `6938ad5`, `e51540a`, `1f110af`, `d6af3b6`, `a2b29c8`, `f5e30c6`, `3e4bed0`, `99c8305`, `6f54cc1`, `0582619`, `c22ad69`, `dafb164`, `47521f0`, `d49024c` | `MIKEY-CODE-HUB` (AI-assisted) |
| React ordering workspace & UX | `frontend/src/*.jsx`, `frontend/src/api.js`, `frontend/src/style.css` | `503aa15`, `f9c37fd`, `9a428c2`, `8f70b1c`, `9b0f8d9`, `c7e3d23` | `MIKEY-CODE-HUB` (AI-assisted) |
| Optional features (Hinglish, IST picks, groups, memory, voice UI) | `frontend/src/voice.jsx`, `src/groups.js`, `frontend/src/groups.jsx`, `src/agent/memory.js`, `shared/moments.js` | `cec2b1a`, `08960f7`, `c72472f`, `615aaa4`, `b7c4804` | `MIKEY-CODE-HUB` (AI-assisted) |
| Evaluation harness & metrics | `scripts/eval/*.js`, `test/evaluation.test.js` | `3836c18`, `9403eb3`, `ae74e80`, `d223f11`, `990b29f`, `0582619` | `MIKEY-CODE-HUB` (AI-assisted) |
| Deployment, health, smoke & proxy policy | `Dockerfile`, `render.yaml`, `scripts/release.js`, `scripts/smoke.js`, `scripts/mcp-audit.js`, `src/http-policy.js`, `src/config.js`, `src/app.js` | `360d8a1`, `3b6d4c7`, `20fe072`, `0cc942e`, `b56d8ba`, `0582619`, `c7e3d23` | `MIKEY-CODE-HUB` (AI-assisted) |
| Automated tests & adversarial corpora | `test/*.test.js`, `test/injection/*.json`, `verification/*.js` | `ab13a58`, `54ac798`, `d655496`, `b7c4804`, `b56d8ba`, `990b29f`, `fa5dbf5`, `d8ecb51`, `f3be87b`, `d49024c` | `MIKEY-CODE-HUB` (AI-assisted) |
