# External MCP OAuth acceptance · 24 December 2026

The previous public eight-tool smoke verified bearer-authenticated SDK calls. It did not verify the ChatGPT web connector's OAuth requirements. This release adds that missing authentication flow; it does not treat protocol compatibility as proof of an actual assistant UI connection.

## Implementation

The installed `@modelcontextprotocol/sdk` supplies the authorization, DCR, token, PKCE and revocation protocol handlers. `src/oauth.js` implements their persistent provider and a same-origin Twiggy account sign-in/consent page. No new dependency, paid service, provider key or authentication bypass is introduced.

- Issuer comes from Render's trusted service hostname or an explicitly configured canonical `OAUTH_ISSUER`; forwarded request headers cannot set it.
- `/mcp` responds to unauthenticated requests with the protected-resource discovery challenge. Metadata advertises authorization-code flow, S256, public/confidential DCR clients and the `mcp` / optional `offline_access` scopes. CIMD is not advertised.
- An HttpOnly browser nonce, exact Origin and form nonce bind a ten-minute consent request. The client name is untrusted text and escaped; callback origins and permissions are displayed. Only the existing account's valid credentials plus explicit Allow issue a two-minute, single-use code. Deny creates no code.
- Codes bind the registered client, selected callback, S256 challenge, consenting user, scope and exact MCP resource. Database transactions serialize code consumption and refresh rotation.
- Opaque access tokens last one hour and authenticate only `/mcp`. Optional refresh tokens rotate within a fixed 30-day grant lifetime. Revocation or refresh reuse invalidates the entire grant. Current user restrictions reload on each request.
- Codes and tokens are hashed in PostgreSQL; confidential-client secrets are encrypted using the existing server key. Legacy JWT bearer clients and private browser/REST boundaries remain separate. The fifth migration is additive.
- An external client still owns the purchase-specific human consent. OAuth connection permission is not approval of any order. Existing quote, identity, revision, policy, expiry and concurrency enforcement remains in checkout.

## Local verification

The final targeted OAuth run passed **10/10 tests**, zero failed or skipped, against a freshly migrated, twice-seeded disposable PostgreSQL database. The official SDK performed discovery, dynamic registration, S256, account consent and an authenticated simulated checkout; negative cases covered callbacks, scope/resource binding, CSRF, expired/reused codes, concurrent code exchange, encrypted client credentials, refresh replay and revocation. Additional cases verified application recreation at the same issuer and per-account isolation. Application recreation is not a hosted process restart.

The first expanded full run had 99 passes and one socket failure: a test client reused a closing keep-alive socket across application recreation. Test connections now close explicitly at this boundary; the targeted recreation check passed. The final full regression run passed **100/100**, zero failures or skips (665,810.893 ms for the Node test portion). See [local summary](local-oauth-acceptance-2026-12-24.json). This harness issue is not evidence of a production token-persistence defect. The consent response also permits only its selected, validated callback origin in `form-action` so browser redirect policy does not forbid the external OAuth callback; framing stays denied.

`npm run lint` and the production `npm run build` passed. No Gemini requests or model calls were made. The tests use HTTP submissions of synthetic credentials; they do not operate ChatGPT/Claude or establish physical browser behavior.

## Public deployment and actual client status

Release `efd5a6813a4f80282bf6ca88411b061baebd7bab` was pushed normally to main and all 14 file blobs were independently checked. Render Free deployment `dep-dcmcs7942hec73e6gat0` was observed **Deploy succeeded | Live**, source matching the full release SHA, in 1m 21s. Release logs verified migrations and the unchanged 120 restaurants / 3,000 dishes. The public health revision matched during the subsequent harness.

[Public OAuth result](hosted-oauth-2026-12-24.json): passed, 07:49:42–07:50:46 UTC on 24 December. Discovery, DCR, PKCE, Secure account consent, all eight MCP tools, exactly one ₹343 simulated order followed by cancellation, MCP-only scope, refresh rotation and revocation passed. No provider generations were used.

The public OAuth harness uses a synthetic account, official SDK, real HTTP metadata/consent/token endpoints and all eight MCP tools. It creates one explicitly fixture-approved ₹343 simulated order and cancels it, then checks MCP-only access, refresh and revocation. Its passing result is published separately from assistant UI evidence.

Actual ChatGPT and Claude UI connection/ordering remain unverified. Earlier attempts encountered a blank ChatGPT sign-in page and Claude browser/security verification. On 24 December, the ChatGPT logged-out page and its Google/Apple/phone/email sign-in dialog loaded successfully; account sign-in and connector authorization have not yet occurred. No assistant conversation or purchase is claimed from those attempts. Do not weaken authentication, embed tokens in URLs, expose a shared account or count an SDK result as a native-client pass.

## Controlled hosted restart

[Restart probe result](hosted-restart-2026-12-24.json): passed. A synthetic cookie session placed one ₹343 order at 07:52:58 UTC. The operator selected **Restart service** on the existing Free Render service. The Render Events page visibly recorded **Service restarted by you — December 24, 2026 at 7:53 AM UTC**, with the same `efd5a68` Live source. Only after that observation did the operator resume the probe at 07:54:13 UTC. It finished at 07:55:05 UTC.

The same cookie identity and conversation, catalogue, one approved order and empty cart survived. Exactly PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY and DELIVERED events were recovered; terminal SSE completed; old approval replay was rejected and order count stayed one. These are HTTP/session and process-restart checks. They do not mark a physical browser refresh or speech test passed. No secrets were changed and no paid service was enabled.

## Reproduction

Use the existing test runner with a development PostgreSQL connection that can create disposable databases:

```sh
npm test -- test/oauth.test.js
npm test
npm run lint
npm run build
```

After a separately verified public deployment:

```sh
DEPLOYED_SHA=<actual-running-40-hex-revision> node verification/oauth.js \
  https://twiggy-genie-6ibw.onrender.com docs/evidence/hosted-oauth.json
```

Keep tokens, codes, cookies, credentials and precise user locations out of captures and reports. Historical M6 measurements remain unchanged. Physical speech, entrant refresh, remaining hosted shared-meal/native-assistant UI checks, account capacity/retention and the final genuine development date remain separate release gates.
