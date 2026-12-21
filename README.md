# Twiggy Genie

India AI Open Round 2 · AI Engineer · Build · Phase 1

Search the official catalogue and read menus over authenticated REST or MCP. One Node process runs both adapters against PostgreSQL. All application code is JavaScript with ES modules. No LLM key is needed.

[Architecture and walkthrough](ARCHITECTURE.md) · [Original dataset README](data/official/README.md) · [Sample intents](data/official/intents.json)

## Run on the configured Mac

This workspace uses Homebrew PostgreSQL 16 on loopback port 5432. The ignored `.env` points at the dedicated `twiggy_genie` database. Keep it private. After setup, start the server with these commands.

```sh
cd ~/Desktop/twiggy-genie
brew services start postgresql@16
npm start
```

Use a second terminal for the health check and live MCP test.

```sh
cd ~/Desktop/twiggy-genie
curl -fsS http://127.0.0.1:3000/health
npm run smoke
```

If the server is already running, only run the second block. Stop the server with Control-C. For automatic restarts during development, use `npm run dev`.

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

Run `npm run smoke` in a second terminal. The build validates Prisma, generates its JavaScript client and checks JavaScript syntax. Run it after `npm ci`. The test suite starts its own loopback server on a free port, uses the configured seeded PostgreSQL database and removes the test accounts it tracks. The standalone smoke script creates a persistent evaluation account on the running server.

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

The search finds R001. The last request returns D0013, a zero-spice option. For the full MCP protocol exercise, run `npm run smoke`. It only uses REST to get the token, then uses the official SDK to initialize, list tools and call both tools over HTTP.

## HTTP contract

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

To change city or coordinates, send the complete `address_label`, `lat` and `lng` together and include `city` if changing it. Coordinates are decimal degrees within ±90 and ±180. An explicit point replaces the demo flag. Other changes can be small, such as `{"diet":"jain","budget":400}`. Unknown keys including user IDs are rejected. Email and password changes are outside Phase 1.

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

Search returns `restaurants` in descending rating order, breaking ties by ID. Each has its cheapest `matching_dish`, breaking price ties by ID. Menus return `restaurant` and `dishes` sorted by source ID. Only recommend dishes with `eligible: true`. Check `reasons` for rejected entries. An explicit other city or closed restaurant is for browsing only. The profile budget caps a single dish in this phase.

Availability follows the supplied `is_open` snapshot. Travel minutes use the Haversine distance to the profile point, divided by the configured speed, converted to minutes and rounded up. Add the dish's prep time. This is a simulation with no traffic or routing data. Allergen decisions rely on the dataset's declarations. Empty lists offer no cross-contact guarantee.

## Scope

This phase handles identity, preferences and two read-only catalogue tools. There are no carts, orders, confirmation flows, agent, frontend or deployment. Testing the 40 sample profiles checks profile ingestion only. See [the walkthrough](ARCHITECTURE.md) for source discrepancies, demo points, the policy and future boundaries.
