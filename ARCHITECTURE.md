# Twiggy Genie Architecture

One Express/Node process serves the built React app, authenticated REST APIs, Server-Sent Events (`/api/orders/:order_id/events`), OAuth 2.0 + PKCE + DCR endpoints, and the stateless Streamable HTTP MCP server (`/mcp`). PostgreSQL (via Prisma 7) stores users, profiles, catalogue data, carts, previews, orders, conversations, group meals, and OAuth grants.

## Request & Agent Flow

```text
React / External MCP Client
  → OAuth 2.0 (PKCE/DCR) or Bearer token (/api/eval/token) or HttpOnly session cookie (/api)
  → Express routes (Host + exact Origin validation, rate limits)
  → Conversation store (admits one active run per user, deduplicates client_message_id)
  → Safety extraction (src/agent/safety-extract.js + strict-schema gemini().extractSafety())
  → Gemini generateContentStream (with ordered tool declarations; place_order/cancel_order hidden)
  → Dispatcher (src/agent/dispatch.js: policy checks, excluded_terms veto, Ajv validation)
  → Official MCP client → /mcp (user Bearer) → shared commerce services → PostgreSQL
  → NDJSON stream back to React + PostgreSQL order simulator → SSE snapshot updates
```

## Module Map

| Area | Key Files |
| --- | --- |
| HTTP, auth, OAuth, profiles | `src/server.js`, `src/app.js`, `src/config.js`, `src/http-policy.js`, `src/auth.js`, `src/browser.js`, `src/oauth.js`, `src/profiles.js` |
| Catalogue, policy, sanitization | `src/catalogue.js`, `src/catalogue-schemas.js`, `src/policy.js`, `src/sanitize.js`, `shared/diet.js`, `src/fields.js` |
| Cart, checkout, orders, simulator | `src/cart.js`, `src/checkout.js`, `src/commerce-schemas.js`, `src/orders.js`, `src/simulator.js`, `src/order-stream.js` |
| MCP server & tool boundary | `src/mcp.js`, `src/agent/dispatch.js` |
| Genie agent & safety extraction | `src/agent/routes.js`, `src/agent/store.js`, `src/agent/turn.js`, `src/agent/planning.js`, `src/agent/safety-extract.js`, `src/agent/gemini.js`, `src/agent/capacity.js`, `src/agent/memory.js`, `shared/approval.js` |
| Group meals & meal windows | `src/groups.js`, `shared/moments.js` |
| Frontend | `frontend/src/main.jsx`, `chat.jsx`, `commerce.jsx`, `account.jsx`, `groups.jsx`, `voice.jsx`, `api.js`, `demo-session.js`, `order-events.js` |
| Database & seed | `prisma/schema.prisma`, `prisma/migrations/` (6 migrations), `scripts/dataset.js`, `scripts/seed.js` |

## Identity & Isolation
- `POST /api/eval/token` creates a fresh user + profile UUID per request with no password and returns `{"token":"..."}`.
- Signed JWTs carry only subject UUID and expiry; every protected REST and `/mcp` call reloads the live `Profile` from PostgreSQL so preference updates apply immediately.
- Browser logins use `HttpOnly`, `SameSite=Strict` cookies scoped to `/api` (`Secure` on HTTPS); `/mcp` accepts Bearer/OAuth tokens only.
- OAuth 2.0 implements PKCE, dynamic client registration, persistent grants, refresh rotation, and revocation (`src/oauth.js`).

## Safety & Confirmation Flow
- **Dietary & allergen veto:** `dietaryPolicy(profile, limits)` checks `jain` (`veg_type === "veg" && jain_friendly`), `veg`, `eggetarian`, and `nonveg`, then vetoes any dish declaring a restricted allergen. Profile restrictions always apply.
- **Safety extraction:** `extractSafetyLexicon()` parses English, Hinglish, and Devanagari cues with clause-scoped negation. Bare English `"no <dish/ingredient>"` extracts conversation-only `excluded_terms` (blocked on `add_to_cart` as `EXCLUDED_DISH_TERM`, separate from allergies). `"no onion"` / `"no garlic"` report `unverified_ingredients` because the dataset lacks ingredient lists. `gemini().extractSafety()` runs only when `shouldCallSafetyExtractor()` matches food or reaction cues, validates with Zod strict schema, and asks on failure only if `hasHealthReactionCue()` is true.
- **Scoped restrictions & expiry:** Chat restrictions stay in `Conversation.state.limits`. Temporary MCP cart restrictions expire on `place_order` or `Cart.constraints_expires_at` (`CART_CONSTRAINTS_TTL_SECONDS`, default `3600`). Removing a single temporary restriction requires an explicit UI-only endpoint (`POST /api/cart/restrictions/remove` or `POST /api/conversations/:chatId/restrictions/remove`), never an MCP tool.
- **Confirmation gate:** `preview_order` creates an `OrderPreview` UUID bound to `user_id`, `cart_revision`, `profile_revision`, exact `quote`, and `expires_at`. `place_order` locks the profile and catalogue rows, recomputes the quote, checks expiry/freshness/ownership, atomically claims `consumed_at`, and requires a second explicit approval above ₹2,000 (`HIGH_VALUE_ACK_REQUIRED`).
- **Prompt injection defense:** Catalogue queries omit restaurant descriptions; `src/sanitize.js` strips control/zero-width/bidi characters; tool output is structured data; deterministic policy vetoes run independently of model prose.

## Commerce, ETA & Simulator
- All stored/API money is integer paise (`₹1 = 100` paise). Search checks single-dish witnesses against the intersection of profile and query constraints; checkout validates the complete cart.
- ETA equals `prep_minutes + ceil(haversine_km * 60 / TRAVEL_KMPH)` (default `25` km/h). Only open restaurants (`is_open === true`) in the delivery city can accept orders.
- The background worker (`src/simulator.js`) uses `FOR UPDATE SKIP LOCKED` to transition due orders along `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`. Cancellation locks the same row and succeeds only from `PLACED` or `ACCEPTED`.

## Known Operational Limits
- Rate limits and Gemini circuit-breaker state are process-local.
- SSE polls PostgreSQL once per second; history queries are unpaginated.
- Synthetic evaluation accounts and expired previews are not automatically purged.
- Physical microphone capture, hosted two-browser group UI, and Cursor/Claude Desktop GUIs remain unverified (MCP Inspector Web UI v2.13.0 is verified; see [docs/evidence/mcp_inspector_gui.png](docs/evidence/mcp_inspector_gui.png)).
