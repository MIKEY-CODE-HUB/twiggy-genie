# How Twiggy Genie answers a catalogue request

The easiest walkthrough starts with `npm run smoke`. A vegetarian in Bengaluru excludes peanuts, has a ₹500 budget and requests South Indian restaurants. The client gets an evaluation token, initializes MCP, lists the two tools, searches, then opens R001. Follow one item through the code.

## Trace D0001

1. **Identify the caller.** [app.js](src/app.js) validates the evaluation body. [profiles.js](src/profiles.js) creates a new user and profile in one nested Prisma write. Each request gets a fresh UUID, even for identical inputs. Evaluation accounts have no password, email or added privileges. [auth.js](src/auth.js) signs a short-lived bearer token with the UUID as its subject.
2. **Reload the profile.** On every protected request, `jose` checks the signature, allowed algorithm, issuer, audience and expiry. The subject must be a UUID. Only that subject selects the user and profile. The server never accepts a tool argument for identity. Reading the profile again makes a changed allergy apply to the next call with the same token.
3. **Check the transport.** [mcp.js](src/mcp.js) builds a stateless SDK server for the request, binding the verified profile into the tool callbacks. The transport handles JSON-RPC negotiation, notifications, discovery and calls. Each response closes its server. JSON mode needs no session registry or separate event stream. The [smoke client](scripts/smoke.js) checks the negotiated protocol version before discovery.
4. **Apply the same rules in both protocols.** REST and MCP use [the same Zod schemas](src/catalogue-schemas.js) and call [the same catalogue functions](src/catalogue.js). Both accept only documented fields. The service validates the response before either adapter sends it. MCP publishes input and output schemas and the SDK also checks tool results.
5. **Evaluate one dish at a time.** D0001 is a vegetarian Mysore Masala Dosa with no declared allergens and spice level 4. ₹343 becomes 34,300 paise during seeding. It fits the 50,000 paise ceiling. R001 is open. At the default speed the demo point is 21 travel minutes away. Adding 10 prep minutes gives a 31-minute ETA. A 30-minute limit rejects this dish. A 31-minute limit passes it.
6. **Show the distinction between listing and recommending.** With the original profile, D0002 fails the diet and D0010 declares peanut. Both remain visible in the full menu with `eligible: false` and reasons. Passing `eligible_only: true` removes them. Switching the saved diet to Jain also rejects D0001 because its `jain_friendly` flag is false.

## Code map

| Location | Responsibility |
| --- | --- |
| [src/server.js](src/server.js), [src/config.js](src/config.js), [src/db.js](src/db.js) | Loopback listener, validated environment, Prisma client and PostgreSQL adapter |
| [src/app.js](src/app.js), [src/errors.js](src/errors.js) | Express routes, body and origin checks, rate limiting, HTTP errors |
| [src/auth.js](src/auth.js), [src/profiles.js](src/profiles.js) | Signup, login, token verification, profile ownership, demo locations |
| [src/fields.js](src/fields.js), [src/policy.js](src/policy.js) | Shared field definitions, money conversion, pure diet and allergen rules |
| [src/catalogue.js](src/catalogue.js), [src/catalogue-schemas.js](src/catalogue-schemas.js) | Filtering, ETA, output projection and validation |
| [src/mcp.js](src/mcp.js) | Two read-only tools and Streamable HTTP adapter |
| [prisma](prisma), [prisma.config.js](prisma.config.js) | Schema, committed migration, CLI configuration |
| [scripts](scripts), [test](test) | Source validation, upserts, SDK smoke client, unit and PostgreSQL integration tests |

## Why a single service

One process and one database keep identity, filters and prices consistent. A future Next.js server can proxy the REST routes on the same origin. An agent can use MCP with the same user's bearer token. Neither needs its own version of the policy. Only HTTP handling and MCP serialization differ.

PostgreSQL owns two relationships. `Restaurant.id` is referenced by `Dish.restaurant_id`. `User.id` is the primary and foreign key value of its single profile via `Profile.user_id`. Email is unique for registered users. Every account creation includes a profile. Password hashes never leave the auth layer. Real passwords use Argon2id through `argon2`. The JWT contains identity and time claims, with no mutable profile data.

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

The smaller of the saved budget and requested price limit wins. All stored and returned amounts use integer paise. Only the seed importer and profile input take whole rupees. ₹500 is a chosen default for an omitted budget. It caps a single dish until a cart exists. A zero budget is respected. Restaurant `price_band` never participates in money arithmetic.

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

## Verification and boundaries

`npm test` compares every persisted catalogue field against source data, checks malformed input and policy boundaries, exercises signup and user isolation, and runs real SDK clients against a temporary HTTP listener. The integration tests submit every sample profile and inspect all eight injected menus. The separate `npm run smoke` script checks the running instance.

This backend is local-only. It binds to 127.0.0.1, validates loopback Host headers, rejects foreign origins, limits request bodies and uses process-local IP rate limits. Evaluation tokens last 24 hours like signup tokens. Account rows persist after expiry. A public deployment would need HTTPS, explicit trusted origins and proxy configuration, durable limits, a retention policy and token revocation.

Future database migrations can add a user-owned cart and quantity lines referencing dish IDs. An expiring order preview should capture the cart version, prices, total, delivery point and constraints for explicit confirmation. Recheck ownership, availability and policy transactionally before writing an order and immutable order lines. Use an idempotency key to prevent duplicate submissions. Conversations can store messages and tool outcomes under the same user ID, with confirmation tied to a specific preview. These models and actions are deferred.
