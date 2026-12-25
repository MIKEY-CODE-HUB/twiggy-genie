# Native ChatGPT MCP acceptance · 24 December 2026

Current status on 25 December: native isolated-demo authorization and ordering/quantity-edit/explicit-approval/tracking/cancellation passed, including a fresh persisted-state read. [Latest evidence](demo-client-2026-12-25.md). The dated attempts below retain their original failures and checkpoint states. This record separates actual ChatGPT UI behavior from the earlier public SDK pass.

## Observed first attempt

The authenticated ChatGPT Business workspace reached Plugins → Add custom MCP server. The Twiggy Genie form used the exact public `/mcp` URL and OAuth. ChatGPT itself discovered the authorization, token, registration, issuer and resource endpoints, selected DCR, and displayed `mcp` plus `offline_access` scopes. CIMD and OIDC were correctly unavailable because this server does not advertise them.

The user authorized creating and connecting the plugin. Creation returned: “Couldn't register an OAuth client. Check the server's registration support or enter your client details in Advanced OAuth settings.” Browser issue evidence showed the ChatGPT connector-creation backend returning HTTP 400. No Twiggy account consent, successful connector or native MCP conversation occurred in this attempt. This is a real failed native-client acceptance attempt, not a passing SDK test.

## Registration response correction and diagnostics

A separate bounded public registration probe against efd5a68 omitted `token_endpoint_auth_method`. The server returned HTTP 201 with a generated confidential secret but omitted the method in the response. The provider had internally selected secret POST, while a client could infer the standard Basic default from that absent field. The implementation now returns and persists `client_secret_post` explicitly when the method was omitted; explicit public `none` remains public. A regression verifies the response method, rejects a wrong secret and exchanges a valid code using the issued secret.

This response defect is independently reproduced. It is not yet established as the cause of ChatGPT's first registration failure. A minimal registration audit records status, presence of Origin, recognized method, callback counts, schema-field paths and validation booleans. It excludes names, identifiers, URLs, credentials, token/code values and response bodies. The subsequent native retry returned HTTP 201 and created the private Twiggy Genie plugin. Its audited metadata explicitly selected public authentication (`none`), one valid callback, supported scope/grants/response types, and no Origin header. Consequently, the independently reproduced omitted-method defect is not established as the cause of the first native failure.

One local verification attempt stopped during disposable database seeding with Prisma P2028 before tests began. A later attempt was interrupted by the execution-environment restart; it had not finished the tests/build and is not counted as passing. The final verification uses a newly initialized disposable PostgreSQL cluster and all five migrations. No production data or credentials are changed by those checks. The final targeted OAuth suite passed **11/11**, zero failed or skipped (46,725.881 ms), including the new omitted-method regression; lint passed. The production build passed (Vite 6.02 seconds). This patch was deployed on the existing Free Render service; Render showed Live with source `126cbee27b2ae15227f58e76b99845e53576a096` and verified all migrations plus 120 restaurants/3000 dishes. The earlier 100/100 full suite belongs to the preceding OAuth release; no new full 101-test run is claimed.

## Native retry and hosting obstacle

ChatGPT successfully created the private Twiggy Genie plugin after the deployed retry. Its Continue/Connect control reached the Twiggy consent page, which visibly identified ChatGPT and the `https://chatgpt.com` callback origin. This actual request asked for one-hour access; no native offline/refresh grant is claimed. Credentials were requested solely through secure browser authentication and were never read or recorded by the agent.

The first authentication operation lost its transport after a long wait. Recovery found Render HTTP 502 on consent; one reload showed Render waking up, followed by an expired/browser-bound authorization rejection. A fresh connection opened a new consent request. Secure authentication later returned `submitted`, but the browser again showed Render HTTP 502, not a successful callback. A separate fresh ChatGPT plugin page still displayed **Connect**. Therefore connection is not complete and no native MCP tool call or native order is recorded. The long waits exceeded the ten-minute authorization request lifetime; expiry remains enforced. Render's inactivity/cold-start warning is visible, but no unproven root cause is asserted for each 502.

The dashboard also exposed `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` because proxy trust was unset. Registration still completed with HTTP 201. This is a separate unresolved proxy/rate-limiting configuration finding, not evidence that OAuth or native checkout passed. Do not blindly trust all forwarded headers to suppress the warning.

No paid instance, billing change, Gemini request, real payment or native simulated order was created during these attempts. Resume from the existing plugin rather than creating duplicates.

## Latest public protocol regression

The official SDK harness passed against revision `126cbee27b2ae15227f58e76b99845e53576a096` from 14:15:04 to 14:16:33 UTC on 24 December. It verified the public health revision, discovery/DCR/PKCE/Secure-cookie consent, all eight OAuth-authenticated MCP tools, no placement before fixture approval, one ₹343 simulated order followed by cancellation, private-REST isolation, refresh rotation and revocation. It used zero Gemini requests. See [hosted OAuth patch check](hosted-oauth-dcr-2026-12-24.json). This verifies the hosted protocol after the patch; it does not replace the blocked native ChatGPT sign-in or conversation.

## Pending actual-client journey

