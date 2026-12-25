# Single-service release

**Current status · 25 December 2026:** [Public app](https://twiggy-genie-6ibw.onrender.com), authenticated `/mcp` and `/health` run on Free Render with persistent Neon PostgreSQL in Singapore. Application `ce9d3a9a01cda4b87f10a75521b41aae8325fa96` was observed Live in deployment `dep-dcn5mn4ipgvc73bdrqp0` (1m9s), after migrations and catalogue verification. Public health independently matched. Current source passed 106/106 tests, lint/build; password-free demo OAuth SDK and native ChatGPT ordering/cancellation acceptance passed separately. [Current release record](docs/evidence/demo-client-2026-12-25.md). The saved `/health` setting and controlled restart retain their earlier evidence. Review-period capacity remains open. No paid plan or billing change was made.

Historical hosting obstacle: on 21 and 22 Dec the connected Railway workspace rejected project creation after trial expiry. No service was provisioned there. That refusal no longer blocks the Render deployment. The private Docker acceptance stack continues to use an independent database without a provider key.

## Deployment package

Use a persistent Docker web service from the verified main SHA and a dedicated persistent PostgreSQL 16 database in the same region. Build from the repository root. The Docker context is allowlisted and excludes env files, archives, runs and node_modules. Only one Node process is needed. The image installs the locked dependencies, builds React, validates official data, generates the Prisma client and verifies data file access as the runtime user. Its command runs node scripts/release.js then exec node src/server.js. The runtime keeps Prisma CLI for release migrations. No static frontend-only service or separate worker is required.

For a new database the release runs prisma migrate deploy and seeds only when both catalogue tables are empty. It verifies every source ID and field against the official JSON after CSV parity validation and price conversion. It refuses a partially loaded or changed catalogue. On redeploy use the same database, retain backups, review migrations and serialize releases. Never reset the database. A failed rollout requires diagnosing the reported phase before retrying. For a schema change, check compatibility before rolling back the image.

| Variable | Setting |
|---|---|
| DATABASE_URL | Provider secret for the dedicated database, TLS with provider CA verification for public connections, migration privileges and direct access for migrations |
| JWT_SECRET | Separate 64 hex digits generated securely on the host. Keep stable on redeploy |
| GEMINI_API_KEY | Private server environment only. Omit until access and spending limits are verified |
| GEMINI_MODEL | gemini-3.5-flash-lite |
| HOST and PORT | 0.0.0.0 and the injected service port (default 3000) |
| ALLOWED_HOSTS | Exact external hostname plus 127.0.0.1 for local probes and MCP, comma separated, no ports |
| ALLOWED_ORIGINS | Exact HTTPS origin with no trailing slash |
| COOKIE_SECURE | true. The container release refuses insecure cookie/origin settings on public hosts |
| INTERNAL_MCP_URL | Omit for loopback on the actual PORT. Keep private |
| TRUSTED_PROXIES / TRUST_PROXY_HOPS | Choose explicit proxy IPs or a bounded hop count, never both. Defaults: no proxy trust locally; one ingress hop when RENDER_EXTERNAL_HOSTNAME is validated. Set TRUST_PROXY_HOPS=0 to opt out |
| AI_HOURLY_LIMIT | 240 maximum generations per rolling hour by default per process. Lower for a public demo with limited allowance. Restart clears the counter |
| ORDER_STEP_MS, WORKER_INTERVAL_MS | 30000, 1000 |
| PREVIEW_TTL_SECONDS, TRAVEL_KMPH | 300, 25 |

Terminate TLS at the ingress. Preserve Host. Disable buffering and caching of NDJSON and SSE. Allow requests longer than the 55-second turn timeout and a 60-second drain on shutdown. Use GET /health with an allowed host, allow initial migrations to complete. Application health includes a PostgreSQL query. Token issuance remains public and rate limited. On Render, the application trusts only the immediate ingress hop for client-IP rate limiting, following Render's [Express deployment example](https://render.com/articles/how-to-implement-authentication-and-authorization) and [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies/). It uses the nearest forwarded address, never a caller-supplied leftmost prefix. Other deployments must verify every ingress path before setting TRUST_PROXY_HOPS (0–5), or use exact TRUSTED_PROXIES IPs. Never use global true or an unrestricted network. Raw Host and exact Origin validation are unchanged; forwarded host/protocol do not determine issuer or browser permissions. Use a provider-level quota independent of application limits.

## Free Render deployment configuration

The [Blueprint](render.yaml) describes one Free Docker service on main with automatic deploys off, a 65-second shutdown allowance, a 10-generation hourly limit and no database add-on. The live service was created through the Render dashboard. Render account access and the saved `/health` setting were verified on 23 December. The live Neon account's remaining quota and review-period capacity have not been independently verified. The public 10-generation/hour setting is a conservative pilot limit; it is not evidence of sufficient judging capacity. Never raise it by assuming quota remains or by treating a restart as a reset of the shared provider ledger.

1. Use a dedicated project in an authorized [Neon Free account](https://neon.com/docs/introduction/plans) with remaining storage and compute for the review period. Choose a nearby region. Keep the direct PostgreSQL URL private, use TLS with hostname verification and keep ownership of the new database. Do not attach an existing unrelated database.
2. In [Render Blueprints](https://render.com/docs/blueprint-spec), connect this repository and review the plan and estimated charges. Proceed only if the service is Free and incurs no financial commitment. Supply DATABASE_URL, a stable 64-hex-digit JWT_SECRET and the server-only GEMINI_API_KEY via the secret controls. Check remaining provider capacity before enabling Gemini. A shared demonstration needs an independent provider-side ceiling. If cumulative usage cannot be controlled, keep provider access disabled and label the site manual only.
3. The application validates [RENDER_EXTERNAL_HOSTNAME](https://render.com/docs/environment-variables) as one exact onrender.com hostname, allows only that HTTPS origin by default, retains internal loopback and forces Secure cookies. PORT determines internal MCP. Render uses one trusted ingress hop unless explicitly overridden; exact-IP configurations are also supported. Keep trust disabled on direct connections and verify any different ingress topology first. If using a custom domain, enumerate each required host, including loopback and the [health-check hostname](https://render.com/docs/health-checks), and every HTTPS origin explicitly.
4. On Render or [Railway](https://docs.railway.com/variables/reference), the provider's commit variable supplies the 40-hex revision in the X-Twiggy-Revision health header. On other hosts set RELEASE_SHA from verified deployment metadata. Compare against the platform release and GitHub main independently. A header alone cannot prove provenance.
5. Verify the running origin with the acceptance gate below. The default wall-clock expiry check needs about five minutes. Keep release, service and database access active through 31 January. Check grant consumption daily. A continuously active Neon database at the minimum size can exceed Free limits. Neither free option offers confirmed review-period capacity here.

The connected Railway workspace still identifies as a trial. [Railway's Free instructions](https://docs.railway.com/pricing/free-plan) direct the account owner to select Free on Plans after trial expiry. Only use that route if the workspace actually offers a zero-cost switch and has sufficient resources. No plan changes or further provisioning attempts were made after the recorded refusal.

## Reproduce the private Docker check

~~~sh
cd ~/Desktop/twiggy-genie
checkdir=$(mktemp -d)
chmod 700 "$checkdir"
printf 'CHECK_PASSWORD=%s\nCHECK_JWT=%s\nCHECK_PREVIEW_TTL_SECONDS=25\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > "$checkdir/env"
project="twiggycheck$(date +%s)"
docker compose -p "$project" --env-file "$checkdir/env" -f compose.acceptance.yaml up --build --wait -d
curl -fsS http://127.0.0.1:3309/health
npm run smoke -- http://127.0.0.1:3309 --check-expiry
node verification/groups.js http://127.0.0.1:3309
docker compose -p "$project" --env-file "$checkdir/env" -f compose.acceptance.yaml down
~~~

The optional --check-expiry smoke waits through a real quote expiry. The disposable example uses 25 seconds and the ordinary server default is five minutes. Keep the computer clock synchronized. The smoke also uses two SDK clients to verify missing, malformed, unknown, foreign, stale and consumed confirmations, cross-user event access and terminal SSE closure. This stack binds only to loopback. It runs with secure-cookie enforcement disabled locally for plain HTTP. The volume survives down. Retain the temporary environment file for reusing that volume. Check the unique project name and ownership before any removal.

## Hosted acceptance gate

From a separate network, set PUBLIC_ORIGIN to the real HTTPS origin and DEPLOYED_SHA to the release reported by the host. Save the health and release outcomes. Repeat the Inspector setup from README and run the following only on a host authorized for synthetic users and orders.

~~~sh
curl -fsS "$PUBLIC_ORIGIN/health"
DEPLOYED_SHA="${DEPLOYED_SHA:?set from the verified release}" npm run smoke -- "$PUBLIC_ORIGIN" --check-expiry
node scripts/inspector.js "$PUBLIC_ORIGIN"
node verification/groups.js "$PUBLIC_ORIGIN"
node verification/reviewer.js "$PUBLIC_ORIGIN"
node verification/reviewer.js "$PUBLIC_ORIGIN" --webkit
~~~

Check [remaining allowance](DAILY_RUNBOOK.md) first. With confirmed provider capacity, perform one bounded live conversation on the public web app before running any official cases there. Require fresh approvals, a visible order and reconnect recovery. Record version, model, timings, provider attempts and failures separately. For a hosted evaluation set HOSTED_CAP to a positive integer within the remaining authorization after the smoke. The command below deliberately requires that value. Do not reuse a local checkpoint or reset the shared allowance. It can stop with incomplete coverage.

~~~sh
npm run eval -- --base "$PUBLIC_ORIGIN" --revision "$DEPLOYED_SHA" --cap "${HOSTED_CAP:?check remaining allowance}" --out verification/runs/hosted
~~~

Separately repeat signup, bad login, refresh, profile editing, Hinglish ordering, stale approval, voice permission and playback, time picks, order updates and reconnect from WALKTHROUGH.md. The personal smoke creates two distinct users and three cancelled simulated orders (₹343, ₹2,058 and ₹2,000). The browser group check creates two accounts and one cancelled group order. The independent [hosted API harness](verification/hosted-api.js) uses synthetic users, zero-generation conversation actions and simulated orders; it is not a physical-browser or microphone test. Current results are linked in the [hosted ledger](docs/evidence/hosted-acceptance-2026-12-23.md). The 22 December Railway refusal remains historical evidence rather than the current deployment status.

## Review through 31 January 2027

- [Railway plans](https://docs.railway.com/pricing/free-plan) describe a trial, resource limits, sleeping and conditional free access. The actual workspace refusal controls this release.
- [Render Free](https://render.com/docs/free) lists 750 shared web-service hours per month and a 15-minute idle spin-down. A free Render PostgreSQL instance expires after 30 days. Starting 21 December would not cover the full review. Sleeping can delay the first request, then the simulator catches up from the database.
- [Neon plans](https://neon.com/docs/introduction/plans) list 100 CU-hours per free project and idle scaling. A continuously active 0.25 CU database could need 186 CU-hours in January. Check health probe, simulator and traffic costs against actual authorized limits. Do not count on idle scaling during active polling.
- Before freezing links, verify project access, working TLS, host and database retention, active hours, bandwidth, database space and model quotas. Monitor errors, cold starts and usage through 31 January. A working smoke cannot guarantee availability. No paid fallback is automatic.

## Observed locally on 21 December

An initial Docker release failed because the local archive had mode-0600 files owned by root in the image. The final build makes the copied runtime files readable and reruns catalogue validation as the non-root user. The official files in Git are unchanged. The image started against a new PostgreSQL 16 volume, applied four migrations and verified all 3,120 records. The SDK negotiated 2025-11-25 and exercised all eight tools. Inspector discovery and R001, two independent Chrome sessions, and the same group workflow in WebKit 27.2 passed. After the app was stopped with an order in PLACED, PostgreSQL showed a past-due transition. A fresh container process rechecked the retained catalogue. The order reached DELIVERED with exactly one event for each of the five states. These were loopback HTTP checks with a separate volume, without Gemini.

## Browser acceptance from another machine

Use node verification/reviewer.js "$PUBLIC_ORIGIN" for Chrome. Install Playwright WebKit with node node_modules/.bin/playwright install webkit and repeat with --webkit. Each run creates a synthetic account, checks keyboard signup, logout and login, changes budget, reloads, checks the cookie and exercises an India-time pick on a 360px viewport. On keyless targets it also checks a long dish name and 195 unbroken characters. These checks passed locally on the Docker build in Chrome 159 and WebKit 27.2. They do not call the model. No trace or screenshot of a real account is required.

### Verify a service restart

Run `node verification/reviewer.js "$PUBLIC_ORIGIN" --restart` against an authorized test target. This optional check creates a synthetic account and uses cookie-authenticated conversation actions over the real MCP bridge. It creates one ₹343 simulated D0001 order. When the test prints PLACED, restart only the test app service, preserve PostgreSQL and JWT_SECRET, verify health, then type `restarted` into the test terminal within five minutes. Keep order steps at or below the 30-second default. The probe checks the original session, restaurant, exact total, five ordered events, and SSE completion within 160 seconds. Independently check the hosting log to confirm a process really restarted. This test makes no provider requests.

## Dependency review · 22 December 2026

The release image includes the full locked tree because the release step invokes Prisma CLI. On the audited revision, full npm audit reported two high entries for one [mysql2 advisory](https://github.com/advisories/GHSA-f763-mv98-7rv9) through Prisma 7.10.1. The database used by the application is PostgreSQL. No application-level MySQL exploit was demonstrated.

A Prisma-scoped override pins mysql2 to the advisory's fixed version 3.25.0. Prisma and its generated client remain at 7.10.1. Clean npm ci, generation, four fresh migrations, two seeds, the 66 pre-existing tests, full npm audit and npm audit --omit=dev passed. Both audit reports returned zero entries on this date. Repeat the full-tree audit on dependency changes and remove the override when Prisma pins a patched version itself.

## 22 December confirmation acceptance

The private Compose build on loopback passed release migrations, seed, health and runtime mysql2 3.25.0 verification. The extended smoke negotiated MCP 2025-11-25, exercised eight tools and rejected every invalid confirmation category above, including a real 25-second preview timeout. The second account could not read the first account's order or its event stream. Reconnect and terminal closure passed. This is historical local HTTP evidence. The separate 23 December hosted run passed the public SDK procedure, including real five-minute expiry; controlled hosted restart later passed on 24 December; retention through 31 January 2027 remains pending.

The refreshed container passed the Chrome 159 and WebKit 27.2 keyboard, profile, refresh, long-message and 360px checks after the exact dish ID change. The retained isolated volume had four finished migrations, three cancelled synthetic orders, 120 restaurants and 3,000 dishes. The runtime verified full catalogue equality again. The local container had no Gemini key. Real-model tests used separate local processes.

### Remaining hosted evidence

Record the deployed commit from the host, public origin, /mcp URL, release logs without secrets, service and database retention dates, region, ingress policy, provider allowance and time of each check. With synthetic accounts only, check anonymous denial, two independent cookies, cross-user order and conversation denial, member privacy and stage-bound approvals. Restart only this app during an authorized test, verify the same session and order after restart and check for duplicate events. Use an actual device on that HTTPS origin for microphone permission, editable transcription, playback and Stop. The 23/24 December API, OAuth and controlled-restart evidence now covers those stated HTTP checks. Physical-device and hosted two-browser group UI evidence is still pending.

### Fresh isolated release after the negation check

A new local Compose project started from an empty PostgreSQL 16 volume. The release applied four migrations and verified all 3,120 catalogue records. MCP negotiated 2025-11-25. The smoke passed all eight tools including 25-second expiry, ordinary approval at exactly ₹2,000 and the extra acknowledgement at ₹2,058. Inspector CLI 2.20.0 independently listed the eight tools and read D0001. The two-session shared meal passed in Chrome 159 and WebKit 27.2. With one additional order in PLACED, the app container stopped. The same volume showed the pending order. After startup, the original browser cookie still authenticated, the catalogue loaded, and the stream finished at DELIVERED with each of the five events exactly once. No provider key went into the stack. These checks used local HTTP.

The historical local rebuild at `b7c480468e31c7869f5a30ea8d1000c34f3eaa72` passed the expected revision header and eight-tool smoke against the retained catalogue. [Local check output](docs/evidence/local-acceptance.json) separates that rebuild from earlier restart and expiry checks. On 23 December the public HTTPS `/health` response independently matched application revision `6f54cc13c7741b8cc6593e6d4a612c232802e2ff`; current hosted evidence is recorded separately.

## OAuth release · 24 December

Run the normal Docker release, which applies the additive OAuth migration before serving requests. Render automatically sets the issuer to its exact HTTPS service origin; no new signing key or paid service is required. Keep JWT_SECRET stable: it also protects encrypted confidential-client secrets. Other hosts must set OAUTH_ISSUER and its matching allowed origin explicitly. Never derive issuer or resource from forwarded headers.

After deployment, compare /health to the actual running commit, verify the resource/authorization metadata, then run verification/oauth.js with that expected revision. Its synthetic account, codes and tokens stay private; publish only its sanitized result. It creates one simulated order and cancels it, checks refresh/revocation and makes zero Gemini requests. Keep this result separate from actual ChatGPT/Claude UI verification. DCR is supported; CIMD is not advertised.

### 24 December release acceptance

OAuth application `efd5a6813a4f80282bf6ca88411b061baebd7bab` is Live on the existing Free Render service; deployment `dep-dcmcs7942hec73e6gat0` completed in 1m 21s. The public OAuth SDK journey passed all eight tools, refresh and revocation. A separate Restart service event at 07:53 UTC was observed before resuming the passing cookie/conversation/order/SSE recovery probe. [Release and restart record](docs/evidence/oauth-acceptance-2026-12-24.md). Native assistant UI and physical-device checks remain separate.
