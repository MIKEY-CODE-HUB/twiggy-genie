# Resume Twiggy Genie

Read REQUIREMENTS.md first. Check the real clock, working tree, current commit, instructions, account and remote before any edits.

```sh
cd ~/Desktop/twiggy-genie
date -u
TZ=Asia/Kolkata date
git status --short --branch
git rev-parse HEAD
git log -6 --oneline
test "$(git remote get-url --push origin)" = https://github.com/MIKEY-CODE-HUB/twiggy-genie.git
env -u GH_TOKEN -u GITHUB_TOKEN /opt/homebrew/bin/gh api user --jq .login
env -u GH_TOKEN -u GITHUB_TOKEN /opt/homebrew/bin/gh api repos/MIKEY-CODE-HUB/twiggy-genie/commits/main --jq .sha
for zone in Asia/Kolkata UTC; do
  for field in ad cd; do
    echo "$zone $field"
    TZ="$zone" git log --date=format-local:%F --format="%$field" | sort | uniq -c
  done
done
```

The reviewed db455758c29b00ffc51c68e1dc0389d955771a66 had 26 commits dated 21 Dec 2026. The audit fixes and measurements are dated 22 Dec 2026. The 23 December price-reference fix adds a third genuine date; commit 6f54cc1 has matching author and committer timestamps on 23 December in IST and UTC. The 24 December OAuth implementation and verification add a fourth genuine work date (commit efd5a68). **5/5 genuine development dates now verified:** the 25 December proxy correction `20fe072` adds real source work and two regressions. Its author and committer timestamps are both 2026-12-25T11:41:10Z (17:11:10 IST). Full history was checked in both timezones; [counts and evidence](docs/evidence/release-2026-12-25.md). Count the local calendar days actually worked. Keep the UTC check to expose any midnight differences. A push date adds no development day. Retain immutable history, inspect each diff, test first, stage explicit paths, push each milestone normally and compare HEAD to the GitHub main SHA. No automatic future runs.

Use the following windows for real work as needed. Adapt to the latest ledger.

- 21 Dec · live checkout, implementation and local acceptance.
- 22 Dec · audit fixes, official follow-up, failure analysis, fresh retests, live spice checkout and Docker release checks completed locally.
- 23 Dec · public Render/Neon deployment, price-reference budget fix, 90 local tests, HTTPS MCP expiry and API acceptance completed. Physical speech and entrant refresh deferred.
- 24 Dec · OAuth discovery, account consent, PKCE, persistent grants, refresh/revocation and SDK verification. Track hosted deployment and actual client UI separately.
- 25 Dec · bounded Render proxy correction, 103-test full regression, lint/build, hosted release and five-date history verification. Native client acceptance and rehearsal remain open.
- 26 Dec · operational deadline and necessary release fixes. Dashboard says 27 Dec, rules say 26 Dec per entrant. Leave submission to the entrant.

## Current handoff

