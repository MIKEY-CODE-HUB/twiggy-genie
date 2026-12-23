# Hosted acceptance · 23 December 2026

This ledger records observed results, not a guarantee of completeness or availability. All purchases are simulations without payment or restaurant delivery. No live Gemini request was made by the independent checks below. The entrant separately operated the hosted natural-language journey; its provider usage was not metered here.

## Release and infrastructure

| Item | Observed value |
|---|---|
| Public app | https://twiggy-genie-6ibw.onrender.com |
| External MCP | https://twiggy-genie-6ibw.onrender.com/mcp · per-user bearer required |
| Application revision | `6f54cc13c7741b8cc6593e6d4a612c232802e2ff` |
| Readiness | HTTPS `/health`, HTTP 200, `{"ok":true}`, matching `X-Twiggy-Revision` |
| Host | Render Docker, Free plan, Singapore |
| Database | Persistent Neon PostgreSQL; remaining account allowance not independently inspected |
| Render health path | Was blank; saved `/health` and revisited Settings to verify persistence |
| Configuration deployment | `dep-dclpkuflk1mc73bmhte0`, trigger “Health check path updated”, source `6f54cc1`, observed “Deploy succeeded · Live”; log reported live at 09:55:45 UTC |
| Billing | No plan upgrade or billing change performed |

The application release fixes a reproduced planner defect: a quoted ₹272 dish price previously tightened a ₹500 ceiling to ₹272. Explicit budget cues are now required. The local full suite passed 90/90 tests, lint and production build at this application revision. A later documentation/verification commit does not imply that its SHA is deployed.

## Independent public MCP smoke

The official SDK connected from a separate execution environment to the public HTTPS origin. The process exited zero using:

```sh
DEPLOYED_SHA=6f54cc13c7741b8cc6593e6d4a612c232802e2ff \
node scripts/smoke.js https://twiggy-genie-6ibw.onrender.com --check-expiry
```

Negotiated protocol `2025-11-25`, server `twiggy-genie` version `2.0.0`. Discovery and typed execution of all eight tools passed. Real menu R001 contained 25 dishes; D0001 priced at 34,300 paise with a 31-minute calculated ETA. The test waited for the deployed five-minute quote lifetime instead of modifying time or using a shortened local expiry.

Passed missing, malformed, unknown, foreign, stale, expired and reused confirmations; per-user bearer isolation; closed restaurant, diet and declared-allergen rejection; ordinary approval at exactly ₹2,000 and the extra acknowledgement above it; simultaneous placement yielding one order; owned tracking, SSE snapshots/reconnect and cancellation. The smoke's three simulated test orders were cancelled. See the [sanitized result](hosted-mcp-2026-12-23.json). This is SDK/HTTP evidence, not an external assistant UI integration or a controlled process-restart check.

## Independent hosted API acceptance

The reusable [harness](../../verification/hosted-api.js) ran with `generation_limit: 0` on every agent turn and asserted zero attempted generations. It used synthetic identities, real application routes, PostgreSQL-backed state and the authenticated MCP bridge. Passwords, bearer tokens, invitation URLs, personal identifiers and precise user locations are omitted from the reports.

```sh
DEPLOYED_SHA=6f54cc13c7741b8cc6593e6d4a612c232802e2ff \
node verification/hosted-api.js https://twiggy-genie-6ibw.onrender.com \
  docs/evidence/hosted-api-2026-12-23.json
```

The corrected run passed from **10:01:25.089 to 10:04:33.898 UTC**. [Machine-readable results](hosted-api-2026-12-23.json) record nine checks:

