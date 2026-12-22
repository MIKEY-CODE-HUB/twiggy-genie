# Reviewer package

**Status** · Local release candidate. Hold submission while public deployment, hosted acceptance, real-device dictation and the genuine five-date requirement remain open. Local M6 covers the 40 supplied IDs across revisions.

## Three-line description

Twiggy Genie turns English and Hinglish requests into simulated food orders through eight authenticated MCP tools.<br>
It checks dietary preferences, declared allergens, budget and delivery estimates, then requires approval of the exact quote.<br>
The React workspace includes real tool activity, live order tracking, shared meals, India-time picks and browser speech controls.

## Links

- [Public source and version history](https://github.com/MIKEY-CODE-HUB/twiggy-genie)
- Public web and MCP URLs are unavailable. The connected Railway trial rejected project creation. Do not submit localhost or a speculative URL.
- Local app http://127.0.0.1:3000/ and MCP http://127.0.0.1:3000/mcp
- [Scorecard and captures](REQUIREMENTS.md) · [AI walkthrough](WALKTHROUGH.md) · [Evaluation](EVALUATION.md) · [Operations](DEPLOYMENT.md)

## Short reviewer path

1. Follow [setup](README.md) with a dedicated PostgreSQL database. Start Express and verify /health. Browse and order manually without a Gemini key if necessary. Identify this as the manual workflow.
2. Run npm run smoke in a second terminal. This issues two synthetic tokens, exercises all eight SDK tools, checks users cannot share carts or orders, rejects a closed venue, unsafe dishes and missing high-value acknowledgement, and cancels three simulated orders, including exactly ₹2,000. Run the separate Inspector example in README to exercise a second client.
3. With model access, follow the [negation, quantity and milder replacement demonstration](WALKTHROUGH.md). Show the activity detail and receipt. For an additional challenge set a fresh account budget to ₹2,500, review six D0001 at ₹2,058, and verify there is no order between the first and second approval.
4. For a group, choose Chaat Hub 1 and open the copied invitation in an independent browser profile. Join with another account and contribute one dosa from each. Only the organizer gets checkout. Revoke the link before taking screenshots. For speech, select a language, dictate into a draft, edit before sending, and play or stop the last reply.
5. Read [all official measurements](EVALUATION.md) and the [latest result per ID](docs/evidence/comparison.json). The real follow-up reached 32 unblocked cases on one revision. The combined local comparison has 34/40 strict passes across three revisions and retains all 48 attempts. The 26 self-authored holdouts are separate.

The [real Gemini journey](docs/evidence/negation-browser.json) at 9a428c2 ended with [one accepted ₹572 order](docs/evidence/live-negation.png) after two denied obsolete reviews. [Local test evidence](docs/evidence/local-acceptance.json) covers the later b7c4804 application and release checks. The [hardware steps](WALKTHROUGH.md#phone-or-laptop-speech-check) and [hosted acceptance checklist](DEPLOYMENT.md#hosted-acceptance-gate) are open. Check [remaining request capacity](DAILY_RUNBOOK.md) before starting another live demo. Personal checkout, shared meals and delivery tracking are simulations with no real payment.

Target release is 25 December 2026. Use 26 December as the operational deadline until the discrepancy with 27 December is resolved. The review window runs through 31 January 2027. Confirm the links and hosting lifetime again before submission. No competition form was submitted or locked.
