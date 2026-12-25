# Twiggy Genie from search to cancellation

For the agent walkthrough start with the browser flow below. To trace the underlying commerce services, use `npm run smoke`. A vegetarian in Bengaluru excludes peanuts, has a ₹500 budget and requests South Indian restaurants. The client gets an evaluation token, initializes MCP, lists eight tools, searches, opens R001, checks a rejected dish, and places, tracks and cancels a simulated order. Follow one item through the code.

## File map

| Responsibility | Files |
|---|---|
| HTTP, session, owner and profile | src/app.js, http-policy.js, auth.js, browser.js, profiles.js |
| Seed and data integrity | scripts/dataset.js, seed.js, prisma/schema.prisma and the four committed migrations |
| Catalogue, quote and safety | src/catalogue.js, policy.js, cart.js, checkout.js, shared/diet.js |
| Order history, lifecycle and events | src/orders.js, simulator.js, order-stream.js |
| MCP server, client and tool validation | src/mcp.js, catalogue-schemas.js, commerce-schemas.js, src/agent/dispatch.js |
| Conversation admission, model planning and actions | src/agent/routes.js, store.js, gemini.js, capacity.js, planning.js, turn.js |
| Approval, group meals and suggestions | shared/approval.js, src/groups.js, src/agent/memory.js, shared/moments.js |
| Browser | frontend/src/main.jsx, chat.jsx, account.jsx, commerce.jsx, groups.jsx, voice.jsx |
| Verification and release | test/, verification/, scripts/smoke.js, scripts/eval/, scripts/release.js, Dockerfile, render.yaml |

## Follow a browser turn

```text
React → same-origin Express session → conversation admission in PostgreSQL
                                    → Gemini generateContentStream
                                    → permission checks → official MCP client
                                    → /mcp (user bearer) → shared commerce services
React ← authenticated NDJSON events ← stored tool outcomes and assistant messages
React ← /api/orders/:order_id/events ← PostgreSQL simulator
```

1. [Browser authentication](src/browser.js) calls the existing signup or login service. Express puts its signed 24-hour token into an HttpOnly, SameSite=Strict cookie limited to `/api`. The [HTTP policy](src/http-policy.js) checks Host and exact Origin. Browser writes also require an Origin. Set Secure for HTTPS. Cookie-authenticated requests with bodies are limited to profile, conversation, shared-meal and restaurant-search routes. A cookie sent directly to MCP has no authority there. Logout expires the cookie. The token itself remains valid until expiry.
2. [React](frontend/src/main.jsx) sends a new message UUID and one message or typed action to [the conversation routes](src/agent/routes.js). The session supplies the owner. The only browser storage used for chat selection is a tab-local conversation UUID, checked against the server's owned list. On load, focus or reconnect the app recovers the saved runs, current cart and order history. The browser cannot replace past messages or supply tool results.
3. [The store](src/agent/store.js) locks the user row briefly, checks chat ownership and deduplicates by user and client message UUID. A partial unique index permits one active run per account, even across chats. Conflicting turns get `TURN_BUSY`. The transaction commits before any network call. Runs have a 75-second lease, a 55-second turn signal, a maximum of six model rounds and 14 dispatched tools. The next admission marks an abandoned run failed and its unfinished calls unknown. No automatic replay occurs.
4. [The dispatcher](src/agent/dispatch.js) connects the official Streamable HTTP client to the server-configured `INTERNAL_MCP_URL` with the same verified user bearer. The default is loopback at `PORT`. A configured destination must be trusted to receive that bearer. Redirects are disabled. No Host header, browser URL or provider argument can select the destination. The client negotiates and discovers the eight tools on each turn.
5. It compiles the discovered input and output schemas with Ajv. The declaration adapter removes unsupported metadata from a copy while retaining the original validation rules. Six tools go to the model. Placement and cancellation stay under server control. Calls execute sequentially. The dispatcher journals a call before sending it, checks MCP errors and validates structured output. A denied request has its own outcome. It never appears as a successful tool execution.
6. [The chat view](frontend/src/chat.jsx) receives real tool events and streamed text. Expand activity to see the sanitized arguments, outcome and duration for each call. [Commerce components](frontend/src/commerce.jsx) render recommendation cards, cart controls, the exact quote and status timeline. Illustrations are category artwork. Prices, eligibility metadata and delivery times come from the tools. The receipt uses the [shared diet rule](shared/diet.js) and declared allergens. Cart and checkout services independently enforce restrictions. EventSource receives owned order snapshots via the cookie, including missed events on reconnect.

