# Completion ledger

Local means the same-origin app with PostgreSQL and authenticated MCP on loopback. Live AI means Google generated responses. Hosted checks have their own column. Every hosted check is blocked by the Railway project creation refusal. Simulated orders only. Scores are weights supplied by the entrant, never awarded points.

| Requirement | Implementation and evidence | Local / live AI | Hosted |
|---|---|---|---|
| M1 · Auth/data 10 | src/auth.js, profiles.js, migrations, integration.test.js, checkout.test.js | Implemented and verified in isolated PostgreSQL and Chrome | Pending |
| M2 · Commerce 15 | catalogue.js, cart.js, checkout.js, simulator.js, checkout.test.js | Implemented and verified in isolated PostgreSQL and Chrome | Pending |
| M3 · MCP 20 | mcp.js, scripts/smoke.js, integration.test.js | Real SDK, eight tools locally, Inspector CLI 2.20.0 listed eight and read R001 on loopback | Pending |
| M4 · Agent 20 | src/agent, verification/live-browser.js | Verified live AI on loopback, including quantity correction | Pending |
| M5 · Guardrails 15 | policy.js, checkout.js, dispatch.js, turn.js, agent.test.js | Local edge tests and live stale approval 409 | Pending |
| M6 · Evals 10 | [Runner and scoring](EVALUATION.md) | Blocked by quota. 13 attempted, 10 unblocked, 7 passes. Below 25 | Pending |
| Engineering 10 | npm test, lint, build, migrations, README, ARCHITECTURE | Verified build, lint, 66 Node tests, independent Docker stack and restart | Pending |
| G1 | routes.js NDJSON, planning.js, chat.jsx | Local stream and real tool activity | Pending |
| G2 | memory.js, agent.test.js | Delivered-only local tests | Pending |
| G3 | order-stream.js and order timeline | Live browser SSE on loopback | Pending |
| Speech input/output | [Controls](docs/evidence/voice.png), voice.jsx, verification/voice.js | Implemented. Synthesis completed, synthetic transcript and denial passed. Actual recognizer returned unavailable | Pending |
| Hinglish | planning.js, turn.js | Live add and preview. Local holdouts passed for mixed-language swaps, mild spice, limits, quantity, removal, yes versus edits, tracking and cancellation. No accuracy estimate. | Pending |
| Shared link | src/groups.js, shared checkout, test/groups.test.js | Verified locally. Chrome and WebKit contexts, actual clipboard link, different accounts, separate D0001 contributions, ₹686 organizer approval, empty personal carts, guest privacy, cancellation. See verification/groups.js | Pending |
| Context | IST preference in shared/moments.js and agent/turn.js | All five windows and constrained real MCP tested. Browser capture in docs/evidence/moment.png | Pending |
| Review | [Reviewer guide](SUBMISSION.md), [walkthrough](WALKTHROUGH.md), [daily runbook](DAILY_RUNBOOK.md) | [Docker tested](DEPLOYMENT.md). Public hosting blocked by expired trial. Rehearsal pending. One of five dates | Pending |

Bonus up to 30, project capped at 100. Dashboard weighting is 50% project and 50% walkthrough.

## 21 December live acceptance

At baseline 1f110af, the post-fix smoke used one model lookup and four generations in 14.401 s (11,279 input and 238 output tokens). R001 / D0001 returned an unconsumed ₹343, 31-minute REVIEW and no placement attempts or orders. The separate real Chrome 159.0.8154.110 run took 40.939 s with four generations (11,263 input and 234 output). Both requested and returned gemini-3.5-flash-lite. The fresh vegetarian Bengaluru account excluded peanuts and had a ₹1,200 budget. After the Hinglish add and review, “Yes, but make it two” invalidated the first review. An actual stale approval returned 409 APPROVAL_STALE. Zero orders and zero placement calls preceded approval. A reload, explicit click and one successful place_order produced exactly two D0001 for ₹686. The real worker and SSE delivered Accepted. [Browser capture](docs/evidence/live.png).

Run npm run build:web then npm run smoke:browser. This opt-in real-provider test uses an isolated, disposable database and a four-second simulator step. Its only model prompts are the menu and add/preview turns. Editing and approval use the server logic. Ordinary browser tests keep the provider disabled.
