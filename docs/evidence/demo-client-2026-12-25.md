# Fresh demo client acceptance · 25 December 2026

The entrant authorized using an isolated demo account instead of their personal Twiggy login for actual external-client acceptance. Application `ce9d3a9a01cda4b87f10a75521b41aae8325fa96` adds an explicit **Use a fresh demo account** choice to OAuth consent. This is the same isolated-profile concept as the existing public evaluation bootstrap, not authentication into an existing account.

After unchanged exact Origin, browser nonce, CSRF and expiry checks, the transaction consumes the request once, creates a new vegetarian Bengaluru profile (peanut excluded, ₹1,200 budget, catalogue-derived demo point) and issues a PKCE-bound code. No email/password is required or generated for the demo user. Existing-account password validation remains unchanged. Demo codes grant only `mcp`, last for the normal two-minute code window, and exchange for at most one-hour MCP-only access without refresh tokens. Every new consent creates a distinct identity with an empty cart and no orders. Concurrent submissions create exactly one new account. MCP identity, restrictions, exact-quote approval, high-value rules and order ownership remain enforced.

Full local regression: **106/106**, zero failed/skipped/cancelled, 259033.947613 ms. Lint and production build passed (Vite 9.31 s). [Sanitized local result](demo-local-2026-12-25.json). Tests include separate cart identities, rejection of a foreign preview, no unintended orders, private-REST denial, narrowed scope, one-hour access without refresh, rejected Origin/CSRF/browser/expiry/extra account ID, and single-use concurrent consent. Five migrations and repeated official seed used disposable PostgreSQL. All six published source/test/probe/documentation blobs matched local bytes. Zero Gemini requests.

The public SDK harness supports `--demo` after the output filename, allowing the demo OAuth path to be exercised without submitting any password. It labels absence of a premature placement *call* separately from the password-account harness's independent private-order count check. It verifies eight tools and cancellation, then revokes the demo access token. Native ChatGPT UI acceptance remains separate and is recorded only after actual observation.

## Hosted release and SDK acceptance

Existing Free Render deployment `dep-dcn5mn4ipgvc73bdrqp0` showed Live at `ce9d3a9`, duration 1m9s. Public health independently matched that revision. The password-free public SDK probe passed from **12:04:18 to 12:04:48 UTC**: discovery, DCR, PKCE, demo consent, one-hour MCP-only scope without refresh, all eight tools, one explicitly fixture-approved ₹343 simulated order cancelled, private-REST denial and access-token revocation. [Public result](hosted-demo-oauth-2026-12-25.json). Zero Gemini requests.

## Actual native ChatGPT acceptance

The existing private Twiggy Genie plugin opened a fresh consent request. **Use a fresh demo account** was selected without entering or generating any email/password. After the callback, a fresh canonical plugin page loaded and its existing **Try in chat** action opened a real ChatGPT conversation with Twiggy attached. Some browser navigation/evaluation calls timed out while the pages hydrated; visible subsequent state was inspected before acting, so sends were not blindly repeated.

| Step | Observed native outcome |
|---|---|
| Catalogue and first preview | Empty initial cart; Chaat Hub 1 / R001 menu; one D0001 at ₹343, 31-minute ETA; no placement requested |
| “Yes, but make it two” | Fresh structured quote with quantity 2, total ₹686, vegetarian diet, peanut exclusion, ₹1,200 ceiling, 45-minute maximum ETA and no violations; waiting for new approval |
| Explicit approval | Exact ₹686/two-item quote approved in the next prompt; native placement permission displayed and **Allow once** selected |
| Placement and tracking | Rendered structured receipts show the same order, 2 × D0001, ₹686 and PLACED |
| Explicit cancellation | Native cancellation permission displayed and **Allow once** selected; CANCELLED at 12:11:33.980 UTC after placement at 12:11:17.480 UTC |
| Fresh read-only turn | New cart/order requests returned zero cart items/₹0, the same CANCELLED order, original quantity/total and PLACED → CANCELLED history |

All four rendered order receipts had the same order ID; the public record contains only that comparison, not the identifier. The client reported coverage of all eight MCP tools. Its visible activity summary and structured preview/placement/tracking/cancellation results establish the tested native workflow; the independent public SDK verifies eight-tool protocol behavior separately. The native client also reported an initial empty-cart setting attempt returning NOT_FOUND, recovered by using add. The exact original failed arguments were not visible and no new server defect is inferred.

[Sanitized native observations](native-chatgpt-demo-2026-12-25.json). ChatGPT's UI model label was **Instant**; no exact API model ID was inferred. Its self-generated 18/18 and 10/10 scores are not project evaluation results. This is one observed functional scenario, not a current official benchmark or exhaustive correctness/security proof. No Gemini requests, real payment, personal Twiggy credentials or public conversation-share link was used. No personal screenshot was saved to the repository. Claude UI, physical-device checks, hosted two-browser groups and operational gates remain separate.
