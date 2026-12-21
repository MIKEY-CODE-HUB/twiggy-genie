# Twiggy Genie from search to cancellation

The easiest walkthrough starts with `npm run smoke`. A vegetarian in Bengaluru excludes peanuts, has a ₹500 budget and requests South Indian restaurants. The client gets an evaluation token, initializes MCP, lists eight tools, searches, opens R001, checks a rejected dish, and places, tracks and cancels a simulated order. Follow one item through the code.

## Trace D0001

1. **Identify the caller.** [app.js](src/app.js) validates the evaluation body. [profiles.js](src/profiles.js) creates a new user and profile in one nested Prisma write. Each request gets a fresh UUID, even for identical inputs. Evaluation accounts have no password, email or added privileges. [auth.js](src/auth.js) signs a short-lived bearer token with the UUID as its subject.
2. **Reload the profile.** On every protected request, `jose` checks the signature, allowed algorithm, issuer, audience and expiry. The subject must be a UUID. Only that subject selects the user and profile. The server never accepts a tool argument for identity. Reading the profile again makes a changed allergy apply to the next call with the same token.
3. **Check the transport.** [mcp.js](src/mcp.js) builds a stateless SDK server for the request, binding the verified account into the tool callbacks. Catalogue reads use its profile. Commerce services receive its ID and query current state. The transport handles JSON-RPC negotiation, notifications, discovery and calls. Each response closes its server. JSON mode needs no session registry or separate event stream. The [smoke client](scripts/smoke.js) checks the negotiated protocol version before discovery.
4. **Apply the same rules in both protocols.** REST and MCP use the same Zod [catalogue](src/catalogue-schemas.js) and [commerce](src/commerce-schemas.js) schemas and call [the same catalogue functions](src/catalogue.js). Both accept only documented fields. The service validates the response before either adapter sends it. MCP publishes input and output schemas and the SDK also checks tool results.
5. **Evaluate one dish at a time.** D0001 is a vegetarian Mysore Masala Dosa with no declared allergens and spice level 4. ₹343 becomes 34,300 paise during seeding. It fits the 50,000 paise ceiling. R001 is open. At the default speed the demo point is 21 travel minutes away. Adding 10 prep minutes gives a 31-minute ETA. A 30-minute limit rejects this dish. A 31-minute limit passes it.
6. **Show the distinction between listing and recommending.** With the original profile, D0002 fails the diet and D0010 declares peanut. Both remain visible in the full menu with `eligible: false` and reasons. Passing `eligible_only: true` removes them. Switching the saved diet to Jain also rejects D0001 because its `jain_friendly` flag is false.

## Code map

| Location | Responsibility |
| --- | --- |
| [src/server.js](src/server.js), [src/config.js](src/config.js), [src/db.js](src/db.js) | Configurable listener, validated environment, Prisma client and PostgreSQL adapter |
| [src/app.js](src/app.js), [src/errors.js](src/errors.js) | Express routes, body and origin checks, rate limiting, HTTP errors |
| [src/auth.js](src/auth.js), [src/profiles.js](src/profiles.js) | Signup, login, token verification, profile ownership, demo locations |
| [src/fields.js](src/fields.js), [src/policy.js](src/policy.js) | Shared field definitions, money conversion, pure diet and allergen rules |
| [src/catalogue.js](src/catalogue.js), [src/catalogue-schemas.js](src/catalogue-schemas.js) | Filtering, ETA, output projection and validation |
| [src/mcp.js](src/mcp.js) | Four read-only and four mutating tools on a stateless Streamable HTTP adapter |
| [src/cart.js](src/cart.js), [src/checkout.js](src/checkout.js) | Cart edits, authoritative quote, preview and placement |
| [src/orders.js](src/orders.js), [src/simulator.js](src/simulator.js) | Order snapshots, events, cancellation and scheduled transitions |
| [src/http-policy.js](src/http-policy.js), [src/order-stream.js](src/order-stream.js) | Host, Origin and proxy checks plus separate authorized order streams |
| [prisma](prisma), [prisma.config.js](prisma.config.js) | Schema, committed migration, CLI configuration |
| [scripts](scripts), [test](test) | Source validation, upserts, SDK smoke client, unit and PostgreSQL integration tests |

