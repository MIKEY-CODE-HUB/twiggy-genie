# Resume Twiggy Genie

Read REQUIREMENTS.md first. Check the real clock, working tree, current commit, instructions, account and remote before any edits.

```sh
cd ~/Desktop/twiggy-genie
date -u
TZ=Asia/Kolkata date
git status --short --branch
env -u GH_TOKEN -u GITHUB_TOKEN /opt/homebrew/bin/gh api user --jq .login
for zone in Asia/Kolkata UTC; do
  for field in ad cd; do
    echo "$zone $field"
    TZ="$zone" git log --date=format-local:%F --format="%$field" | sort | uniq -c
  done
done
```

At the first acceptance run both author and committer dates were 21 Dec 2026 in both IST and UTC. One genuine date, four more required. Retain immutable history, inspect each diff, test first, stage explicit paths, push each milestone normally and compare HEAD to the GitHub main SHA. No automatic future runs.

Use the following windows for real work as needed. Adapt to the latest ledger.

- 21 Dec · live checkout, implementation and local acceptance.
- 22 Dec · measure failures and test fixes against new cases.
- 23 Dec · independent microphone, browser and group usability checks.
- 24 Dec · hosted reliability, expiry, security and remote client tests.
- 25 Dec · fresh release acceptance and walkthrough rehearsal.
- 26 Dec · operational deadline and necessary release fixes. Dashboard says 27 Dec, rules say 26 Dec per entrant. Leave submission to the entrant.

## Current handoff

On 21 Dec the code was verified locally through the Docker release and browser checks. No hosted deployment. The working provider generated earlier, then signalled quota. Do not assume it has reset. See [requirements](REQUIREMENTS.md), [evaluation](EVALUATION.md) and [hosting](DEPLOYMENT.md).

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

The documentation commit can be identified with git log -1 -- SUBMISSION.md. Each listed SHA was separately pushed and compared with GitHub main. One calendar day is still one day even with many milestones. Check both date lists above on each fresh invocation and explain any UTC versus IST rollover before updating the ledger.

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

Use a dedicated local database. In a second terminal run npm run smoke and the client commands from README. Use the live provider commands only after the quota or access issue is resolved. For an exact resume, preserve the original checkpoint and run its copy at the original revision. For a separate follow-up measuring fixes on a clean current revision use the following once, after checking capacity.

~~~sh
npm run eval -- --cases 10,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40 --cap 200 --out verification/runs/follow-up
~~~

Append --resume with the same arguments to continue that follow-up. Count distinct completed cases, keep blocked attempts and costs, report both tested revisions and review mismatches manually. Do not add the two clarification probes or holdouts to the official denominator. Never silently combine local and hosted runs.

### Acceptance work still open

- Establish real provider capacity. Verify the improved empty-search and mixed-language handling live, then review remaining official outcomes.
- Test dictation on a supported physical browser with permission. Check that a spoken yes leaves the pending order untouched until explicit submission. Check the second approval separately.
- Connect an authorized host and PostgreSQL with sufficient allowance through 31 Jan 2027. Recheck public URLs, TLS, origin and proxy settings and run the hosted checklist. Never paste a credential into an issue, recording or chat.
- Rehearse [the walkthrough](WALKTHROUGH.md), review any new failures, check actual dates, verify clean Git status and confirm link availability before handing the package to the entrant. Do not submit or lock links.
