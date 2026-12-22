# Completion ledger

Local means the same-origin app with PostgreSQL and authenticated MCP on loopback. Live AI means Google generated responses. Hosted checks have their own column. The hosted column remains pending because public release is blocked by the Railway project creation refusal. Simulated orders only. Scores are weights supplied by the entrant, never awarded points.

| Requirement | Implementation and evidence | Local / live AI | Hosted |
|---|---|---|---|
| M1 · Auth/data 10 | src/auth.js, profiles.js, migrations, integration.test.js, checkout.test.js | All four diets and ownership in integration tests. Browser checks include address, budget, refresh and cookie scope | Pending |
| M2 · Commerce 15 | catalogue.js, cart.js, checkout.js, simulator.js, checkout.test.js | Filters, ETA, complete-cart budget, withdrawal after invalidation, swaps and simulator recovery verified locally | Pending |
| M3 · MCP 20 | mcp.js, scripts/smoke.js, integration.test.js | Real SDK, eight tools, expiring previews and two identities. Inspector CLI 2.20.0 listed eight and read R001 on loopback | Pending |
| M4 · Agent 20 | src/agent, verification/live-browser.js | Real Gemini and MCP on loopback. Quantity correction, spice revision and fresh approval passed | Pending |
| M5 · Guardrails 15 | policy.js, checkout.js, dispatch.js, turn.js, agent.test.js | Local malicious text, price/availability changes, exact ₹2,000 and above, concurrent placement and two live stale approval rejections | Pending |
| M6 · Evals 10 | [Runner and scoring](EVALUATION.md) | All 40 unblocked on loopback across revisions. 34 strict passes, six source conflicts. 28 cases with Gemini in one 32-case run | Pending |
| Engineering 10 | npm test, lint, build, migrations, README, ARCHITECTURE | Clean install, build, lint, 76 Node tests, 26 holdouts within that suite, both npm audits clean, isolated Docker release and restart | Pending |
| G1 | routes.js NDJSON, planning.js, chat.jsx | Local stream and real tool activity | Pending |
| G2 | memory.js, agent.test.js | Local tests cover delivered-only personal history, another user, profile changes and rechecking the budget | Pending |
| G3 | order-stream.js and order timeline | Live browser SSE on loopback | Pending |
| Speech input/output | [Controls](docs/evidence/voice.png), voice.jsx, verification/voice.js | Implemented. Synthesis completed, synthetic transcript and denial passed. Actual recognizer returned unavailable | Pending |
| Hinglish | planning.js, turn.js | Live add, preview and milder replacement. Local holdouts passed for mixed-language swaps, mild spice, limits, quantity, removal, yes versus edits, tracking and cancellation. No accuracy estimate. | Pending |
| Shared link | src/groups.js, shared checkout, test/groups.test.js | Verified locally. Chrome and WebKit contexts, actual clipboard link, different accounts, separate D0001 contributions, ₹686 organizer approval, empty personal carts, guest privacy, cancellation. See verification/groups.js | Pending |
| Context | IST preference in shared/moments.js and agent/turn.js | All five windows and constrained real MCP tested. Browser capture in docs/evidence/moment.png | Pending |
| Review | [Reviewer guide](SUBMISSION.md), [walkthrough](WALKTHROUGH.md), [daily runbook](DAILY_RUNBOOK.md) | [Docker tested](DEPLOYMENT.md). Public hosting blocked by expired trial. Rehearsal pending. Two of five dates | Pending |

Bonus up to 30, project capped at 100. Dashboard weighting is 50% project and 50% walkthrough.

## 22 December 2026 · release checks