### Gemini and state

[The provider](src/agent/gemini.js) uses the pinned official `@google/genai` JavaScript SDK and the GenerateContent API throughout. See Google's [libraries](https://ai.google.dev/gemini-api/docs/libraries), [models](https://ai.google.dev/gemini-api/docs/models), [function calling](https://ai.google.dev/gemini-api/docs/function-calling), [streaming](https://ai.google.dev/gemini-api/docs/streaming) and [thought signatures](https://ai.google.dev/gemini-api/docs/thought-signatures) references. The default is `gemini-3.8-flash`. The latest verification explicitly selected `gemini-3.5-flash-lite` in the local server configuration. Use a new conversation after changing models. Provider parts and signatures are reused only for successful turns with a matching model.

[Planning](src/agent/planning.js) uses the latest six completed turns plus structured state, current cart, diet, allergies, city, budget and relevant order reference. It sends the complete ordered model parts back to the same model, preserving opaque signatures. Function responses carry the name and supplied call ID in the original order. Only complete calls are executed after a successful stream finish. Incremental function arguments are disabled. Unexpected partial calls or truncated responses fail closed. Model prose streams in sentence-sized pieces for recommendations and questions. The server constructs action summaries from actual outcomes. Once a tool batch ends with a valid preview, the planner saves the function responses and stops generating. The server validates and persists the pending action and shows its review directly. On the next model turn it includes that actual message after the signed calls and their responses. This removes a generation that could fail between a successful quote and the approval card.

The [agent migration](prisma/migrations/20261221160137_agent/migration.sql) adds owner-linked `Conversation`, `AgentRun`, `Message`, `ToolInvocation` and `PendingAction` records. Composite foreign keys protect ownership. The database retains complete server-side outcomes and continuation data, usage when available, start and finish times and invocation durations. Public projections omit provider metadata and checkout nonces. The planner excludes delivery details from tool feedback. Anything typed into a chat can be sent to Gemini. Treat histories and quotes as private data.

The planner intersects extra restrictions with the cart and divides the remaining budget by the requested quantity for search. The cart still validates the complete proposed edit. The agent requires item references from the request, the cart or eligible menu data. Model clear, cancellation and direct limit replacement are denied. Explicit browser controls handle destructive choices. [Preference memory](src/agent/memory.js) counts a dish once per delivered order. A unique leader needs at least two such orders. The suggestion is checked against the current menu, city, restrictions, cart and budget. Reordering follows the regular approval flow.

### Why the model cannot buy food

1. [Turn handling](src/agent/turn.js) calls `preview_order` via MCP and checks that the stored preview still matches the owner, cart revision and profile revision. A pending action holds that quote, conversation, revision, expiry and confirmation ID. The browser receives its action ID, stage and displayable quote. A partial index permits one current review per user.
2. A reply must identify the current action and exact stage. An approval button or a [whole affirmative phrase](shared/approval.js) is accepted. “Yes, but make it two” is a quantity change, which needs a replacement review. Another question invalidates an outstanding review in that chat. Database triggers also invalidate reviews on cart or profile revision changes across tabs and external clients.
3. Above ₹2,000, the first approval only advances `REVIEW → HIGH_VALUE`. A second request bound to that stage is required. A repeated first-stage submission cannot substitute. At or below ₹2,000 there is one review. A conditional database update claims the correct stage once. The dispatcher requires a matching claimed action to send `place_order`. It adds `high_value_ack` only for the second stage. The independent checkout transaction below checks the entire quote again.
4. Placement closes the action. Expiry or a changed quote can generate another review, never another placement without approval. If a mutation response is lost, the dispatcher records `UNKNOWN` and attempts read-only cart or order reconciliation while time remains. Check history before acting again. A provider outage, malformed call or quota error is shown as a failure. Completed tool effects remain in the journal. A disconnected browser recovers by reading state.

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