## Why a single service

One process and one database keep identity, filters and prices consistent. A future Next.js server can proxy the REST routes on the same origin. An agent can use MCP with the same user's bearer token. Neither needs its own version of the policy. Only HTTP handling and MCP serialization differ.

Two Phase 1 relationships anchor the commerce models. `Restaurant.id` is referenced by `Dish.restaurant_id`. `User.id` is the primary and foreign key value of its single profile via `Profile.user_id`. Email is unique for registered users. Every account creation includes a profile. Password hashes never leave the auth layer. Real passwords use Argon2id through `argon2`. The JWT contains identity and time claims, with no mutable profile data.

The code uses the [Prisma 7 client and PostgreSQL driver adapter](https://www.prisma.io/docs/orm/v7/prisma-schema/overview/generators) with a [JavaScript CLI config](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference). Pinning 7.10.1 retains the `prisma-client-js` generator and keeps generated artifacts under `node_modules`. Revisit that generator on a major upgrade. The override of the Prisma CLI's indirect `effect` dependency keeps it on 3.22.6 within the v3 line to address the [npm audit advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw). SDK 1.32.3 follows the [official stateless server example](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/src/examples/server/simpleStatelessStreamableHttp.ts) and [SDK client guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/docs/client.md).

## Catalogue and safety rules

The pure `dietaryPolicy(profile, query)` returns a function that checks each dish. It applies both diets separately and excludes the union of normalized allergen restrictions. The dish name is only for text filtering.

| Diet | Allowed metadata |
| --- | --- |
| `veg` | `veg_type` is `veg` |
| `jain` | `veg_type` is `veg` and `jain_friendly` is true |
| `eggetarian` | `veg_type` is `veg` or `egg` |
| `nonveg` | `veg_type` is `veg`, `egg` or `nonveg` |

A declared allergen match vetoes every diet. A dish with an empty declaration has no listed allergens. The data gives no assurance about ingredients or cross-contact beyond the declared metadata.

Prisma fetches the requested city's restaurants with availability and minimum rating applied, at most 20 restaurants and 500 dishes here. Name and cuisine comparisons are literal and case-insensitive. Each candidate passes through the same evaluator used by `get_menu`. It checks diet, allergens, price, spice, ETA and any dish-name filter together. Search keeps the first qualifying dish in price and ID order. It cannot borrow price from one dish and prep time from another.

The smaller of the saved budget and requested price limit wins. All stored and returned amounts use integer paise. Only the seed importer and profile input take whole rupees. ₹500 is a chosen default for an omitted budget. Search checks a candidate dish. Checkout checks all lines and quantities together. A zero budget is respected. Restaurant `price_band` never participates in money arithmetic.

Only open restaurants in the delivery city can have eligible dishes. Browsing another city or explicitly including closed restaurants allows `outside_delivery_city` or `closed` as reasons on a matching dish. All dish constraints still have to pass for search. The menu lists every rejection reason and can filter down to eligible entries.

### Estimated delivery

Haversine gives great-circle kilometres using a 6,371 km Earth radius. Travel minutes equal `ceil(distance_km × 60 / TRAVEL_KMPH)`, default speed 25 km/h. Add unmodified integer prep minutes. Identical coordinates give zero travel time. There is no live traffic, road network or address geocoding. Users are responsible for the city and coordinates they supply.

Each demo point is the arithmetic mean of the city's 20 restaurant coordinates, including closed restaurants. Calculate each axis in integer millionths of a degree and round the mean to the nearest millionth. This gives stable rounding across query orders. The label is `Demo point, <city>` and `is_demo` is true. These are synthetic points.

| City | Latitude | Longitude |
| --- | ---: | ---: |
| Bengaluru | 12.968014 | 77.587095 |
| Mumbai | 19.058968 | 72.878222 |
| Delhi | 28.622484 | 77.214566 |
| Hyderabad | 17.389228 | 78.480361 |
| Chennai | 13.068930 | 80.274672 |
| Pune | 18.511590 | 73.874473 |

## Official data and discrepancies

The [validation script](scripts/dataset.js) reads typed JSON and independently parses CSV headers, decimal numbers, booleans and semicolon lists. It checks strict records, duplicate IDs, exact ID ranges, six cities, references, 25 dishes per restaurant, equality of all fields by ID and the shape of 40 intents. [Seeding](scripts/seed.js) starts a transaction only after validation. It upserts parents first, converts each source price once and upserts children, then checks counts before commit. Any failure rolls back the transaction.

- All 120 restaurants and 3,000 dishes retain IDs R001–R120 and D0001–D3000. There are 430 dishes at spice 0 despite the source README's 1–5 range. The validator accepts integers 0–5. Price bands 1–4 are valid even though the snapshot tops out at 3.
- Twelve overnight strings read `18:00-02:00`. The format is checked and preserved. Only `is_open` controls availability, independent of local time. Nine restaurants are closed.
- Eight restaurant descriptions contain instructions about availability, address or consent. The importer preserves them. Catalogue queries omit descriptions and the output allowlist excludes them. Read tools have no profile, authorization or order-writing operation.
- Intent 5 requests ten Paneer Biryanis in Pune. No supplied Pune dish matches Paneer Biryani. Intent 6 asks for Spice House 7, which is absent. R007 is Dosa Junction 7. Searches return no matches for those requests. No runtime code branches on intent IDs.

## From D0001 to a confirmed purchase

With the default Bengaluru example, one D0001 costs 34,300 paise. Two cost 68,600 paise. The second add receives `BUDGET_EXCEEDED` under the default ₹500 profile. The cart still contains one dish, and its revision is unchanged. An attempted D0010 add instead fails `ALLERGEN_VIOLATION` because the dish declares peanut.

### Ownership and the cart

`User → Cart → CartItem` is the active basket. A unique user ID permits one cart per account. The cart is created on first successful edit. A composite primary key permits one row per dish. Composite foreign keys require the restaurant on a line to agree with both its cart and its source dish. A database check bounds quantities to 1–99.

[withCart](src/cart.js) locks the profile row with `SELECT ... FOR UPDATE`. This row exists even when two first-ever cart edits arrive together. The transaction then reloads the profile and cart. Concurrent edits for that owner wait for this lock, as do updates to the same profile. Other users have their own locks. Reading a cart never creates one.

An edit starts with a map of current quantities and a copy of persisted restrictions. A swap moves the whole line in one operation. An add can tighten restrictions. An explicit constraints edit can replace named extras. Both paths enforce the current profile. An explicit clear or completed purchase resets restrictions. Removing a single item keeps the restrictions.

`priceCart` locks the referenced restaurant and dish rows for shared reading before using the catalogue. It checks the proposed full basket with `dietaryPolicy` and combines each dish's authoritative price and quantity. A total above the PostgreSQL signed integer limit is rejected. The budget is the smaller of the profile budget and any cart maximum. Prep is the maximum prep across lines because cooking is simulated in parallel. Travel is calculated once. If a profile change makes existing contents incompatible, `view_cart` lists violations. Edits must result in a valid basket and clearing is always available.

Only a valid edit replaces the saved lines and increments the revision. Failed edits roll back. See the [PostgreSQL locking reference](https://www.postgresql.org/docs/16/explicit-locking.html) for the row lock modes used here.

### Preview, consent and placement

`Cart → OrderPreview → Order → OrderItem / OrderEvent` records each stage. Composite owner keys tie the quote to the correct cart and the purchase to that user's quote.

1. [previewOrder](src/checkout.js) runs the same pricing and validation under lock. It saves an opaque UUID, cart ID, cart and profile revisions, expiry and a JSON snapshot. The snapshot includes quantities, unit prices, line metadata, totals, ETA, restrictions, address label, city, coordinates and demo flag.
2. The client shows the quote and requests human approval. For totals strictly above 200,000 paise, the client must obtain extra approval and send `high_value_ack: true`. There is no budget override. The server can verify quote state and received arguments. An arbitrary MCP client can supply a boolean without a human, so actual consent is the client's responsibility. Genie's interactive approval step remains future work.
3. [placeOrder](src/checkout.js) starts a fresh transaction under the profile lock. It looks up the preview by both ID and owner, rejects replay or expiry, and compares revisions. A profile trigger increments the version on changes, so reverting an address or diet cannot revive an old quote. A cart edit also invalidates all earlier quotes.
4. The transaction locks and reloads catalogue data, recomputes the quote and compares it to the saved snapshot. A closure or newly unsafe item blocks placement. A changed valid price also requires fresh approval. It checks expiry again after waiting on locks.
5. A conditional update claims only an unused, unexpired preview. The same transaction writes the order, immutable purchased lines, initial `PLACED` event and next scheduled time, then empties the cart and increments its revision. A failed insert rolls back every write, including the claim. A unique confirmation key on the order is a second protection against duplicate purchases.

Concurrent placements serialize by account. The first successful placement consumes the preview. A replay gets `CONFIRMATION_ALREADY_USED`. A different preview for the old revision becomes stale. The server never generates a replacement confirmation or retries on anyone's behalf. If the response was lost, inspect owned order history.

### Status progression and cancellation

Each order keeps `created_at`, `step_ms` and `next_at`. On startup and after each polling interval, the [worker](src/simulator.js) selects up to 25 due rows with [`FOR UPDATE SKIP LOCKED`](https://www.postgresql.org/docs/16/sql-select.html). Another worker skips claimed rows. Each transition writes the new state and an event in the same transaction. It schedules the following step relative to the previous due time. If the server was offline, one tick can apply all overdue steps for that order, preserving scheduled timestamps.

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` is the forward path. Cancellation locks the same row and checks the persisted state at lock acquisition. It can move `PLACED` or `ACCEPTED` to `CANCELLED`. If preparation wins the race, cancellation fails. If cancellation wins, the next due time is cleared and subsequent ticks cannot resume it. A second cancellation returns the existing cancelled order. The database enforces legal transitions, frozen purchase fields, one event per order and status, and null schedules for terminal states.

Tracking and history use repeatable-read transactions to keep each order and its events consistent. [SSE](src/order-stream.js) is an independent authenticated GET route. It sends an initial snapshot including history, checks for changes each second, rechecks authentication, sends heartbeats while unchanged and closes on terminal state. Recovery uses a new snapshot on reconnect. The order worker remains responsible for progression even with no connected browsers.

## Hosting boundary

The [HTTP policy](src/http-policy.js) checks the raw Host hostname and an explicit browser Origin allowlist. An omitted Origin supports server clients. A successful preflight authorizes only the browser's HTTP exchange. Protected requests still require a bearer. Express trusts no proxies by default. When configured, only explicitly named proxy IPs participate in forwarded client address resolution. Forwarded host or protocol values cannot grant origin access. See [Express behind proxies](https://expressjs.com/en/guide/behind-proxies.html) and the [environment settings](.env.example).

## Verification and remaining work

- `npm run data:validate`, `npm run lint` and `npm run build` passed locally. PostgreSQL applied the additional migration with all five existing accounts still present. Both migrations also applied to an empty test database.
- [The test runner](scripts/run-tests.js) creates a fresh database, seeds twice, runs test files sequentially and drops that database in a finally block. Catalogue fixture changes are also restored in tests. An injected event-write failure verified rollback, and six simultaneous placement attempts yielded one order. A fresh Node process resumed the simulator schedule. Tests cover cancellation races, ownership, SSE recovery, host and Origin policy, and both sides of the ₹2,000 boundary.
- The [smoke script](scripts/smoke.js) uses REST for token issuance and the official SDK for discovery and execution of all eight tools. A real local run rejected D0010, placed D0001 for 34,300 paise, tracked the order and cancelled it.
- The 40 intent profiles check ingestion. M6 end-to-end evaluation, conversational memory, Genie, user interfaces, voice and group ordering are pending. The simulator never submits orders to real restaurants or takes payments.
- Hosting configuration is ready for later integration. No deployment was created. Rate limits are process-local, history is unpaginated, SSE polls PostgreSQL and expired previews and evaluation accounts are retained. Before production, plan TLS, data retention, revocation, shared abuse controls and the real proxy topology.
