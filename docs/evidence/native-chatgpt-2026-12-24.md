# Native ChatGPT MCP acceptance · 24 December 2026

Status: in progress. This record separates actual ChatGPT UI behavior from the earlier public SDK pass.

## Observed first attempt

The authenticated ChatGPT Business workspace reached Plugins → Add custom MCP server. The Twiggy Genie form used the exact public `/mcp` URL and OAuth. ChatGPT itself discovered the authorization, token, registration, issuer and resource endpoints, selected DCR, and displayed `mcp` plus `offline_access` scopes. CIMD and OIDC were correctly unavailable because this server does not advertise them.

The user authorized creating and connecting the plugin. Creation returned: “Couldn't register an OAuth client. Check the server's registration support or enter your client details in Advanced OAuth settings.” Browser issue evidence showed the ChatGPT connector-creation backend returning HTTP 400. No Twiggy account consent, successful connector or native MCP conversation occurred in this attempt. This is a real failed native-client acceptance attempt, not a passing SDK test.

## Registration response correction and diagnostics

A separate bounded public registration probe against efd5a68 omitted `token_endpoint_auth_method`. The server returned HTTP 201 with a generated confidential secret but omitted the method in the response. The provider had internally selected secret POST, while a client could infer the standard Basic default from that absent field. The implementation now returns and persists `client_secret_post` explicitly when the method was omitted; explicit public `none` remains public. A regression verifies the response method, rejects a wrong secret and exchanges a valid code using the issued secret.

This response defect is independently reproduced. It is not yet established as the cause of ChatGPT's first registration failure. A minimal registration audit records status, presence of Origin, recognized method, callback counts, schema-field paths and validation booleans. It excludes names, identifiers, URLs, credentials, token/code values and response bodies. The next actual ChatGPT registration attempt will determine the remaining failure, if any.

One local verification attempt stopped during disposable database seeding with Prisma P2028 before tests began. A later attempt was interrupted by the execution-environment restart; it had not finished the tests/build and is not counted as passing. The final verification uses a newly initialized disposable PostgreSQL cluster and all five migrations. No production data or credentials are changed by those checks. The final targeted OAuth suite passed **11/11**, zero failed or skipped (46,725.881 ms), including the new omitted-method regression; lint passed. The production build is checked separately and deployment status must be verified before retrying ChatGPT.

## Pending actual-client journey

Deploy the verified correction on the existing Free Render service, match the live revision, then retry the prepared DCR connection. Complete Twiggy account consent through secure browser authentication. In an actual ChatGPT conversation, verify menu discovery, cart editing, exact preview, no placement before explicit approval, one simulated order, tracking and cancellation or delivery. Keep personal credentials and delivery details out of public evidence. Use no Gemini requests for this external ChatGPT verification.
