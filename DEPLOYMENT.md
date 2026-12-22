# Single-service release

Public URL and public /mcp are blocked. On 21 and 22 Dec 2026 the authorized Railway workspace rejected a new project because its trial expired and required a plan selection. No plan, billing or unrelated service was changed. No app or database was provisioned there. The local Docker test uses an independent database and never receives a provider key.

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
| TRUSTED_PROXIES | Empty until actual sanitized proxy IPs are known. No trust in arbitrary forwarded headers |
| AI_HOURLY_LIMIT | 240 maximum generations per rolling hour by default per process. Lower for a public demo with limited allowance. Restart clears the counter |
| ORDER_STEP_MS, WORKER_INTERVAL_MS | 30000, 1000 |
| PREVIEW_TTL_SECONDS, TRAVEL_KMPH | 300, 25 |

Terminate TLS at the ingress. Preserve Host. Disable buffering and caching of NDJSON and SSE. Allow requests longer than the 55-second turn timeout and a 60-second drain on shutdown. Use GET /health with an allowed host, allow initial migrations to complete. Application health includes a PostgreSQL query. Token issuance remains public and rate limited. When no proxy is trusted, IP limits can apply to a shared edge. Check the real topology before evaluation. Use a provider-level quota independent of application limits.

## Free deployment option awaiting account access

The [Blueprint](render.yaml) describes one Free Docker service on main with automatic deploys off, a 65-second shutdown allowance, a 10-generation hourly limit and no database add-on. The file was parsed locally and the [host tests](test/http-policy.test.js) exercise the configuration. Provisioning and ingress behavior remain unverified. There is no connected Render or Neon account for this workspace.

1. Use a dedicated project in an authorized [Neon Free account](https://neon.com/docs/introduction/plans) with remaining storage and compute for the review period. Choose a nearby region. Keep the direct PostgreSQL URL private, use TLS with hostname verification and keep ownership of the new database. Do not attach an existing unrelated database.
2. In [Render Blueprints](https://render.com/docs/blueprint-spec), connect this repository and review the plan and estimated charges. Proceed only if the service is Free and incurs no financial commitment. Supply DATABASE_URL, a stable 64-hex-digit JWT_SECRET and the server-only GEMINI_API_KEY via the secret controls. Check remaining provider capacity before enabling Gemini. A shared demonstration needs an independent provider-side ceiling. If cumulative usage cannot be controlled, keep provider access disabled and label the site manual only.
3. The application validates [RENDER_EXTERNAL_HOSTNAME](https://render.com/docs/environment-variables) as one exact onrender.com hostname, allows only that HTTPS origin by default, retains internal loopback and forces Secure cookies. PORT determines internal MCP. Keep TRUSTED_PROXIES empty until the exact proxy addresses and header handling are known. If using a custom domain, enumerate each required host, including loopback and the [health-check hostname](https://render.com/docs/health-checks), and every HTTPS origin explicitly.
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

Separately repeat signup, bad login, refresh, profile editing, Hinglish ordering, stale approval, voice permission and playback, time picks, order updates and reconnect from WALKTHROUGH.md. The personal smoke creates two distinct users and three cancelled simulated orders (₹343, ₹2,058 and ₹2,000). The group check creates two more accounts and one cancelled group order. Confirm HTTPS redirects, Secure cookies and unauthorized access from another session. No public result has been measured. On 22 Dec only one connected Railway workspace was available. Although account information still displayed a trial balance, creating a private Twiggy project returned “Your trial has expired. Please select a plan to continue using Railway.” Access to a workspace with an active allowance for both services is required.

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

The private Compose build on loopback passed release migrations, seed, health and runtime mysql2 3.25.0 verification. The extended smoke negotiated MCP 2025-11-25, exercised eight tools and rejected every invalid confirmation category above, including a real 25-second preview timeout. The second account could not read the first account's order or its event stream. Reconnect and terminal closure passed. This is local HTTP evidence. The hosted procedure still requires a real HTTPS origin and retention checks through 31 January 2027.

The refreshed container passed the Chrome 159 and WebKit 27.2 keyboard, profile, refresh, long-message and 360px checks after the exact dish ID change. The retained isolated volume had four finished migrations, three cancelled synthetic orders, 120 restaurants and 3,000 dishes. The runtime verified full catalogue equality again. The local container had no Gemini key. Real-model tests used separate local processes.

### Remaining hosted evidence

Record the deployed commit from the host, public origin, /mcp URL, release logs without secrets, service and database retention dates, region, ingress policy, provider allowance and time of each check. With synthetic accounts only, check anonymous denial, two independent cookies, cross-user order and conversation denial, member privacy and stage-bound approvals. Restart only this app during an authorized test, verify the same session and order after restart and check for duplicate events. Use an actual device on that HTTPS origin for microphone permission, editable transcription, playback and Stop. No such hosted evidence is available yet.

### Fresh isolated release after the negation check

A new local Compose project started from an empty PostgreSQL 16 volume. The release applied four migrations and verified all 3,120 catalogue records. MCP negotiated 2025-11-25. The smoke passed all eight tools including 25-second expiry, ordinary approval at exactly ₹2,000 and the extra acknowledgement at ₹2,058. Inspector CLI 2.20.0 independently listed the eight tools and read D0001. The two-session shared meal passed in Chrome 159 and WebKit 27.2. With one additional order in PLACED, the app container stopped. The same volume showed the pending order. After startup, the original browser cookie still authenticated, the catalogue loaded, and the stream finished at DELIVERED with each of the five events exactly once. No provider key went into the stack. These checks used local HTTP.

The final rebuild at `b7c480468e31c7869f5a30ea8d1000c34f3eaa72` passed the expected revision header check and the eight-tool smoke against the retained catalogue. [Local check output](docs/evidence/local-acceptance.json) separates the rebuild from the earlier restart and expiry checks. No hosted SHA or HTTPS URL has been verified.
