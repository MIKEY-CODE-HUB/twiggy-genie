# Completion ledger

Current application: `ce9d3a9a01cda4b87f10a75521b41aae8325fa96`; [25 December native/demo checks](docs/evidence/demo-client-2026-12-25.md). Local means PostgreSQL with real authenticated MCP on loopback; live AI means actual Google-generated responses. Hosted outcomes below retain their recorded 23/24 December scope unless a newer evidence record explicitly retests them. They do not inherit local passes. [Hosted ledger](docs/evidence/hosted-acceptance-2026-12-23.md) and [OAuth/restart evidence](docs/evidence/oauth-acceptance-2026-12-24.md). Simulated orders only; weights are entrant-supplied, never awarded points.

| Requirement | Implementation and evidence | Local / live AI | Hosted |
|---|---|---|---|
| M1 · Auth/data 10 | src/auth.js, profiles.js, browser.js, integration and checkout tests | All four diets and ownership in local tests; browser address, refresh and cookie scope checked locally | HTTP signup/login, invalid password, duplicate account, Secure/HttpOnly/Strict cookie, anonymous denial and wrong-Origin rejection passed. Entrant refresh check deferred |
| M2 · Commerce 15 | catalogue.js, cart.js, checkout.js, simulator.js | Filters, ETA, complete-cart budget, swaps and restart recovery checked locally | API checkout and five-event delivery passed; entrant browser shows ₹272 personal order through Delivered. Controlled hosted restart passed on 24 December |
| M3 · MCP 20 | mcp.js, scripts/smoke.js | Real SDK and Inspector CLI 2.20.0 on loopback | All eight tools and schemas, two identities, real five-minute expiry, foreign/stale/reused confirmations, SSE reconnect and concurrency passed through public HTTPS |
| M4 · Agent 20 | src/agent, verification/live-browser.js, test/agent.test.js | Real Gemini negation, quantity, spice revision and fresh approval on loopback; 23 Dec price-reference regression added | Entrant-operated Hinglish menu, add, preview, ₹500 limit preserved after ₹272 price reference, ₹544 edit denied, fresh review and explicit Yes observed. No new hosted natural-language benchmark |
| M5 · Guardrails 15 | policy.js, checkout.js, dispatch.js, turn.js | Malicious text, repricing, closure, stale choices and rollback locally | API diet/allergen/closed/budget, exact ₹2,000 versus extra acknowledgement, stale/foreign/replay/expiry and exactly-once placement passed. Hosted model injection scenario not retested |
| M6 · Evals 10 | [Runner and scoring](EVALUATION.md) | 40 IDs covered historically across revisions: 34 strict passes, six source conflicts; one 32-case run included 28 Gemini-assisted cases | No fresh metered hosted official sweep. Historical scores remain unchanged |
| Engineering 10 | npm test, lint, build, migrations, deployment docs | 106/106 Node tests, lint and production build on 25 Dec; earlier audits retained | HTTPS revision matched control plane; Free Render Singapore service and saved /health setting verified; configuration redeploy Live. Controlled restart passed on 24 Dec; capacity and retention remain pending |
| G1 | routes.js NDJSON, planning.js, chat.jsx | Stream and real tool activity locally | Structured action NDJSON and real tool outcomes passed over HTTPS. Browser token-stream timing not measured separately |
| G2 | memory.js, test/agent.test.js | Delivered-only history and profile changes locally | Two delivered personal orders produce a revalidated usual suggestion; empty/foreign history and lowered budget refuse; suggestion creates no order |
| G3 | order-stream.js and timeline | Browser SSE on loopback | SDK stream/reconnect passed; entrant browser displayed all five ordered statuses through Delivered |
| Speech input/output | voice.jsx, verification/voice.js | Synthetic transcript, cancellation, denial and text fallback; synthesis callbacks completed; recognizer unavailable in earlier check | Physical microphone and audible playback deferred by entrant; pending |
| Hinglish | planning.js, turn.js | Mixed-language edits, swaps, limits and approvals in holdouts and real local runs | Entrant browser journey observed; no general accuracy estimate |
| Shared link | groups.js, test/groups.test.js, verification/groups.js | Two-session Chrome/WebKit and local privacy/approval tests | API invite revocation, aggregate restrictions, separate contributions, stale review, member privacy, organizer-only ₹686 approval/cancellation and replay rejection passed. Two-browser hosted UI pending |
| Context | shared/moments.js, agent/turn.js | Five IST windows and constrained MCP tested locally | Current IST moment action returned eligible real MCP suggestions without cart/order mutation; other time windows not hosted-tested |
| Review | [Guide](SUBMISSION.md), [walkthrough](WALKTHROUGH.md), [runbook](DAILY_RUNBOOK.md) | Rehearsal pending; genuine author/committer work dates 21–25 December (5/5) | Public app and authenticated MCP available. Review-period capacity and final link checks pending |

Bonus up to 30, project capped at 100. Dashboard weighting is 50% project and 50% walkthrough.