The [public app](https://twiggy-genie-6ibw.onrender.com) and authenticated `/mcp` now serve application `ce9d3a9a01cda4b87f10a75521b41aae8325fa96` on Free Render/Singapore with persistent Neon. Full regression 106/106, lint/build, fresh public demo OAuth eight-tool acceptance and actual native ChatGPT ordering/edit/approval/tracking/cancellation passed without personal Twiggy credentials. A fresh native read retained CANCELLED with an empty cart. [Current record](docs/evidence/demo-client-2026-12-25.md). Keep physical speech, entrant refresh, hosted two-browser group UI, credential hygiene, provider capacity and retention open. Historical M6 retains its older revisions. Author/committer history verifies 5/5 genuine dates.

| Pushed main milestone | Evidence |
|---|---|
| 7e42a45 | Live Chrome checkout, stale 409 and exactly one order |
| d6af3b6 | Provider backoff, hourly admission, private telemetry, 55 tests |
| 3836c18 | Official runner and scoring tests, two zero-generation clarification probes |
| cec2b1a | Voice input/output controls, synthetic transcript and permission tests, playback completed |
| f0ad75f | Raw partial evaluation and measured quota interruption |
| 08960f7 | Group transactions and fourth migration, 60 tests |
| c72472f | Two-session group, privacy and cancellation in Chrome |
| 93037b0 | Hinglish and failed-search fixes, 64 tests |
| 615aaa4 | Time-based picks in the browser, 66 tests |
| a88008e | Inspector 2.20.0 discovery and menu |
| 360d8a1 | Docker release, closed and dietary rejection, high-value race, SSE, restart, WebKit group |
| 54ac798 | 20 selected holdouts and two-engine external keyboard checks |

The 21 December reviewer package ended at db45575. The next milestones were developed on 22 December.

| Pushed main milestone | Evidence |
|---|---|
| 266f50c | Scoped mysql2 patch, clean install, full and production audit, generation, migration, repeat seed and baseline tests |
| 9c48f09 | Invalid-cart withdrawals after new allergies, reduced budget and closure |
| 6d8d44a | Revision-bound spice replacement, stale approval refusal, reload and mobile receipt |
| 9403eb3 | Refusal versus alternative assertions and prompt quota stop, 32-case real follow-up |
| a2b29c8 | Category-only searches and delivered-order privacy and budget checks |
| ae74e80 | Offline checkpoint comparison and label preservation |
| f5e30c6 | Explicit cuisine preserved on fallback. 76 Node checks and 26 selected holdouts passed |
| d655496 | External confirmation and SSE tests. Three official live retests passed |
| f9c37fd | Exact visible dish ID and real Hinglish swap, both stale reviews denied, one ₹572 simulated order |
| 022c267 | Redacted 32-case and three-case checkpoints and reproducible 48-attempt comparison |
| 3e4bed0 | Negation and declined edits, with authenticated menu and approval checks |
| 99c8305 | Preserve explicit restrictions, scope menus and clarify multi-line edits. 86 Node tests passed |
| 9a428c2 | Mobile amounts and prep/travel breakdown, plus the [live negation journey](docs/evidence/negation-browser.json) |
| 134f49d | Browser measurements, screenshots and shared usage ledger |
| 3b6d4c7 | Free Render manifest prepared, exact ₹2,000 MCP threshold, Inspector, Chrome restart and two-engine group tests |
| 2212a27 | Later exclusions survive withdrawals and quantity changes, replacement cards survive a cart read |
| b7c4804 | Voice cancellation and fallback checks, [88 automated checks and Docker revision verification](docs/evidence/local-acceptance.json) |

The 23 December milestone `6f54cc1` fixes quoted dish prices being misread as budgets and passed 90/90 tests, lint and build. Its public deployment and later health configuration were verified independently. Hosted evidence and reviewer notes are committed separately without changing that running application revision.

Identify the latest reviewer notes with git log -1 -- SUBMISSION.md. Each listed SHA was separately pushed and compared with GitHub main. One calendar day is still one day even with many milestones. Check both date lists above on each fresh invocation and explain any UTC versus IST rollover before updating the ledger.

### Fresh verification

~~~sh
npm ci
npm run data:validate
npm run lint
npm run build
npm run db:migrate
npm run db:seed
npm test
npm run test:holdout
npm run test:browser
npm start
~~~

Use a dedicated development database with CREATEDB for test isolation. In a second terminal run npm run smoke and the [Inspector commands](README.md). Rebuild and rerun only the relevant checks when diagnosing a change. The evidence comparison makes no network requests.

~~~sh
node scripts/eval/report.js docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest
~~~

### Provider ledger · check before any new live request

| Date | Generation requests including failures | Lookup requests |
|---|---:|---:|
| 21 Dec · previous availability checks, alternate model probes, smokes and live browser | 19 | 6 |
| 21 Dec · first official sweep | 40 | 0 |
| 22 Dec · review smoke | 4 | 1 |
| 22 Dec · official follow-up and three retests | 84 + 10 | 0 |
| 22 Dec · three live browser attempts | 1 + 6 + 6 | 0 |
| 22 Dec · [negation, revision and checkout](docs/evidence/negation-browser.json) | 9 | 0 |
| Historical recorded subtotal before entrant hosted testing | 179 | 7 |
| 23 Dec · entrant-operated hosted natural-language journey | Unmetered; must reconcile account activity | Unknown |
| 23 Dec · independent HTTPS MCP smoke and deterministic API checks, including both harness attempts | 0 | 0 |

The last reservation was ten from the previous 177 total, subject to a task ceiling of 24 additional requests. Nine requests were observed, all metered, and the unused slot was released. No outstanding reservation. This task used 9/24. Provider account activity outside this project's evidence is unknown.

Budget conservatively against the shared 240 ceiling. The historical ledger left **at most 54 further requests before the unmetered 23 December entrant journey**; that upper bound must now be reduced by those unknown attempts and any other usage or stricter provider limit. Do not treat 54 as a current balance. This bookkeeping gives no assurance of available quota or free usage. The app's per-process hourly rate limit is independent. The browser and official runs have their own caps. Do not create a new directory, process or key to reset accounting. Check whether any other usage has occurred. Reserve the full next bound and subtract actual attempts including failures. Do not start another unrestricted campaign.

On capacity or access failure, stop and preserve completed outcomes. For a genuinely interrupted run use the original code, same options and a private checkpoint copy with --resume. Keep each new revision and target separate. The [published checkpoints](EVALUATION.md) already cover every ID. Only run new cases for a concrete regression or an authorized hosted check. Skip the two zero-generation driver checks when scoring. Never count holdouts as official cases.

### Acceptance work still open

1. Deployment and `/health` configuration are complete on Free Render with Neon. Verify remaining host/database/model allowances and retention through 31 January 2027, credential hygiene and the real proxy topology. Keep JWT_SECRET stable; use secret managers for changes. The [controlled hosted restart](docs/evidence/hosted-restart-2026-12-24.json) passed on 24 December, independently of the OAuth deployment; cookie/session/order persistence and exactly-once lifecycle events were checked.
2. API shared meals, privacy, organizer approval, delivered memory and time-based suggestions passed; two independent hosted browser sessions still need a shared-link UI check. The entrant deferred their refresh/history and physical speech checks; retain those as pending. Test speech on a physical device when available. Verify a spoken yes remains editable, requires Send, and cannot skip a second approval. Check both permission denial and working audio playback. Use only synthetic accounts for captures.
3. Reconcile unmetered manual provider activity first. Only then repeat a bounded real model check on the authorized origin within confirmed allowance. Keep any hosted evaluation separate. Document any provider or infrastructure failures. Do not submit a local screenshot as hosted acceptance.
4. Rehearse [the walkthrough](WALKTHROUGH.md), address newly observed failures, recheck both date sets, Git status, published SHA and link lifetime. Target 25 Dec and treat 26 Dec as the operational deadline. Leave submission and locking to the entrant.

## 24 December completed work

OAuth release efd5a68 is Live on the existing Free service. The final local suite passed 100/100, lint and build. [Public OAuth acceptance](docs/evidence/hosted-oauth-2026-12-24.json) and the actual service restart probe passed with zero provider requests. ChatGPT reaches its sign-in dialog, but no native ChatGPT/Claude connection or conversation has passed. This historical checkpoint had four genuine dates; the 25 December functional correction completes five.

## 25 December proxy checkpoint · before fresh-demo acceptance

Application `20fe072` is Live on the existing Free Render service. Bounded proxy trust replaces the shared-edge rate-limit configuration finding without loosening raw Host/Origin checks. Full suite 103/103, lint/build, public OAuth eight-tool approved checkout/cancellation and 9/9 hosted API checks passed with zero Gemini generations. The first new protocol failure is retained separately from the successful bounded retest. GitHub author and committer dates verify 5/5 genuine dates. [Release evidence](docs/evidence/release-2026-12-25.md). Native ChatGPT still requires a successful fresh account consent and real tool conversation; keep physical-device, hosted group UI, credential hygiene and capacity gates open.

### Native client gate completed

The entrant selected demo-account verification. Fresh isolated-demo OAuth is deployed at ce9d3a9; no personal Twiggy email/password is required for that path. The actual ChatGPT conversation returned a ₹343 preview, a new ₹686 two-item quote, then one observed simulated order after explicit approval and the native placement permission. Tracking, cancellation permission and CANCELLED receipt followed; a fresh read returned the same cancellation and an empty cart. [Recorded case and SDK/local checks](docs/evidence/demo-client-2026-12-25.md). Keep the recovered client NOT_FOUND attempt and avoid counting the client's self-generated scores as official measurements. Native ChatGPT is complete for this scenario; the remaining device, group UI and operational gates are unchanged.
