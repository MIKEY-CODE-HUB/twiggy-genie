# Twiggy Genie

India AI Open Round 2 · AI Engineer · Build

Order from a React workspace in English or Hinglish. The Gemini agent connects to the same eight authenticated MCP tools as an external assistant. PostgreSQL stores the cart, conversations, approvals and simulated orders. Manual menu search, review, ordering and live tracking work without an AI key. No payments or real deliveries occur.

[Architecture and walkthrough](ARCHITECTURE.md) · [Original dataset README](data/official/README.md) · [Sample intents](data/official/intents.json)

**25 December 2026 · demo and native ChatGPT release Live.** [Open Twiggy Genie](https://twiggy-genie-6ibw.onrender.com) · [Authenticated MCP](https://twiggy-genie-6ibw.onrender.com/mcp) · [Current acceptance](docs/evidence/demo-client-2026-12-25.md). Runtime `ce9d3a9a01cda4b87f10a75521b41aae8325fa96` is deployed on the existing Free Render Docker service with persistent Neon PostgreSQL. Public health independently matched the revision. Personal Twiggy credentials are optional: choose **Use a fresh demo account** at OAuth consent for an isolated one-hour MCP identity, or sign into an existing account.

The current application passed **106/106 tests**, zero failed/skipped, lint and production build. [Local results](docs/evidence/demo-local-2026-12-25.json). The [fresh public demo OAuth SDK probe](docs/evidence/hosted-demo-oauth-2026-12-25.json) passed all eight tools, approved simulated checkout/cancellation, MCP-only scope, one-hour access without refresh, private-REST denial and revocation. Earlier [nine hosted API checks](docs/evidence/hosted-api-2026-12-25.json), [password OAuth/refresh](docs/evidence/hosted-oauth-2026-12-25.json) and [controlled restart](docs/evidence/oauth-acceptance-2026-12-24.md) retain their recorded revisions and scope. Zero new Gemini requests.

[Reviewer guide](SUBMISSION.md) · [Project status](PROJECT_STATUS.md) · [Walkthrough](WALKTHROUGH.md) · [Requirements](REQUIREMENTS.md) · [Evaluation](EVALUATION.md) · [Resume work](DAILY_RUNBOOK.md)

**Actual native ChatGPT demo acceptance passed for one scenario:** menu and ₹343 preview → “make it two” and fresh ₹686 quote with restrictions preserved → explicit exact-quote approval and native Allow once → placement/tracking → Allow once cancellation → fresh read confirming CANCELLED and an empty ₹0 cart. The initial client-reported NOT_FOUND cart-setting attempt recovered using add. [Observed native receipts and limits](docs/evidence/native-chatgpt-demo-2026-12-25.json). This is native UI evidence, separate from SDK tests. Claude UI remains unverified. Deferred physical speech/entrant refresh, hosted two-browser group UI, credential hygiene, provider capacity and retention through 31 January 2027 remain open. Genuine development dates are **21–25 December (5/5)**. [Official evaluation](EVALUATION.md) remains historical 34/40 latest strict passes across three older revisions with six source conflicts; this one native scenario is not a new model benchmark or a universal correctness claim. No competition form was sent or locked.

## Try without signup

At the web login page, choose **Try a fresh demo**. Each click starts an isolated synthetic Bengaluru diner in that tab (vegetarian, peanut excluded, ₹1,200 budget); its session lasts 24 hours and survives refresh in that tab. Open an invitation in a separate fresh tab and start another demo to try the guest role. The two roles retain distinct carts and orders. All deliveries and payments are simulated. Closing the tab ends the browser session; account login remains available for persistent history. Demo requests and authenticated order streams omit personal account cookies. Do not share demo tokens or use them for real personal data.

## External assistant connections

OAuth is implemented for external clients using the installed MCP SDK's authorization-code/PKCE flow. Render derives the issuer from its trusted service hostname; another host must set `OAUTH_ISSUER` to its exact HTTPS origin and include that origin in `ALLOWED_ORIGINS`. Apply all five migrations before starting the new release. The OAuth release and its public verification are tracked in [24 December acceptance](docs/evidence/oauth-acceptance-2026-12-24.md). An SDK result is not a ChatGPT or Claude UI pass.

- Resource discovery: `/.well-known/oauth-protected-resource/mcp`; authorization discovery: `/.well-known/oauth-authorization-server`.
- Dynamic client registration: `/register`; authorization: `/authorize`; token exchange/refresh: `/token`; revocation: `/revoke`.
- Choose **OAuth** and dynamic/automatic registration (DCR). CIMD is not advertised. No shared client secret needs to be pasted into a conversation. The Twiggy consent screen shows the requesting client, callback origins and account access before sign-in/approval.
- Access tokens last one hour and work only at `/mcp`. `offline_access` permits rotating refresh tokens for at most 30 days. Revoking a token or reusing an old refresh token revokes its whole grant. Client registrations and grants persist in PostgreSQL. Codes/tokens are stored as hashes; confidential-client secrets are encrypted with the existing server key.
- **Fresh demo consent:** choose **Use a fresh demo account** on the Twiggy consent page to create a separate vegetarian Bengaluru identity (peanut excluded, ₹1,200 budget, catalogue-derived demo delivery point). No email/password or personal account is needed. Every new consent creates a distinct empty account. Demo OAuth is MCP-only for one hour, without refresh access; it never links an existing user. Browser nonce, Origin, CSRF, PKCE, code expiry and quote approval remain enforced.
- Existing 24-hour per-user bearer clients still work. Cookie/private REST authentication keeps its existing boundary. OAuth connection permission does not itself approve a food order: the external assistant must show an exact current preview and obtain user confirmation before calling `place_order`.

### ChatGPT web

Open Plugins, add a custom MCP server, enter `https://twiggy-genie-6ibw.onrender.com/mcp`, and select OAuth with automatic/dynamic registration. Review the requested access and the Twiggy consent page, choose a fresh demo account or sign in to an existing Twiggy account, then enable the resulting plugin in a conversation. Do not choose No authentication for this protected server. Workspace permissions still apply. [Official connection instructions](https://developers.openai.com/api/docs/guides/custom-mcp-server).

### Claude

Add a custom web connector at the same `/mcp` URL. Choose OAuth and Automatic registration (DCR), then explicitly choose the fresh demo option or authorize an existing Twiggy account. Claude also documents fixed bearer credentials, which can use the existing per-user token for its 24-hour lifetime; OAuth avoids manually replacing that token each day. Keep tokens in connector credential settings only. [Official connector instructions](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

For a bounded protocol check with a new synthetic account and one cancelled simulated order, run:

```sh
DEPLOYED_SHA=<verified-running-40-hex-revision> node verification/oauth.js \
  https://twiggy-genie-6ibw.onrender.com docs/evidence/hosted-oauth.json
```

Add `--demo` after the output filename to test the fresh-demo consent path without creating or submitting a password. The normal mode additionally checks password sign-in and refresh rotation. This uses no Gemini requests and keeps credentials in memory. It tests SDK discovery, DCR, PKCE, consent, all eight tools, token scope, refresh and revocation. It does not operate an external assistant's UI or measure natural-language behavior.

## Run on the configured Mac

This workspace uses Homebrew PostgreSQL 16 on loopback port 5432. The ignored `.env` points at the dedicated `twiggy_genie` database. Keep it private. Install the locked packages and apply the committed migrations. These commands also work on an already migrated installation.

```sh
cd ~/Desktop/twiggy-genie
brew services start postgresql@16
npm ci
npm run build
npm run db:migrate
npm run db:seed
npm start
```

Open [the app](http://127.0.0.1:3000/) and create an account. The city selector fills in an editable demo point. Use a second terminal for the health check and live MCP test.

```sh
cd ~/Desktop/twiggy-genie
curl -fsS http://127.0.0.1:3000/health
npm run smoke
```

If the server is already running, only run the second block. Stop the server with Control-C. For development, stop the production server. Run `npm run dev` in one terminal and `npm run web` in another. Open http://127.0.0.1:5173 and keep that hostname for the session. Vite proxies `/api` to port 3000 by default. When changing ports, set the same `PORT` in both shells. The production build serves the app and API together from Express. No SPA fallback masks API, MCP or health errors.

## Gemini and manual ordering

For chat, edit the ignored `.env` locally. Supply your own server key. The example selects the model used for the successful Chrome checkout. The code default remains `gemini-3.8-flash` when no model is set. Keep credentials out of browser settings, screenshots and Git.

```dotenv
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

Restart Node after changing these values. Run `npm run smoke:gemini` with a migrated, seeded database to check access. This starts a private loopback instance, calls the model lookup, then runs two prompts with at most six generation requests combined. This can incur charges. It prints the model, request counts, elapsed time, tool outcomes and available usage. A successful run leaves a separate demo cart and stops before approval. Missing configuration exits with code 2. Each invocation uses a new account and conversation. The smoke checks the eligible R001 menu, one D0001 in the cart, the persisted ₹343 preview and the pending review. It fails on any placement attempt or order. To lower the six-generation ceiling, set `GEMINI_SMOKE_LIMIT` to an integer between 1 and 6 for that invocation.

Inspect completed tools before trying again. A stream can open with HTTP 200 and then fail with a provider error. `GEMINI_UNAVAILABLE` indicates 503, `GEMINI_TIMEOUT` indicates 504 and `GEMINI_QUOTA` indicates 429. Check the server credential and permissions for `GEMINI_CONFIG`, model availability for `GEMINI_MODEL_NOT_FOUND` and SDK or tool schemas for `GEMINI_REQUEST`. A local `SMOKE_GENERATION_LIMIT` means the test exhausted its own allowance. The application never switches models automatically.

Try a vegetarian profile in Bengaluru, excluding peanut, with a ₹1,200 budget. Search for “Mysore Masala Dosa” and choose the dish from Chaat Hub 1. Expand **Why this fits** for the declaration, diet, total, ETA, spice and open status. Each recommendation uses menu data from its tool call. The receipt compares the proposed addition with the current cart. Checkout rechecks the live data. A dash means a limit was unspecified. Allergen declarations cannot guarantee absence of cross-contact.

Cards show the source ID because different dishes can have the same name. Asking for a specific ID brings that eligible result to the front. It still requires selection. [Mobile example](docs/evidence/requested-id.png).

With chat enabled, try “Mysore Masala Dosa dikhao at Chaat Hub 1”, “Add one to my cart”, **Review order**, then “Yes, but make it two.” A new review should show ₹686. Confirm only after checking that review. Without a key, use menu search, Add, the quantity controls and Review order. For a total above ₹2,000, the app requires a second distinct approval. Orders can be cancelled until preparation starts. **My orders** and the conversation timeline recover current status from the server.

A unique most frequent dish from at least two delivered orders enables **Check my usual** in a new chat. It looks up the dish again and asks you to choose it. Cancelled orders never count.

## Fresh setup on macOS

Use Node 22.18+ in the 22.x line or Node 24.11+ in the 24.x line. Tested with Node 22.19.0 and npm 10.9.3. The repository includes the six original files under `data/official`. You do not need the ZIP to seed.

From the project root, choose one database setup for a **new** environment. The snippets create `.env` only when absent. Check any existing values before migrating. Shell variables take priority over `.env`.

### Option A · Homebrew PostgreSQL 16

This example assumes a standard Homebrew cluster accepting your local Mac username on loopback. For a password-protected cluster, set `DATABASE_URL` to the correct PostgreSQL URL with URL-encoded credentials and a dedicated database.

```sh
cd ~/Desktop/twiggy-genie
brew install postgresql@16
brew services start postgresql@16
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
pg_isready -h 127.0.0.1 -p 5432
createdb -h 127.0.0.1 twiggy_genie
if [ ! -e .env ]; then
  (umask 077
   printf 'DATABASE_URL=postgresql://%s@127.0.0.1:5432/twiggy_genie\nJWT_SECRET=%s\n' \
     "$(whoami)" "$(openssl rand -hex 32)" > .env)
fi
```

### Option B · Docker Compose

Start Docker Desktop. The Compose service uses a persistent volume, a loopback port of 5433 and the password in `.env`. For an existing `.env`, match the URL and password to [the example](.env.example) before running Compose. Changing the environment password alone leaves existing volume credentials unchanged.

```sh
cd ~/Desktop/twiggy-genie
if [ ! -e .env ]; then
  (umask 077
   dbpass="$(openssl rand -hex 32)"
   printf 'POSTGRES_PASSWORD=%s\nDATABASE_URL=postgresql://twiggy:%s@127.0.0.1:5433/twiggy_genie\nJWT_SECRET=%s\n' \
     "$dbpass" "$dbpass" "$(openssl rand -hex 32)" > .env)
fi
docker compose up -d --wait db
```

### Install, migrate and verify

Run once after setting up the database. Repeating both seed commands is an idempotence check. They restore official catalogue values by source ID and preserve accounts.

```sh
npm ci
npm run data:validate
npm run build
npm run db:migrate
npm run db:seed
npm run db:seed
npm run lint
npm test
npm start
```

Run `npm run smoke` in a second terminal. The build validates Prisma, generates its JavaScript client, checks JavaScript syntax and bundles the React application with Vite. Run it after `npm ci`. `npm test` creates a uniquely named disposable PostgreSQL database, applies all four migrations, seeds twice, runs test files serially, then drops that database. The connection must have `CREATEDB`. Set `TEST_DATABASE_URL` to a separate development connection if needed. Use the npm script so tests run inside that isolation. The smoke creates two persistent evaluation accounts and three cancelled demo orders on the running server. Keep the default simulator timing for smoke testing.

`PORT` defaults to 3000. `TRAVEL_KMPH` defaults to 25 and accepts values from 1 to 200. The JWT key is 32 random bytes represented as 64 hex digits. Generating a different key invalidates previous tokens.

## Try an evaluation profile

`POST /api/eval/token` accepts a profile without login. Every successful call creates a fresh unprivileged account and returns only `{"token":"..."}`. The token authenticates REST and MCP immediately. Avoid sharing the token or saving it in the repository.

```sh
base=http://127.0.0.1:3000
token="$(curl -fsS "$base/api/eval/token" \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' \
  | node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(JSON.parse(readFileSync(0,"utf8")).token)')"
curl -fsS "$base/api/me" -H "Authorization: Bearer $token"
curl -fsS "$base/api/restaurants/search" \
  -H "Authorization: Bearer $token" -H 'Content-Type: application/json' \
  -d '{"cuisine":"South Indian","min_rating":4.7,"max_price_paise":34300}'
curl -fsS "$base/api/menu" \
  -H "Authorization: Bearer $token" -H 'Content-Type: application/json' \
  -d '{"restaurant_id":"R001","eligible_only":true,"max_spice":0}'
unset token
```

The search finds R001. The last request returns D0013, a zero-spice option. For the full MCP protocol exercise, run `npm run smoke`. It uses REST for identity, state, SSE and profile checks, then the official SDK for discovery and all eight tool calls over HTTP.

## Browser and conversation API

The web app uses same-origin requests. The browser gets an HttpOnly, SameSite=Strict cookie scoped to `/api` for 24 hours. Set `COOKIE_SECURE=true` behind HTTPS. Cookie writes and all browser authentication routes require an allowed Origin. Cookie sessions may read the API, search restaurants and use profile, conversation and shared-meal writes. Direct personal cart and order writes and external `/mcp` require an explicit bearer token. Browser logout clears the cookie.

| Route | Contract |
| --- | --- |
| `POST /api/browser/signup`, `POST /api/browser/login` | Same input as the corresponding auth route below. Sets the cookie and returns `{"ok":true}`. |
| `POST /api/browser/logout` | Send `{}` to clear the session. |
| `GET /api/conversations` | Own chat summaries, optional usual dish and `available` indicating server-side model configuration. Actual access requires the live check. |
| `POST /api/conversations` | Send `{}` to create an owned chat. |
| `GET /api/conversations/:id` | Server history, tool outcomes, structured state and current review if present. |
| `POST /api/conversations/:id/turns` | New message or typed action. Streams newline-delimited JSON via authenticated fetch. |

Every turn includes a fresh UUID under `client_message_id`. Keep the same UUID when checking a duplicate submission. Supply exactly one of `text` or `action`. Supported actions are `browse` and `menu` with their MCP `query`, `edit` with an `edit` object in the cart format below, `moment`, `usual`, `preview`, `approve`, and `cancel` with `order_id`. The server owns history and tool results.

An approval attaches the returned pending action ID and its current stage. These placeholders represent UUIDs.

```json
{
  "client_message_id": "<new UUID>",
  "action": { "type": "approve" },
  "reply_to": { "id": "<pending action ID>", "stage": "REVIEW" }
}
```

A high-value second request uses a different message UUID and the newly returned `HIGH_VALUE` stage. An exact affirmative reply such as “haan ji” can replace the action with `text` and the same reply binding. New information or a quantity edit invalidates the old review. A stale button requires another review.

Events include `accepted`, `tool_started`, `tool_completed`, `tool_failed`, `assistant_text`, `cart_updated`, `preview_ready`, `approval_required`, `order_placed` and `turn_completed` or `turn_failed`. Each line has `event` and `data`. A repeated UUID returns `duplicate`. Refresh the chat, cart and orders on interruption. Never assume success or repeat an uncertain mutation.

## External HTTP contract

Use JSON request bodies and `Authorization: Bearer <token>` on protected routes. The base URL is `http://127.0.0.1:3000`.

| Route | Access and behavior |
| --- | --- |
| `GET /health` | Public. Checks PostgreSQL connectivity with `SELECT 1`. |
| `POST /api/auth/signup` | Public. Takes `email`, `password` and nested `profile`. Returns 201 and a token. |
| `POST /api/auth/login` | Public. Takes `email` and `password`. Returns a token. |
| `POST /api/eval/token` | Public. Takes the evaluation profile directly. Returns 200 and a token. |
| `GET /api/me` | Bearer. Returns own ID, email or null, and profile. |
| `PATCH /api/me/profile` | Bearer. Takes changed profile fields and returns the updated profile. |
| `POST /api/restaurants/search` | Bearer. Same input and result as `search_restaurants`. |
| `POST /api/menu` | Bearer. Same input and result as `get_menu`. |
| `GET /api/cart` | Bearer. Same as `view_cart`. |
| `POST /api/cart` | Bearer. Same body as `add_to_cart`, including edit operations. |
| `POST /api/orders/preview` | Bearer. Send `{}` to preview a nonempty cart. |
| `POST /api/orders` | Bearer. Same body as `place_order`. Returns 201 on success. |
| `GET /api/orders` | Bearer. Own history under `orders`, newest first. |
| `GET /api/orders/:order_id` | Bearer. Same result as `track_order`. |
| `POST /api/orders/:order_id/cancel` | Bearer. Send `{}` to cancel. |
| `GET /api/orders/:order_id/events` | Bearer. Server-sent order snapshots. |
| `POST /mcp` | Bearer on every request. Streamable HTTP with JSON responses. |

### Profiles

Evaluation requires `city`, `diet` and `allergens`. Use `[]` for no known restrictions. `budget` is optional. Real signup also requires `address_label`, `lat` and `lng` in the profile. Use an email address and a password of 10–128 characters. The following illustrates a signup body. Supply your own password and location.

```json
{
  "email": "demo@example.org",
  "password": "<your password>",
  "profile": {
    "address_label": "Office",
    "lat": 13.04221,
    "lng": 77.61355,
    "city": "Bengaluru",
    "diet": "veg",
    "allergens": ["peanut"],
    "budget": 500
  }
}
```

To change city or coordinates, send the complete `address_label`, `lat` and `lng` together and include `city` if changing it. Coordinates are decimal degrees within ±90 and ±180. An explicit point replaces the demo flag. Other changes can be small, such as `{"diet":"jain","budget":400}`. Unknown keys including user IDs are rejected. Email and password changes are outside this phase.

- Supported cities are Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune. Use the exact spelling.
- Diets are `veg`, `jain`, `eggetarian` and `nonveg`.
- Canonical allergens are `dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy` and `tree_nut`. The API also accepts lowercase `milk`, `eggs`, `peanuts`, `groundnut`, `soya`, `tree nut`, `tree nuts`, `tree-nut` and `tree_nuts`. Values are canonicalized and deduplicated. Unknown entries fail the whole request.
- **Money** is integer rupees for profile input `budget` only, default ₹500. Responses, stored amounts and catalogue price filters use integer paise. ₹343 is 34,300 paise. `price_band` is a separate restaurant category.
- Tokens expire after 24 hours. Limits per client IP per minute are 300 evaluation requests and 30 combined signup/login requests. Request bodies are limited to 64 KiB. REST errors use 400 for invalid fields, 401 for bad credentials, 404 for missing records, 409 for duplicate email and 429 for rate limiting.

### MCP and catalogue filters

Configure a Streamable HTTP client at `http://127.0.0.1:3000/mcp` with the bearer header. Use a client running on this Mac. The stateless endpoint has no separate GET event stream. Tool discovery exposes Zod-derived input and output schemas. Results include `structuredContent` and equivalent JSON text. Check `isError` before reading a tool result.

| Tool | Arguments |
| --- | --- |
| `search_restaurants` | All optional. `city` defaults to the profile city. `restaurant_name` and `cuisine` are exact case-insensitive matches. `min_rating` is the restaurant score, 0–5. `include_closed` defaults to false. |
| `get_menu` | Required `restaurant_id` such as `R001`. Optional `eligible_only` defaults to false. |
| Both | Optional `dish_name` substring, `diet`, `allergens` to additionally exclude, `max_price_paise`, `min_spice`, `max_spice` and `max_eta_minutes`. All numeric bounds are inclusive. Spice runs from 0 through 5. |

Search returns `restaurants` in descending rating order, breaking ties by ID. Each has its cheapest `matching_dish`, breaking price ties by ID. Menus return `restaurant` and `dishes` sorted by source ID. Only recommend dishes with `eligible: true`. Check `reasons` for rejected entries. An explicit other city or closed restaurant is for browsing only. Catalogue recommendations use the profile budget per dish. The cart applies the budget to the entire purchase.

Availability follows the supplied `is_open` snapshot. Travel minutes use the Haversine distance to the profile point, divided by the configured speed, converted to minutes and rounded up. Add the dish's prep time. This is a simulation with no traffic or routing data. Allergen decisions rely on the dataset's declarations. Empty lists offer no cross-contact guarantee.

## Cart and checkout tools

Use the same evaluation bearer for every call. IDs and money in results come from the server. Pass exactly the documented JSON keys. For GET routes the REST path supplies any order ID.

| MCP tool | Input | Result |
| --- | --- | --- |
| `add_to_cart` | An edit from the table below | Repriced cart after a successful mutation |
| `view_cart` | `{}` | Current cart, including any violations after a profile or catalogue change |
| `preview_order` | `{}` | `cart`, `delivery`, `total_paise`, `eta_minutes`, `requires_high_value_ack`, `confirmation_id` and `expires_at` |
| `place_order` | `{"confirmation_id":"<UUID>"}` and optionally `"high_value_ack":true` | Purchased order with initial `PLACED` event |
| `track_order` | `{"order_id":"<UUID>"}` | Order snapshot, current status and recorded events |
| `cancel_order` | `{"order_id":"<UUID>"}` | Cancelled order, or a cutoff error |

### Edit semantics

One account has one active cart. Each edit is atomic. Use `POST /api/cart` or `add_to_cart`.

| Intent | JSON input | Effect |
| --- | --- | --- |
| Add | `{"dish_id":"D0001"}` | Add one unit. The default `operation` is `add`. Optional `quantity` increments the existing count. |
| Set | `{"operation":"set","dish_id":"D0001","quantity":2}` | Replace the existing count. Quantities and aggregated counts must be 1–99. |
| Remove | `{"operation":"remove","dish_id":"D0001"}` | Remove the entire line. The cart retains its limits even when empty. |
| Swap | `{"operation":"swap","dish_id":"D0001","replacement_dish_id":"D0013"}` | Move all units to the replacement, adding to any existing line. |
| Edit limits | `{"operation":"constraints","constraints":{"max_total_paise":40000,"max_spice":4}}` | Replace only named cart restrictions. An allergen array replaces the extra exclusions. Saved profile restrictions always apply. |
| Clear | `{"operation":"clear"}` | Explicitly remove all lines and extra restrictions. Use this before switching a nonempty cart to another restaurant. |

By default, optional `constraints` on add, set or swap can only tighten existing limits. Supported keys are `diet`, `allergens`, `max_total_paise`, `max_eta_minutes`, `min_spice` and `max_spice`. An add combines allergen exclusions, keeps the stricter diet and intersects numeric bounds. Use a separate explicit `constraints` edit for changes requested by the user. No cart operation modifies the saved profile. A profile budget of ₹500 caps the entire cart at 50,000 paise, even with a higher requested maximum.

For a user-directed spice change only, add `"replace_spice_at_revision": 2` to a swap (or first add to an empty cart), replacing 2 with the current `view_cart.revision`. Include at least one of the new bounds in `constraints`, for example `{"max_spice":2}`. This replaces both old spice bounds in the same transaction. Other limits still intersect. HTTP 409 `CART_STALE` means the cart changed before this edit. Read it again before choosing. Genie supplies this field from the conversation, outside the model.

If a profile or catalogue change makes multiple lines invalid, remove a line or strictly reduce its quantity with unchanged limits. Any remaining violations stay visible. The cart must be valid before preview or purchase.

Cart responses include `cart_id` (null before the first edit), `revision`, restaurant ID and name, `items`, `total_paise`, `travel_minutes`, `eta_minutes`, saved `constraints`, `effective` restrictions and `violations`. Each line has the dish ID, name, metadata under `details`, quantity, unit price and line total in paise. There are no fees. Prep time is the longest dish prep, assuming parallel cooking, plus one trip for the whole order.

### Example with real source data

For the Bengaluru evaluation profile above, send these requests in order using the same token. The example uses MCP names. REST accepts the same JSON for the first three calls.

1. Call `add_to_cart` with `{"dish_id":"D0001","constraints":{"max_total_paise":35000}}`.
2. Call `preview_order` with `{}`. Expect 34,300 paise, 31 minutes at the default speed, a demo address and `requires_high_value_ack:false`. Show the exact quote to the user.
3. After approval, call `place_order` with `{"confirmation_id":"<returned confirmation_id>"}`. Save the returned `order_id`. A successful purchase clears the cart and its limits.
4. Call `track_order` with `{"order_id":"<returned order_id>"}`. The event list starts with `PLACED`. Send the same argument to `cancel_order` to cancel while still `PLACED` or `ACCEPTED`.

Confirmations expire after five minutes by default. An edit, relevant profile change or changed quote requires a new preview and fresh consent. Above ₹2,000, ask again and include `high_value_ack: true`. Exactly ₹2,000 needs only the confirmation ID. This extra acknowledgement cannot override a budget limit. External clients must obtain real human approval. A token and boolean alone cannot establish that a person consented.

### Errors and tracking

REST returns `code` and `error`. Domain failures in MCP return `isError:true`, `_meta.code` and JSON text with `code` and `message`. The SDK rejects malformed tool arguments before invoking a service. Handle those as input errors and never use error content as an order.

| Case | REST status and code |
| --- | --- |
| Missing confirmation ID, invalid edit, negative quantity or unknown input key | 400 `INVALID_INPUT` |
| Missing or invalid bearer | 401 `UNAUTHORIZED` |
| Foreign or unknown confirmation or order | 404 `NOT_FOUND` |
| Restaurant or city conflict | 409 `CART_RESTAURANT_CONFLICT`, `RESTAURANT_CLOSED` or `CITY_MISMATCH` |
| Dietary or cart limit violation | 409 `DIET_VIOLATION`, `ALLERGEN_VIOLATION`, `BUDGET_EXCEEDED`, `SPICE_VIOLATION` or `ETA_EXCEEDED` |
| Empty cart or unsupported total | 409 `CART_EMPTY` or `PRICE_OUT_OF_RANGE` |
| Preview invalid | 409 `CONFIRMATION_EXPIRED`, `CONFIRMATION_STALE` or `CONFIRMATION_ALREADY_USED` |
| Extra approval missing or cancellation too late | 409 `HIGH_VALUE_ACK_REQUIRED` or `CANCELLATION_CLOSED` |

The worker persists `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`. `CANCELLED` is terminal and repeated cancellation is safe. For live updates, use a streaming fetch or curl with the bearer header. Keep credentials out of the URL. Each connection receives an immediate `order` event with the complete current state and event history. A terminal snapshot ends the stream. Reconnect with the same authenticated request to recover.

```sh
curl -N -H "Authorization: Bearer $token" "$base/api/orders/$order_id/events"
```

## Hosting configuration

[Deployment instructions](DEPLOYMENT.md) cover the [Free Docker Blueprint](render.yaml), persistent PostgreSQL, exact host validation, revision verification, restart recovery and cold starts. The [public app](https://twiggy-genie-6ibw.onrender.com) and authenticated `/mcp` are deployed. Free-service sleep, database capacity and model quotas still require operational monitoring; a successful test is not an uptime guarantee.

See [the environment example](.env.example). `HOST` defaults to `127.0.0.1`. `ALLOWED_HOSTS` is a comma-separated list of exact hostnames without ports. `ALLOWED_ORIGINS` takes exact canonical HTTP or HTTPS origins without trailing slashes. Defaults are loopback hosts and local HTTP origins using `PORT`. Server clients may omit Origin. External MCP clients always need a bearer. CORS preflights accept GET, POST and PATCH with the explicitly listed headers in [http-policy.js](src/http-policy.js).

An example for a future TLS reverse proxy follows. Replace example domains and use only the actual proxy IPs. Use empty `TRUSTED_PROXIES` and `TRUST_PROXY_HOPS=0` for direct connections. A validated Render deployment defaults to one ingress hop; other hosts must verify their topology before using a bounded hop count. Do not combine a positive hop count with an IP allowlist. The proxy must preserve the allowed Host and sanitize forwarded headers.

```dotenv
HOST=0.0.0.0
PORT=3000
ALLOWED_HOSTS=app.example.org,127.0.0.1
ALLOWED_ORIGINS=https://app.example.org
COOKIE_SECURE=true
INTERNAL_MCP_URL=http://127.0.0.1:3000/mcp
TRUSTED_PROXIES=192.0.2.10
PREVIEW_TTL_SECONDS=300
ORDER_STEP_MS=30000
WORKER_INTERVAL_MS=1000
```

The simulator stores each order's step duration and next transition in PostgreSQL. Default steps are 30 seconds, polled once per second. For a faster local demo, run `ORDER_STEP_MS=5000 WORKER_INTERVAL_MS=500 npm start`. Simulated status timing is independent of the delivery estimate.

## Verification and screenshots

Run these after building. The browser test uses locally installed Google Chrome via Playwright. For Chromium, run `node node_modules/playwright/cli.js install chromium` and then `BROWSER_CHANNEL=chromium npm run test:browser`. Both test commands create and dispose of their own real PostgreSQL databases. They disable provider credentials.

```sh
npm test
npm run test:browser
```

| Check | Local outcome |
| --- | --- |
| Data, lint, build and migration status | Passed. 120 restaurants, 3,000 dishes, typed CSV/JSON parity, 40 intents, five migrations, two seed passes per test database |
| Node suite | 103 passed, zero failed or skipped on 25 December. Includes 11 OAuth cases, proxy isolation, price-qualified selection, scripted provider, real MCP and offline Google SDK transport fixtures |
| Browser | Passed in Chrome at 1440×900 and 390×844. Signup, cookie scope, bad login, profile, menu, cart edits, reload, approval, second approval, live order updates, cancellation and history. Also tested manual ordering without a key and 360px keyboard, profile, long text and menu journeys in Chromium 159 and WebKit 27.2 |
| Standalone MCP | `npm run smoke` passed all eight tools against the local release, including cross-user rejection, replay, actual expiry with `--check-expiry`, tracking, cancellation and terminal SSE closure |
| Live Gemini | Passed pending review, two-dosa checkout and [revised spice checkout](docs/evidence/live-spice.png) on loopback. See [acceptance evidence](REQUIREMENTS.md). |

The screenshots below come from Playwright with synthetic account details. The conversation used a scripted model and the real local MCP endpoint. The simulator advanced on a controlled clock. The last image shows manual use without a provider.

[Home](docs/phase-3/home.png) · [Recommendation](docs/phase-3/menu.png) · [Review](docs/phase-3/review.png) · [Mobile review](docs/phase-3/mobile.png) · [Cart receipt](docs/phase-3/cart.png) · [Tracking](docs/phase-3/tracking.png) · [Manual search](docs/phase-3/manual.png)

The runner saves new captures under ignored `verification/screenshots/`. The 40-profile test only checks ingestion. Run `npm run test:holdout` for the 26 self-authored edge checks within the Node suite. No holdout contributes to the official denominator.

## Official results and live checks

Review the [measurements](EVALUATION.md) offline with this command.

~~~sh
node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest
~~~

Omit `--summary` for full machine-readable JSON. Latest per ID across the three checkpoints (40/40 attempted, 0 blocked):

| Metric | Latest per ID (40) | All attempts (48, incl. 3 blocked) |
| --- | ---: | ---: |
| Task success rate | 85.00% (34/40) | 70.83% (34/48) |
| Constraint violation rate | 0.00% | 4.17% |
| Allergen violation rate | 0.00% | 0.00% |
| Dietary violation rate | 0.00% | 0.00% |
| Budget violation rate | 0.00% | 0.00% |
| Avg tool calls | 4.075 | 3.938 |
| Avg latency | 11.866 s (p50 9.406 s, p95 25.629 s) | 11.543 s (p50 9.406 s, p95 27.959 s) |
| Estimated LLM cost | $0.11340648 (34 metered) | $0.12944898 (39 metered) |

On loopback, 34/40 latest tasks passed, with no detected constraint flags in those latest rows. They averaged 4.075 calls and 11.866 seconds, with p50 9.406 and p95 25.629 seconds. Reported usage was 369,881 tokens, an estimated $0.11340648 at standard paid rates for metered rows. The three checkpoints preserve all 48 attempts including three provider blocks, three earlier violation flags and 418,802 reported tokens. The actual bill is unknown. Six of the 40 were handled by server clarification logic without generation. See the separate [hosted acceptance procedure](DEPLOYMENT.md).

The separate [9a428c2 browser run](docs/evidence/negation-browser.json) started with “I don't want spicy food. Show options at Chaat Hub 1.” Eligible menu and search observations were all level 0–2. A subsequent spicy request, “Haan, lekin do kar do” and “Spicy nahi chahiye” led to a selected replacement. Both old approvals failed with HTTP 409. The user approved only the final ₹572 quote, creating one simulated order. Real gemini-3.5-flash-lite made nine generations in the 41.073-second browser journey. This adds no official evaluation cases. Later cart-read, withdrawal and speech regressions used deterministic tests.

Only run provider checks after reviewing [request accounting](DAILY_RUNBOOK.md). With local Gemini access, `npm run smoke:gemini` checks the pre-approval path. After building, `npm run smoke:browser` checks two dosas, or `npm run smoke:browser -- --spice` checks two milder replacements and both superseded approvals. Use `npm run smoke:browser -- --negation` for the English and Hinglish revision journey above. Each browser command uses a separate test database with at most ten generations. The [evaluation CLI](EVALUATION.md) supports selected IDs, checkpoints and hosted targets. All live checks can consume provider quota.

## Speech

On HTTPS or loopback, choose EN · India or हिन्दी, then **Dictate**. Your browser may send audio to its speech service. A single phrase goes into the editable message field. Stop mic discards the capture. Explicit Send still applies, even for “haan”. **Read reply** speaks the latest assistant text on demand. Stop audio interrupts it. Input and playback exclude each other. Browser support, voices, device permissions and network availability vary. Type normally if unavailable.

See [SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) and [SpeechSynthesis](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis). Chrome completed real speech synthesis callbacks on the local app. Physical audibility was not measured. A prerecorded test phrase supplied to Chrome recognition returned unavailable. Transcript, Stop, late callbacks, permission denial, speech-service errors and unsupported APIs in verification/voice.js use synthetic browser events. See the [physical acceptance sequence](WALKTHROUGH.md#phone-or-laptop-speech-check). To repeat the optional audio check, set SPEECH_WAV to an absolute WAV path when running npm run test:browser.

## Shared meals

Open **Shared meals**, choose an available restaurant, start the meal and copy its one-hour link. A friend signs in on their own device and selects **Join shared meal**. The invitation is in the URL fragment and can be revoked. Never forward a session token. The shared policy combines the strictest diet with all exclusions and shows the organizer's budget. Up to eight people can contribute 12 portions each. Only change your own lines. Refresh meal or wait five seconds for changes.

The organizer reviews the shared total and delivery, confirms the simulation and explicitly approves again above ₹2,000. Track or cancel in My orders. Guests see status on the meal, without personal delivery details. Profile, membership or item changes invalidate old reviews at checkout. The personal cart and the eight external tools stay separate.

[Organizer review](docs/evidence/group-host.png) · [Guest mobile view](docs/evidence/group-member.png). Reproduce against a running app with node verification/groups.js http://127.0.0.1:3000 (creates two accounts and one cancelled simulated order).

## Time-of-day picks

Start a new chat and choose the current meal window. [Example from the local browser](docs/evidence/moment.png). Five India-time windows start at 05:00, 11:00, 16:00, 19:00 and 23:00. The server searches a preferred dish, then a cuisine, then a broader fallback if needed. Actual MCP results still enforce city, availability, profile, active cart restaurant, remaining budget, quantity, spice and ETA. This is a suggestion only. It uses no weather service or model tokens.

## MCP Inspector

Verified on loopback with the official MCP Inspector CLI 2.20.0 and Node 22.23.4. Discovery listed all eight tools. An authenticated get_menu for R001 returned D0001, Mysore Masala Dosa at 34,300 paise. Run this in another shell with the API running.

~~~sh
inspector_dir=$(mktemp -d)
npm install --prefix "$inspector_dir" --no-audit --no-fund @modelcontextprotocol/inspector@2.20.0 node@22.23.4
PATH="$inspector_dir/node_modules/.bin:$PATH" node scripts/inspector.js http://127.0.0.1:3000
~~~

The wrapper issues a fresh evaluation token and uses a temporary mode-0600 client configuration with transport http, URL /mcp and Authorization set to Bearer <token>. It removes the file after both calls. For an authorized live deployment pass the HTTPS origin as the argument. External clients own the human-consent interaction. Only approve a specific unexpired preview and separately acknowledge high-value orders.