Finish a fresh Twiggy consent flow while the service is responsive, using secure authentication or supported manual takeover. In an actual ChatGPT conversation, verify menu discovery, cart editing, exact preview, no placement before explicit approval, one simulated order, tracking and cancellation or delivery. Keep personal credentials and delivery details out of public evidence. Use no Gemini requests for this external ChatGPT verification.

## Consent form Origin correction

A later secure native sign-in returned HTTP 403 `ORIGIN_DENIED`. A credential-free reproduction then clicked the ordinary browser **Deny connection** form button on the same old release and received the identical rejection. This demonstrated that the failure was not limited to the secure credential-entry mechanism.

The consent HTML inherited `Referrer-Policy: no-referrer`. The Fetch Standard's [append a request Origin header algorithm](https://fetch.spec.whatwg.org/#append-a-request-origin-header) sets a non-CORS form POST's serialized Origin to `null` under this policy. The server correctly rejected that opaque origin. The correction sets `Referrer-Policy: same-origin` only on validated consent HTML and its form responses, preserving the browser's origin for the same-origin POST and suppressing Referer on the external callback. General API responses keep `no-referrer`. Origin allowlists, required exact issuer Origin, browser-bound nonce, CSRF, PKCE and expiry checks are unchanged; no null or wildcard origin is allowed.

The targeted OAuth plus HTTP-policy suites passed 14/14 with zero failures/skips, including rejected null/missing/foreign Origin, wrong CSRF, response header isolation and password-error form policy. Native post-deployment sign-in and checkout acceptance are still pending at this checkpoint.

## Deployed Origin fix and actual browser check

Origin correction `1a3f7272e614cd1d56c6fa31f62965bb217e0107` was observed Live on the existing Free Render service, deployment `dep-dcmivgm8bjmc738ehejg` (1m10s). Startup verified all migrations, 120 restaurants and 3000 dishes. Public `/health` independently returned the exact revision and retained global `Referrer-Policy: no-referrer`. All three published runtime/test/evidence blobs were verified against local bytes. Lint and production build passed; Vite build took 5.10 seconds.

The first post-deployment secure authentication request lost its transport after a prolonged wait; its authentication outcome is unknown. A fresh canonical ChatGPT plugin page still displayed Connect. No native account or order success is inferred.

On a fresh consent request from that existing plugin, the ordinary browser **Deny connection** button subsequently reached `https://chatgpt.com/connector/oauth_callback`. ChatGPT reported “Connection wasn’t completed. Please try again”, which is the expected client-side outcome of this deliberately denied consent. The former ORIGIN_DENIED form failure did not recur. This is a successful native form/denial callback regression, not a successful account authorization or native checkout.

The strengthened public official-SDK probe additionally asserts the consent-only same-origin header and unchanged health no-referrer header. Its first attempt failed with AssertionError before its first completed check; the original report is retained and does not identify the exact assertion. A separate health request then returned HTTP 200 with matching revision. The next bounded probe passed from 15:45:41 to 15:46:34 UTC: discovery/DCR/PKCE/consent, all eight authenticated tools, exactly one approved synthetic ₹343 order cancelled, REST isolation, refresh and revocation. See [passing Origin-release probe](hosted-oauth-origin-2026-12-24.json) and [first failed attempt](hosted-oauth-origin-attempt1-2026-12-24.json). Zero Gemini requests.

Remaining: sign in and allow the existing private plugin through a fresh consent request, observe Connected, then run the actual ChatGPT tool conversation through preview, explicit approval, simulated placement and tracking/cancellation. No wildcard/null Origin, expired request, missing CSRF or missing account authentication has been accepted to force completion.

## 25 December continuation

The secure browser sign-in again returned `submitted`, followed by a consent-document HTTP 502. A fresh canonical private-plugin page still displayed Connect. The user confirmed that the secure browser panel is visible. No actual native tool conversation or order is inferred. The separate proxy warning was corrected in application `20fe072` using bounded one-hop Render trust with exact Host/Origin enforcement intact. The current full suite passed 103/103; five genuine development dates are now verified. A fresh public OAuth/SDK retest passed all eight tools and approved simulated checkout/cancellation on that revision. [25 December release, first failed protocol attempt and passing retest](release-2026-12-25.md). Account sign-in and actual ChatGPT tool acceptance remain pending.

## Native scenario completed with isolated demo

At the entrant's request, ce9d3a9 added an explicit fresh demo consent path with no personal Twiggy login. Its full suite passed 106/106, lint/build; public demo SDK acceptance passed all eight tools and scope/revocation. The actual native ChatGPT UI then completed catalogue/cart/preview, “Yes, but make it two” with a fresh ₹686 quote, explicit exact approval and native Allow once placement, tracking and Allow once cancellation. All four rendered order receipts referred to the same ID; final fresh reads returned that CANCELLED order and an empty cart. A client-reported initial empty-cart NOT_FOUND recovered with add and remains recorded. [Sanitized observation and limitations](native-chatgpt-demo-2026-12-25.json). This supersedes the earlier pending ChatGPT gate; Claude UI and other device/operational gates remain unverified.
