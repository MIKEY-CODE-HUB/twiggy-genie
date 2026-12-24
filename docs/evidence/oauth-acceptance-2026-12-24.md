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

The first expanded full run had 99 passes and one socket failure: a test client reused a closing keep-alive socket across application recreation. Test connections now close explicitly at this boundary; the targeted recreation check passed. A final full regression run is in progress. This harness issue is not evidence of a production token-persistence defect. The consent response also permits only its selected, validated callback origin in `form-action` so browser redirect policy does not forbid the external OAuth callback; framing stays denied.

`npm run lint` and the production `npm run build` passed. No Gemini requests or model calls were made. The tests use HTTP submissions of synthetic credentials; they do not operate ChatGPT/Claude or establish physical browser behavior.

## Public deployment and actual client status

At preparation time the running public application remained `6f54cc1`; OAuth deployment and hosted verification had not yet been completed. Use `/health` and Render's source commit to identify the actual release before running `verification/oauth.js`.

The public OAuth harness uses a synthetic account, official SDK, real HTTP metadata/consent/token endpoints and all eight MCP tools. It creates one explicitly fixture-approved ₹343 simulated order and cancels it, then checks MCP-only access, refresh and revocation. Its result must be published separately from assistant UI evidence.

Actual ChatGPT and Claude UI connection/ordering remain unverified. Earlier attempts encountered a blank ChatGPT sign-in page and Claude browser/security verification. No assistant conversation or purchase is claimed from those attempts. Do not weaken authentication, embed tokens in URLs, expose a shared account or count an SDK result as a native-client pass.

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

Keep tokens, codes, cookies, credentials and precise user locations out of captures and reports. Historical M6 measurements remain unchanged. Physical speech, entrant refresh, remaining hosted UI/restart checks, account capacity/retention and the final genuine development date remain separate release gates.
