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
