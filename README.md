# Twiggy Genie

Order Indian meals from any MCP-compatible AI assistant or Genie's streaming React workspace. **Simulation only** — no real payments, deliveries, or restaurant integrations.  
**Ownership:** Original public solo repository owned by `MIKEY-CODE-HUB` (not a fork; AI coding assistance disclosed). See [CONTRIBUTIONS.md](CONTRIBUTIONS.md).

## Links
- **Live app (deployment lag noted below):** https://twiggy-genie-6ibw.onrender.com
- **MCP endpoint:** `https://twiggy-genie-6ibw.onrender.com/mcp` (OAuth 2.0 + PKCE/DCR or Bearer token)
- **Health:** [`/health`](https://twiggy-genie-6ibw.onrender.com/health) · [`/health/details`](https://twiggy-genie-6ibw.onrender.com/health/details)

> **Cold-start note:** Free Render tier may cold-start in 30–50 s after inactivity; retry once if the first request times out.

## Verification Status (commit `d49024c`)

Only checks executed on **`d49024c`** carry numbers below. All other checks are marked **NOT VERIFIED** for this commit.

| Item | Status | Evidence / Note |
| --- | --- | --- |
| Local test suite | **Verified** | `npm test` — **136/136 passing**, 0 failed, 0 skipped, 6 migrations (34.1 s) |
| ESLint | **Verified** | `npm run lint` — **0 errors, 0 warnings** |
| Dataset seeding (during tests) | **Verified** | 120 restaurants, 3,000 dishes committed cleanly in test DB |
| `/api/eval/token` contract (local) | **Verified** | Covered in `npm test` (`test/integration.test.js` — all four diets, empty allergens, MCP Bearer auth) |
| 8 MCP tools & confirmation IDs (local) | **Verified** | Covered in `npm test` (`test/integration.test.js`, `test/checkout.test.js`, `test/injection.test.js`) |
| Safety extraction & scoping (local) | **Verified** | Covered in `npm test` (`test/phase1-safety.test.js` 162-case corpus, `test/phase1-fixes.test.js`, `test/phase1-property.test.js`) |
| Build (`npm run build`) | **NOT VERIFIED** | Not re-run on `d49024c` |
| Hosted deployment sync (`d49024c`) | **NOT VERIFIED** | Live Render host still runs an earlier revision pending manual deploy + migration `20261226160000_cart_constraints_expiry` |
| Hosted `/health`, `/health/details`, `npm run smoke`, `npm run mcp:audit` | **NOT VERIFIED** | Not run against `d49024c` |
| Full M6 40-intent live Gemini eval | **NOT VERIFIED** | Not re-run on `d49024c` (see [EVALUATION.md](EVALUATION.md)) |
| Live Gemini `extractSafety()` (40-case `TUNED` set) | **NOT VERIFIED** | Prior run on `f3be87b` hit upstream `503 GEMINI_UNAVAILABLE` (see [EVALUATION.md](EVALUATION.md)) |
| Real GUI MCP client (Claude / Cursor) | **NOT VERIFIED** | — |
| Hosted two-browser group meals UI | **NOT VERIFIED** | — |
| Physical microphone dictation | **NOT VERIFIED** | — |
| Walkthrough video | **NOT VERIFIED** | Not recorded |

## Architecture

```mermaid
flowchart LR
  C["Client / AI Assistant\n(React, MCP client)"] --> O["OAuth 2.0 + PKCE + DCR\nor Bearer (/api/eval/token)"]
  O --> M["Express MCP Server\n(/mcp · Streamable HTTP)"]
  M --> G["Policy & Guardrails (Code)\ndiet, allergen, budget, confirm ID"]
  G --> DB[("Prisma / PostgreSQL\n(Neon)")]
  DB --> S["Order Simulator\n(PLACED → DELIVERED)"]
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for details.

## Quick Verification
```sh
npm run lint
npm run build
npm test
npm run smoke          # No Gemini key required; pass a URL to check a hosted instance
npm run mcp:audit      # Live MCP compliance audit against configured target
npm run eval           # Uses Gemini quota; runs M6 evaluation harness
npm run eval:live      # Requires --confirm-quota and GEMINI_API_KEY
```

## How to Get a Test Token
`POST /api/eval/token` creates a fresh isolated user per request and returns strictly `{"token":"..."}`, usable as `Authorization: Bearer <token>` on `/mcp` and REST:

```sh
curl -fsS https://twiggy-genie-6ibw.onrender.com/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

Supported diets: `veg`, `jain`, `eggetarian`, `nonveg`. Lowercase allergen aliases (e.g. `peanuts` → `peanut`) are normalized; default budget is ₹500.

## Core Safeguards (Enforced in Code)
- **Allergen & diet policy:** [src/policy.js](src/policy.js), [shared/diet.js](shared/diet.js), [src/cart.js](src/cart.js), [src/checkout.js](src/checkout.js). Profile restrictions always apply.
- **Safety extraction:** [src/agent/safety-extract.js](src/agent/safety-extract.js) combines a deterministic multilingual lexicon with strict-schema `gemini().extractSafety()` ([src/agent/gemini.js](src/agent/gemini.js)).
  - Casual English `"no ..."` dish dislikes are separated from allergies and enforced as conversation-scoped `excluded_terms` (`EXCLUDED_DISH_TERM` in [src/agent/dispatch.js](src/agent/dispatch.js)).
  - `"no onion"` / `"no garlic"` do **not** set `diet: "jain"`; they explain that dishes only carry a `jain_friendly` boolean, not an ingredient list.
  - Negation is scoped to the sub-clause it negates.
  - `extractSafety()` is skipped for non-food/non-reaction turns (`"yes"`, `"make it two"`, `"track my order"`) and only asks on provider failure when a health/food-reaction cue is present.
- **Restricted scope & expiry:** Chat restrictions live on `Conversation.state.limits`; MCP cart restrictions expire on order placement or `CART_CONSTRAINTS_TTL_SECONDS` (default 3,600 s). Individual temporary restrictions can be removed only via explicit UI-only endpoints (`POST /api/cart/restrictions/remove`, `POST /api/conversations/:chatId/restrictions/remove`), never via MCP.
- **Confirmation gate & budget:** [src/checkout.js](src/checkout.js) enforces single-use, unexpired, owner-bound confirmation IDs from `preview_order` and separate approval above ₹2,000 (`HIGH_VALUE_ACK_REQUIRED`). `place_order` and `cancel_order` are hidden from the model in [src/agent/dispatch.js](src/agent/dispatch.js).
- **ETA & lifecycle:** [src/catalogue.js](src/catalogue.js) computes `prep_minutes + ceil(haversine_km * 60 / TRAVEL_KMPH)`. [src/simulator.js](src/simulator.js) advances `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (+ `CANCELLED`). Closed restaurants return `RESTAURANT_CLOSED`.
- **Prompt-injection defense:** [src/sanitize.js](src/sanitize.js) strips control/zero-width/bidi characters; catalogue queries omit descriptions; tool outputs are framed as data; code vetoes every mutation after model output.

## Documentation
- [ARCHITECTURE.md](ARCHITECTURE.md) — system flow, data model, safety and MCP boundaries
- [EVALUATION.md](EVALUATION.md) — verification status on `d49024c` and how to reproduce evaluations
- [CONTRIBUTIONS.md](CONTRIBUTIONS.md) — repository identity, challenge assets, and module ownership
- [data/official/README.md](data/official/README.md) — dataset schema from the challenge brief