## 22 December 2026 · release checks

[Local check output](docs/evidence/local-acceptance.json) covers b7c4804 and labels the earlier release checks. [Fresh live-provider output](docs/evidence/negation-browser.json) covers 9a428c2. Hosting credentials and physical speech remain separate gates.

- User-directed heat changes replace both spice bounds in the same revision-checked swap. English and Hinglish tests include a later return to spicy, denied model overrides, stale choices and fresh reviews. The [mobile choice](docs/evidence/requested-id.png) used scripted Gemini responses and real local MCP. [The live run](docs/evidence/live-spice.png) used Gemini.
- The cart regression excludes gluten after adding D0003 and D0004. Removing D0003 succeeds, D0004 remains flagged and checkout is blocked. Tests also cover a reduced ceiling, closed restaurant, invalid increases, rollback and group withdrawal.
- [Evaluation tests](test/evaluation.test.js) cover a grounded refusal, suggested alternative, explicitly chosen alternative and rejection of unrelated or unsafe substitutions. [Results](EVALUATION.md) retain all original attempts.
- The release keeps Prisma CLI for migrations. A [scoped mysql2 update](DEPLOYMENT.md) resolved two high entries from one advisory. Runtime version 3.25.0 was verified inside the image.
- On 22 December the expired Railway trial blocked hosting. Free Render and Neon resolved that deployment blocker on 23 December; see the separate hosted ledger. Hardware speech and review-period capacity remain open. See [next acceptance steps](DAILY_RUNBOOK.md).

### Real negation and checkout on loopback

The exact English Chaat Hub 1 request produced only eligible spice levels 0–2. A later positive request revised the preference. “Haan, lekin do kar do” raised the quantity to two without buying. “Spicy nahi chahiye” returned the maximum to 2. The selected D0013 swap preserved quantity, vegetarian diet, peanut exclusion, ₹800 and 45 minutes. Both obsolete approvals failed with HTTP 409. One [₹572 order](docs/evidence/live-negation.png) reached ACCEPTED only after a new confirmation. The [record](docs/evidence/negation-browser.json) reports 9 requests, 39,275 tokens and 41.073 s. Later deterministic tests covered preserving a new gluten exclusion on quantity edits and retaining offered replacements after a cart read.

### Earlier Gemini and real MCP on loopback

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

## 24 December · external-client authentication

The earlier eight-tool bearer SDK smoke did not verify ChatGPT UI compatibility. The new OAuth implementation adds resource/authorization discovery, DCR, account consent, PKCE, short-lived access, rotating refresh and revocation using the installed MCP SDK. See [the implementation and verification record](docs/evidence/oauth-acceptance-2026-12-24.md). External ChatGPT/Claude UI acceptance stays pending until observed in those clients; no local test or SDK result is counted as that UI pass. Historical evaluation results are unchanged.

### 24 December verified release

Application efd5a68 is Live. The full Node suite passed 100/100; lint and build passed. Public OAuth/DCR/PKCE/consent, all eight MCP tools and refresh/revocation passed; an independently observed Render Restart service preserved cookie identity, conversation, one order, exactly five events and terminal SSE, while rejecting replay. [Evidence and limits](docs/evidence/oauth-acceptance-2026-12-24.md). These tests used no new model requests. At this historical checkpoint actual client UI was still pending. Native ChatGPT demo acceptance later passed on 25 December; Claude UI, hosted two-browser shared meals and deferred physical-device checks remain unverified. At this historical checkpoint genuine dates were 4/5; the 25 December correction completes 5/5.

## 25 December · proxy release checkpoint

Application `20fe072` is Live. Full suite **103/103**, lint/build, all **8 public OAuth MCP tools**, fixture-approved simulated checkout/cancellation, scope isolation, refresh/revocation and **9/9 fresh hosted API checks** passed. The API checks cover shared-meal authorization/privacy and two delivered personal orders with exactly five events, plus budget-rechecked memory. [Current measured evidence](docs/evidence/release-2026-12-25.md) retains the first failed OAuth probe and bounded successful retest. Genuine dates are **5/5**. Native ChatGPT demo account connection/conversation later passed on ce9d3a9; hosted two-browser groups, deferred physical-device checks and operational gates remain pending; historical M6 is unchanged.

### Native ChatGPT and isolated demo · latest checkpoint

Application `ce9d3a9` passed **106/106** local tests, lint/build, fresh public eight-tool demo OAuth acceptance and the actual native ChatGPT menu → cart → preview → quantity edit → new preview → explicit approval → placement → tracking → cancellation flow. A separate read-only native turn confirmed the same CANCELLED order and empty cart. [Measured scope, recovered NOT_FOUND, receipts and remaining limits](docs/evidence/demo-client-2026-12-25.md). This completes the requested ChatGPT interoperability check; it does not certify Claude UI, physical-device behavior, hosted two-browser groups, review-period uptime or current official model accuracy.