- User-directed heat changes replace both spice bounds in the same revision-checked swap. English and Hinglish tests include a later return to spicy, denied model overrides, stale choices and fresh reviews. The [mobile choice](docs/evidence/requested-id.png) used scripted Gemini responses and real local MCP. [The live run](docs/evidence/live-spice.png) used Gemini.
- The cart regression excludes gluten after adding D0003 and D0004. Removing D0003 succeeds, D0004 remains flagged and checkout is blocked. Tests also cover a reduced ceiling, closed restaurant, invalid increases, rollback and group withdrawal.
- [Evaluation tests](test/evaluation.test.js) cover a grounded refusal, suggested alternative, explicitly chosen alternative and rejection of unrelated or unsafe substitutions. [Results](EVALUATION.md) retain all original attempts.
- The release keeps Prisma CLI for migrations. A [scoped mysql2 update](DEPLOYMENT.md) resolved two high entries from one advisory. Runtime version 3.25.0 was verified inside the image.
- Hosting is still blocked by the expired Railway trial. Local-only testing cannot establish working HTTPS, hardware microphone input or service retention. See [next acceptance steps](DAILY_RUNBOOK.md).

### Gemini and real MCP on loopback

The smoke at 6d8d44a used one lookup and four generations in 33.142 seconds. Requested and returned gemini-3.5-flash-lite, 11,393 input and 243 output tokens. view_cart, get_menu, view_cart, add_to_cart and preview_order succeeded. R001 / D0001 produced a persisted ₹343 review with ETA 31 minutes. No placement attempt or order preceded approval.

[Three Chrome runs](docs/evidence/spice-browser.json) used separate fresh test databases, a real server, the configured provider and authenticated MCP. These are separate from official cases.

| Outcome | Elapsed | Generation requests | Reported tokens |
|---|---:|---:|---:|
| First request returned HTTP 503 GEMINI_UNAVAILABLE after a cart read | 7.145 s | 1 | unavailable |
| Real eligible D0013 found, but the browser timed out finding the swap control among paginated, same-name choices | 33.790 s | 6 | 21,961 |
| After surfacing the exact requested source ID, full journey passed at f9c37fd | 23.547 s | 6 | 21,192 |

On the final run Chrome 159.0.8154.110 used a synthetic vegetarian Bengaluru profile excluding peanut, budget ₹1,200. The request limited spending to ₹800 and ETA to 45 minutes. One D0001 became two after “Yes, but make it two.” “Kam teekha chahiye” with an explicit D0013 menu request dropped the old minimum. The user selected a swap for two eligible idlis. The new ₹572 review preserved diet, allergens, budget and ETA, with spice 0–2. Both obsolete approvals were rejected with 409 APPROVAL_STALE. There were zero orders and zero placement calls before reload and explicit confirmation. The matching order had exactly two D0013 and SSE displayed Accepted.

All 14 MCP calls succeeded, including five view_cart, two get_menu, three add_to_cart, three preview_order and one place_order. The successful run requested and received gemini-3.5-flash-lite with 20,574 input tokens (2,072 cached) and 618 output. The UI selection and explicit approval are deterministic actions. Only the model turns use Gemini. Run `npm run smoke:browser -- --spice` after building and checking the [allowance](DAILY_RUNBOOK.md).

## 21 December live acceptance

At baseline 1f110af, the post-fix smoke used one model lookup and four generations in 14.401 s (11,279 input and 238 output tokens). R001 / D0001 returned an unconsumed ₹343, 31-minute REVIEW and no placement attempts or orders. The separate real Chrome 159.0.8154.110 run took 40.939 s with four generations (11,263 input and 234 output). Both requested and returned gemini-3.5-flash-lite. The fresh vegetarian Bengaluru account excluded peanuts and had a ₹1,200 budget. After the Hinglish add and review, “Yes, but make it two” invalidated the first review. An actual stale approval returned 409 APPROVAL_STALE. Zero orders and zero placement calls preceded approval. A reload, explicit click and one successful place_order produced exactly two D0001 for ₹686. The real worker and SSE delivered Accepted. [Browser capture](docs/evidence/live.png).

Run npm run build:web then npm run smoke:browser. This opt-in real-provider test uses an isolated, disposable database and a four-second simulator step. Its only model prompts are the menu and add/preview turns. Editing and approval use the server logic. Ordinary browser tests keep the provider disabled.