One process and one database keep identity, filters and prices consistent. Express serves the built React application, authenticated REST routes and the MCP endpoint. The agent is an MCP client of that same process. The browser uses same-origin fetch and EventSource.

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

`priceCart` locks the referenced restaurant and dish rows for shared reading before using the catalogue. It checks the proposed full basket with `dietaryPolicy` and combines each dish's authoritative price and quantity. A total above the PostgreSQL signed integer limit is rejected. The budget is the smaller of the profile budget and any cart maximum. Prep is the maximum prep across lines because cooking is simulated in parallel. Travel is calculated once. If a profile change makes existing contents incompatible, `view_cart` lists violations. A removal or a strict quantity decrease with unchanged limits can leave other violations visible. The locked transaction still reprices the remaining cart and increments its revision. Every other edit requires a valid result. Clearing is always available. Preview and purchase always require a valid nonempty cart.

Only a valid edit replaces the saved lines and increments the revision. Failed edits roll back. See the [PostgreSQL locking reference](https://www.postgresql.org/docs/16/explicit-locking.html) for the row lock modes used here.

### Changing a spice preference

A new explicit preference supersedes both earlier spice bounds. “Spicy” starts at 3. “Mild” caps at 2. “Less spicy” caps below the selected dish. “Kam teekha” combines the relative decrease with the mild cap. The conversation retains the selected line and revision while the user chooses from the same restaurant. The search credits the outgoing line and divides the available amount by its quantity. The receipt uses the proposed replacement and remaining items.

The planner checks negation before positive heat words. “I don’t want spicy food” and “spicy nahi chahiye” use the same maximum of 2 as “not spicy”. “Don’t change the spice” and “don’t make it less spicy” leave the current range in place. During that turn the planner ignores heat filters proposed by the model. The [regression tests](test/agent.test.js) check the arguments and eligible results through authenticated MCP.

The Gemini declaration omits `replace_spice_at_revision`. A forged model argument is denied. For the selected replacement the planner attaches the revision to the real MCP edit. Under the profile lock the cart service compares revisions, replaces only spice and rechecks the entire proposed cart. If another tab edited it, the transaction fails. The swap moves all units and a new review still needs its own approval.

A pending spice choice supersedes the old chat review. A user-directed choice identifies the original line, replacement and revision. The server checks the candidate against the eligible options in that conversation. A change in another tab requires another choice. The React card highlights an explicitly requested dish ID among eligible results, which disambiguates repeated dish names. It never adds the highlighted item on render.

When a user refers to one of several lines, the agent asks which dish and stores the pending edit with the cart revision. Answering with a dish after a change in another tab cannot apply that old request. A cart read keeps the current replacement menu available. The original cart remains visible during selection and the UI disables review until the swap succeeds. The planner rejects an unsolicited swap even when the proposed replacement is eligible.

The planner extracts common explicit diet and allergen phrases independently of the model. It intersects them with existing limits when a model omits a field. A reduction or removal can withdraw food without changing saved cart limits. Genie retains stricter conversation limits for the next increase and checks every line, total and ETA against them before offering approval. A chat restriction belongs to that conversation until incorporated into the cart. Put lasting restrictions in the profile for enforcement across clients. Numeric price and timing claims in generated prose are filtered so the receipt can present measured values.

### Search recovery

The planner treats an exact category such as “dessert” as a cuisine filter and leaves named dishes such as chicken biryani intact. An unambiguous positive cuisine in the current utterance stays in subsequent restaurant searches for that turn. An empty search cannot silently authorize a broader cuisine. These are limited text rules. The policy and checkout services always enforce the saved restrictions independently. See the [two dessert cases and soy-exclusion retest](docs/evidence/category-retest/summary.md).

### Preview, consent and placement

`Cart → OrderPreview → Order → OrderItem / OrderEvent` records each stage. Composite owner keys tie the quote to the correct cart and the purchase to that user's quote.

1. [previewOrder](src/checkout.js) runs the same pricing and validation under lock. It saves an opaque UUID, cart ID, cart and profile revisions, expiry and a JSON snapshot. The snapshot includes quantities, unit prices, line metadata, totals, ETA, restrictions, address label, city, coordinates and demo flag.
2. The client shows the quote and requests human approval. For totals strictly above 200,000 paise, the client must obtain extra approval and send `high_value_ack: true`. There is no budget override. The server can verify quote state and received arguments. An arbitrary MCP client can supply a boolean without a human, so actual consent is the client's responsibility. Genie enforces an additional server-side approval state machine before invoking this external contract.
3. [placeOrder](src/checkout.js) starts a fresh transaction under the profile lock. It looks up the preview by both ID and owner, rejects replay or expiry, and compares revisions. A profile trigger increments the version on changes, so reverting an address or diet cannot revive an old quote. A cart edit also invalidates all earlier quotes.
4. The transaction locks and reloads catalogue data, recomputes the quote and compares it to the saved snapshot. A closure or newly unsafe item blocks placement. A changed valid price also requires fresh approval. It checks expiry again after waiting on locks.
5. A conditional update claims only an unused, unexpired preview. The same transaction writes the order, immutable purchased lines, initial `PLACED` event and next scheduled time, then empties the cart and increments its revision. A failed insert rolls back every write, including the claim. A unique confirmation key on the order is a second protection against duplicate purchases.

Concurrent placements serialize by account. The first successful placement consumes the preview. A replay gets `CONFIRMATION_ALREADY_USED`. A different preview for the old revision becomes stale. The checkout transaction never retries. Genie may request a new preview after expiry, and must wait for fresh approval. If the response was lost, inspect owned order history.

### Status progression and cancellation

Each order keeps `created_at`, `step_ms` and `next_at`. On startup and after each polling interval, the [worker](src/simulator.js) selects up to 25 due rows with [`FOR UPDATE SKIP LOCKED`](https://www.postgresql.org/docs/16/sql-select.html). Another worker skips claimed rows. Each transition writes the new state and an event in the same transaction. It schedules the following step relative to the previous due time. If the server was offline, one tick can apply all overdue steps for that order, preserving scheduled timestamps.

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` is the forward path. Cancellation locks the same row and checks the persisted state at lock acquisition. It can move `PLACED` or `ACCEPTED` to `CANCELLED`. If preparation wins the race, cancellation fails. If cancellation wins, the next due time is cleared and subsequent ticks cannot resume it. A second cancellation returns the existing cancelled order. The database enforces legal transitions, frozen purchase fields, one event per order and status, and null schedules for terminal states.

Tracking and history use repeatable-read transactions to keep each order and its events consistent. [SSE](src/order-stream.js) is an independent authenticated GET route. It sends an initial snapshot including history, checks for changes each second, rechecks authentication, sends heartbeats while unchanged and closes on terminal state. Recovery uses a new snapshot on reconnect. The order worker remains responsible for progression even with no connected browsers.

## Hosting boundary

The [HTTP policy](src/http-policy.js) checks the raw Host hostname and an explicit browser Origin allowlist. An omitted Origin supports server clients. A successful preflight authorizes only the browser's HTTP exchange. External clients authenticate with a bearer. Browser sessions follow the narrower cookie policy described above. Express trusts no proxies on direct/local deployments. A validated Render deployment trusts one ingress hop for client-IP rate limits. Explicit proxy IPs or a bounded 0–5 hop override are supported, with conflicting settings rejected; other topologies must be verified first. Caller-supplied leftmost forwarded prefixes cannot choose a different identity under the one-hop configuration. Forwarded host or protocol values cannot grant origin access. See [Express behind proxies](https://expressjs.com/en/guide/behind-proxies.html) and the [environment settings](.env.example).

Hosted identity comes from trusted process settings. The Render option validates one service hostname, defaults to an exact HTTPS origin, keeps internal MCP on loopback and requires Secure cookies. When the platform supplies a full Git SHA, /health exposes it in X-Twiggy-Revision. The response body still contains only the readiness flag. Compare with the control plane before publishing a link.

## Verification and remaining work

- The full suite passed 90/90 Node checks, lint and production build on 23 December at application revision 6f54cc1; the earlier 88-check record remains dated 22 December. [Agent tests](test/agent.test.js) include a deliberately unauthorized model placement, duplicate approvals, parallel tabs, dropped response after commit and a two-stage ₹2,100 order. The [scripted adapter](verification/scripted.js) is injected only by tests. Offline HTTP fixtures also exercise the installed Google SDK's request conversion and streamed response parsing. No production fallback uses these fixtures.
- [Chrome verification](verification/browser.js) used a disposable database, real MCP calls, a scripted model and a separate keyless app. A ₹343 review changed to ₹686 with no order until approval. It checked mobile edits, SSE recovery, a separate high-value purchase and cancellation. These are deterministic browser results.
- `npm run data:validate`, `npm run lint` and `npm run build` passed locally. The original migrations remain intact. All four migrations applied to empty test databases and the local database has no pending migrations.
- [The test runner](scripts/run-tests.js) creates a fresh database, seeds twice, runs test files sequentially and drops that database in a finally block. Catalogue fixture changes are also restored in tests. An injected event-write failure verified rollback, and six simultaneous placement attempts yielded one order. A fresh Node process resumed the simulator schedule. Tests cover cancellation races, ownership, SSE recovery, host and Origin policy, and both sides of the ₹2,000 boundary.
- The [smoke script](scripts/smoke.js) uses REST for token issuance and the official SDK for discovery and execution of all eight tools. A real local run rejected D0010, placed D0001 for 34,300 paise, tracked the order and cancelled it.
- See [local M6 measurements](EVALUATION.md) and [bonus evidence](REQUIREMENTS.md). The simulator never submits orders to real restaurants or takes payments.
- The public Free Render/Neon deployment at 6f54cc1 and its `/health` setting were verified on 23 December. Rate limits are process-local, history is unpaginated, SSE polls PostgreSQL and expired previews and synthetic accounts are retained. Review-period capacity, credential lifecycle, revocation, shared abuse controls and controlled hosted restart remain operational work.

[Sanitized acceptance excerpts](docs/evidence/local-acceptance.json) include the 88 tests, scripted browser, external WebKit and Chrome, process restart, Inspector and Docker rebuild at b7c4804. In the restart check, a browser used three structured conversation actions for D0001, review and approval. PostgreSQL retained the PLACED order while the app was down. The previous cookie still worked and SSE closed after all five lifecycle events.

### Live Gemini verification

[Real negation and checkout at 9a428c2](docs/evidence/negation-browser.json) used nine generations and 17 successful MCP calls. The first search and menu capped spice at 2. A later positive choice moved the minimum to 3. A final Hinglish exclusion returned to 0–2 and a user-selected replacement required a new quote. Both obsolete approvals failed. This run preceded the additional conversation-withdrawal fix and speech fixture checks.

The [22 December real browser check](docs/evidence/spice-browser.json) used six successful Gemini generations in its final run, including a Hinglish request for milder food. The quantity change, swap button and final approval went through the server action handlers and real MCP. Two old approvals failed and the current review created one ₹572 order. [Requirements](REQUIREMENTS.md) records the two earlier failed browser attempts and distinguishes the scripted tests.

**Earlier pre-fix measurements.** Two sequential tool-free probes used the local server credential. SDK retries were disabled and each model received one generation request. Only the second returned generated text. The ignored local configuration changed only in `GEMINI_MODEL`.

| Requested model | Returned version | HTTP | Elapsed | Reported tokens |
| --- | --- | ---: | ---: | ---: |
| `gemini-3.6-flash` | None | 504 | 29.283 s | Unavailable |
| `gemini-3.5-flash-lite` | `gemini-3.5-flash-lite` | 200 | 1.449 s | 6 input + 1 output |

The two smoke invocations used different new evaluation accounts and conversations. Both lookups returned `models/gemini-3.5-flash-lite`. Completed generations returned version `gemini-3.5-flash-lite`. The following times are measured by the smoke script.

| Smoke | Elapsed | Generation requests | Tokens reported | Result |
| --- | ---: | ---: | ---: | --- |
| Full eligible menu | 6.645 s | 2 | 2,223 input + 28 output | `view_cart` and `get_menu` succeeded. The next HTTP 200 stream reported an in-stream 503. The turn failed. |
| Focused dosa menu and Hinglish edit | 6.210 s | 4 | 11,226 input + 214 output | Menu turn completed. The cart and preview tools succeeded. The turn reached the remaining four-generation cap before saving the approval card. |

PostgreSQL confirmed that the second account had one D0001 at R001. The MCP preview matched the unconsumed checkout snapshot and cart revision, for 34,300 paise and 31 minutes. The tool sequence was `view_cart → get_menu → view_cart → add_to_cart → preview_order`. Both scenarios had zero `place_order` attempts and zero orders. The second account had no pending approval record, so the smoke failed despite the valid quote.

The probes and smoke used ten provider requests in total, comprising two lookups and eight generations. Reported usage was 13,455 input and 243 output tokens. Neither the 504 nor the interrupted generation returned usage. No cost estimate is inferred.

The planner now ends generation at the quote. A deterministic regression used four scripted generations with real authenticated MCP, PostgreSQL and the [same evidence checks](verification/gemini-evidence.js) as the live smoke. It verified a persisted review, call identities on the following turn and rejection of an invalidated review. A separate offline SDK fixture verifies that a 503 inside a successful HTTP stream remains a failed turn. The live request allowance was exhausted before the fix. The [subsequent post-fix smoke and live browser checkout](REQUIREMENTS.md) both passed.

#### Earlier availability check

The separate live check against the Phase 3 baseline `21826ac` was blocked by provider availability. All three model lookups returned HTTP 200 and `models/gemini-3.8-flash` for configured model `gemini-3.8-flash`. Each first generation request returned HTTP 503. The last two responses explicitly reported `UNAVAILABLE` due to high demand. There were three lookups and three generation requests in total. No generation returned a model version or usage data.

| Attempt | Smoke process elapsed | First generation HTTP response | Successful MCP calls |
| --- | ---: | ---: | --- |
| 1 | 12.002 s | 503 after 10.646 s | `view_cart` |
| 2 | 14.299 s | 503 after 13.396 s | `view_cart` |
| 3 | 5.252 s | 503 after 4.263 s | `view_cart` |

Elapsed times include local setup and shutdown, excluding time between attempts. PostgreSQL confirmed zero carts, previews and orders across the three fresh smoke accounts. The cart reads happened before generation. No model-directed tool call was observed. The second prompt and the live Chrome flow were gated on smoke success and did not run. The later [post-fix Chrome check](REQUIREMENTS.md) verified the stale review, zero orders before approval and one ₹686 purchase. The later 32-case follow-up independently reached 28 model-assisted cases.

## Provider admission

Every real application adapter has a rolling one-hour generation ceiling (AI_HOURLY_LIMIT, default 240 per process) and uses a single SDK attempt. A transient failure delays the next independent request by 1.5 seconds, or five seconds for quota. Two consecutive failures open the circuit for one minute, followed by one recovery probe. No automatic mutation, turn or generation replay occurs. The circuit is local to the process and resets on restart. Use one persistent replica and provider-side hard quotas for public use.

An optional generation_limit of 0–6 can only reduce the per-turn bound. With this field, synthetic evaluation accounts receive attempted generation counts, model IDs and numeric usage on their own final NDJSON event. Browser sessions never receive this telemetry. Tests caught an initial overbroad metrics response and now verify the existing provider metadata boundary.

## Shared meals

A GroupMeal has one restaurant, one organizer (seat 1), up to eight GroupMember seats and separate Contribution rows. A composite foreign key enforces each dish's restaurant and contributor membership. The organizer opens a one-hour UUID invitation, can rotate or revoke it, and sees the delivery address only at review. Authenticated members see seat numbers, quantities, the aggregate meal policy, shared spending ceiling, ETA and order status. No contact information, user IDs, personal carts, addresses, order IDs or individual preference records are shared with guests. A small group may infer restrictions from changes to the aggregate. Only join with people you trust.

The organizer supplies the delivery point and total budget. Each seat may contribute up to 12 portions. Nested diet sets make the strictest participant diet the intersection. All participant exclusions are combined. A join conflicting with existing food rolls back. A participant can always withdraw their own line after a profile change. Closed groups are read-only. A revocation blocks future joins and leaves existing seats intact.

Requests lock the group, then participant profiles in sorted ID order. A review stores group revision, seat identities, quantities, all profile revisions, organizer, expiry and the ordinary priced snapshot. OrderPreview belongs to exactly one personal cart or group. Shared savePreview and consumePreview functions reprice, lock catalogue rows, check identity, claim once and write the same order, immutable lines and initial event. A group review above ₹2,000 advances to HIGH_VALUE on the first explicit approval and requires a second distinct stage. The organizer can cancel through My orders while eligible. Group purchases are excluded from personal preference memory.

GET /api/groups lists memberships. GET /api/groups/:id reads a member snapshot. POST /api/groups accepts a strict type. Use create with restaurant_id, join with invite, or the group id plus renew, revoke, preview, edit or approve. Edit accepts dish_id, operation add, set or remove, and quantity for add or set. Approve takes confirmation_id and the displayed stage. Authorization always comes from the session. Personal MCP tools have no group scope.

## Voice, ranking and external boundaries

[Voice](frontend/src/voice.jsx) uses a user-started browser SpeechRecognition session with an editable final transcript. It cannot call the turn endpoint. Send is still required. An exact affirmative after Send must pass the ordinary binding, stage and quote tests. SpeechSynthesis reads the displayed assistant response on demand. Recording and playback exclude one another and stop when the component is removed. No audio is sent to the Twiggy backend. A browser's own speech provider may process audio. Recognition is browser dependent. The optional on-device language-pack attempt timed out in a temporary Chrome profile.

[Meal windows](shared/moments.js) use Asia/Kolkata. The moment action searches via MCP for a time-appropriate item, cuisine or fallback, with existing restrictions and available spending headroom. Returned cards come from successful tool results. Allergen explanations are scoped to the source declarations. Weather is unused.

The [Docker release](DEPLOYMENT.md) runs one persistent process. Only Express serves assets, REST, SSE and Streamable HTTP. The host header is validated independently of proxy forwarding, browser origins are exact, and external bearer calls can omit Origin. Security headers restrict scripts to the application origin, block framing, suppress external referrers (consent alone uses same-origin policy) and restrict microphones to the same origin. Incoming requests have a 30-second receive deadline and a 15-second header deadline. Shutdown stops the simulator, drains connections and closes stragglers after 60 seconds. Test the actual proxy before exposing a public endpoint.

## Security review record

The local review covered bearer and cookie separation, foreign IDs, request schemas, invitation rotation, per-seat edits, total arithmetic, replay, uncertain outcomes, rate limits and hostile catalogue text. React renders text without HTML injection. No configured local secret was detected in the tracked file scan. The production dependency audit reported zero advisories during this check. This is point-in-time evidence. Remaining operational limits include no centralized session revocation, per-process admission limits, database polling and demo-account retention. Public HTTPS and same-origin HTTP checks passed on 23 December. Exact edge trust topology, physical microphone access and review-period uptime remain unverified.

## 23 December hosted verification and price parsing

Application revision `6f54cc1` distinguishes explicit spending ceilings from quoted item prices. With a ₹500 conversation ceiling, “₹272 wala Masala Dosa (D2101)” identifies an item; it does not tighten the ceiling to ₹272. Explicit budget phrases may still tighten it. The parser has 13 price-versus-budget examples plus a complete regression: select one ₹272 dish, preview under ₹500, reject two for ₹544 without creating an order. These text rules do not replace cart or checkout validation.

The [hosted ledger](docs/evidence/hosted-acceptance-2026-12-23.md) records public SDK expiry/concurrency checks and the [HTTP acceptance harness](verification/hosted-api.js), which fixes `generation_limit: 0` and checks zero attempts on every completed agent turn. It uses synthetic accounts and real authenticated MCP-backed actions for personal checkout, shared meals, delivered-only memory and current IST suggestions. Cookie tests use HTTP requests; they do not establish physical browser persistence or device speech. One failed harness assumption is retained alongside the corrected successful run. Existing raw provider evaluations are unchanged.

## External MCP OAuth · 24 December

[oauth.js](src/oauth.js) supplies the installed MCP SDK's OAuthServerProvider and mounts its standard authorization, registration, token and revocation handlers. An additive [fifth migration](prisma/migrations/20261224070000_oauth/migration.sql) stores clients, browser-bound consent requests, short-lived codes, grants and hashed access/refresh tokens. Render's trusted hostname determines the canonical issuer/resource; request forwarding headers cannot change them. Other hosts explicitly configure OAUTH_ISSUER.

Authorization uses S256 PKCE, a registered callback, canonical MCP resource and mcp scope. A ten-minute consent request binds an HttpOnly browser cookie and form nonce; an exact same-origin POST signs into the existing account and explicitly allows or denies access. Passwords stay on the Twiggy origin and are neither echoed nor stored in OAuth rows. Two-minute codes are claimed once under a database transaction. The existing SDK validates PKCE before exchange. Public and client_secret_post clients are supported; CIMD is not advertised or fetched.

Access tokens expire within an hour; optional offline_access creates a rotating refresh token with a 30-day grant ceiling. A grant row lock serializes rotation. Reuse revokes the grant and all its access tokens. Per-request access checks reload the current profile. OAuth access is limited to /mcp and cannot authenticate the private REST API. Existing user JWT and browser-cookie routes retain their earlier behavior. Connection consent grants account access; each purchase still requires the external client's exact-quote human approval, with backend expiry, identity, revision, budget and concurrency checks unchanged.

The [OAuth integration tests](test/oauth.test.js) use real PostgreSQL, the official SDK, HTTP consent submissions and actual MCP tools. New application instances reload persisted client/grant records. This is independent protocol evidence, not a successful ChatGPT/Claude UI connection. See the [release record](docs/evidence/oauth-acceptance-2026-12-24.md).

### Fresh demo consent · 25 December

The consent page also offers an explicit fresh-demo choice, separate from the password form. After browser/Origin/CSRF validation, the same transaction claims the unused authorization request, creates a new evaluation-style demo user and persists its PKCE-bound code. No supplied account identifier is accepted, existing users are never selected, and concurrent submissions can create only one account. The profile is vegetarian Bengaluru with peanut excluded, a ₹1,200 ceiling and the catalogue-derived demo point used by evaluation profiles. Normal sign-in remains required to access any existing account.

The demo code grants only `mcp`, even if the client requested `offline_access`. Access lasts at most one hour and has no refresh token. The protected MCP endpoint still authenticates every request and loads that new user's restrictions. Each new consent starts a distinct empty identity; this is not a shared demo password or access to the entrant's profile. The same account-rate limit and checkout/ownership checks apply. [Demo OAuth regressions](test/oauth-demo.test.js) cover scope/lifetime, isolation, rejected foreign quote, unchanged consent guards and concurrent replay.