| Scope | Result |
|---|---|
| Personal consent | Two separately previewed/approved ₹343 orders; zero premature purchases; repeated approval rejected; cart emptied |
| Shared invitations | Outsider concealment, revoked link rejection, renewed link and join making an old review stale |
| Shared policy/privacy | Aggregate vegetarian diet and peanut/gluten exclusions; disallowed foods rejected; each member edits their own contribution; guest projection omits private fields |
| Shared checkout | Guest cannot preview/approve; host approves two D0001 portions for ₹686; guest cannot cancel; host cancellation, terminal state and replay rejection; personal carts/history remain separate |
| Time context | Current IST window uses eligible real MCP results without adding or ordering; other windows only have historical local evidence |
| Browser auth routes over HTTP | Signup/login, duplicate email, invalid password, anonymous denial; cookie Secure/HttpOnly/SameSite=Strict/Path=/api; wrong-Origin write rejected without access-control grant; logout |
| Preference memory | Both personal orders reached all five lifecycle events; a usual suggestion re-reads the real menu, stays user-isolated and creates no order; reduced ₹200 budget refuses the usual |

**Failed attempt retained.** [Attempt 1](hosted-api-2026-12-23-attempt-1.json), 09:59:08.855–10:00:00.366 UTC, failed because the new harness incorrectly expected a full order in the group approval response. The actual contract returns `stage` and `order_id`. The harness now verifies that receipt and independently fetches the owned order for totals/lines. No application change was made for this test correction. The first run's synthetic group order had already been created; that failed assertion must not be reported as a failed purchase or silently discarded. It is not included in the successful run's counts.

The auth check name in the JSON refers to browser authentication endpoints; requests were made using Node HTTP, not a physical browser. These checks do not replace the entrant's deferred refresh/history test or a two-browser shared-link UI test. Synthetic test records are retained by the demo app; no production data purge was attempted.

## Entrant-operated public browser observations

Screenshots supplied by the entrant show signup and the public app, a Hinglish vegetarian/peanut-exclusion request under ₹500 within 35 minutes, D2101 Masala Dosa for ₹272, and an unconfirmed preview under the preserved ₹500 ceiling after the fix. “Make it two” was denied because ₹544 exceeds ₹500, leaving one ₹272 dish. A fresh review followed by explicit “Yes” placed one simulated order, emptied the cart and displayed Placed, Accepted, Preparing, Out For Delivery and Delivered.

Those observations establish that particular visible journey. They do not establish fresh official evaluation accuracy, measured model version/usage/cost, general allergen safety, all phrasing variants, successful quantity edits, restart recovery or physical speech. Source declarations only support “no declared conflict in this dataset”; no guarantee about real restaurant cross-contamination is implied.

## Remaining release gates

- **Deferred by the entrant:** physical microphone capture to editable draft, audible playback/Stop/fallback, and their reload/history/no-duplicate check. Keep pending.
- **Hosted acceptance:** two independent browser sessions for shared meals; controlled service restart preserving session/order/events; remaining external assistant UI interoperability. Earlier local Chrome/WebKit/restart evidence remains labeled local. A later attempt to open the Render restart controls hit browser/tool timeouts; no restart was initiated and no restart probe was started. The HTTP-only [restart probe](../../verification/hosted-restart.js) is prepared and passes lint/syntax checks, but is unexecuted. It requires a separately observed actual service restart; typing its acknowledgement alone is not evidence of a restart.
- **Provider allowance:** reconcile the entrant's unmetered hosted activity. The old ledger's upper bound of 54 requests predates that activity. The public 10-generation/hour pilot cap is not proof of sufficient judging capacity. Do not reset accounting by changing process, date, key or output directory.
- **Operations:** verify host/database/model capacity, secret lifecycle, real edge topology and link retention through 31 January 2027. Free cold starts and plan limits remain; neither this smoke nor a branch marked “Never expires” guarantees service availability.
- **History and review:** genuine development dates are 21, 22 and 23 December, 3/5; meaningful work on two further dates is still required. Rehearse the code and walkthrough. The supplied 26/27 December deadline discrepancy remains; operate against 26 December and target readiness on 25 December. No competition submission was sent or locked.

Historical M6 remains **34/40 latest-per-ID strict passes across three revisions**, six source-conflict failures, with original attempts preserved. It is not a score of this deployed revision. See [evaluation](../../EVALUATION.md), [requirement matrix](../../REQUIREMENTS.md) and [runbook](../../DAILY_RUNBOOK.md).
