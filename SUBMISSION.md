# Reviewer package

**Status · 25 December 2026** · Application `ce9d3a9a01cda4b87f10a75521b41aae8325fa96` is Live on the existing Free service. [Current evidence](docs/evidence/demo-client-2026-12-25.md) records **106/106 tests**, lint/build, public eight-tool demo OAuth acceptance and **actual native ChatGPT ordering/quantity edit/approval/tracking/cancellation with fresh persisted-state reads**. Personal Twiggy credentials were not used. Genuine work dates are 5/5. Keep operational capacity/retention and credential hygiene open; deferred device/voice and hosted two-browser group UI checks remain separately labeled. Claude UI is unverified. Historical M6 is not current hosted model accuracy. No competition submission was sent.

## Three-line description

Twiggy Genie turns English and Hinglish requests into simulated food orders through eight authenticated MCP tools.<br>
It checks dietary preferences, declared allergens, budget and delivery estimates, then requires approval of the exact quote.<br>
The React workspace includes real tool activity, live order tracking, shared meals, India-time picks and browser speech controls.

## Links

- [Public source and version history](https://github.com/MIKEY-CODE-HUB/twiggy-genie)
- [Public web app](https://twiggy-genie-6ibw.onrender.com)
- Public Streamable HTTP MCP: `https://twiggy-genie-6ibw.onrender.com/mcp` with OAuth automatic registration/PKCE or a per-user bearer token; see the external-client instructions in README. For SDK bearer checks, obtain a fresh synthetic-user token with `POST /api/eval/token` as shown in README; do not publish a token.
- [Public health endpoint](https://twiggy-genie-6ibw.onrender.com/health). Match its revision header to the application release, not to a later documentation-only commit.
- Local development app http://127.0.0.1:3000/ and MCP http://127.0.0.1:3000/mcp
- [Scorecard and captures](REQUIREMENTS.md) · [AI walkthrough](WALKTHROUGH.md) · [Evaluation](EVALUATION.md) · [Operations](DEPLOYMENT.md)

## Short reviewer path

1. Open the public app, create an account and check the saved dietary preferences and budget. The service is Free and may cold-start after inactivity. For local reproduction, follow [setup](README.md) with a dedicated PostgreSQL database. The manual menu workflow works without an AI key and must be identified as manual.
2. Run npm run smoke in a second terminal. This issues two synthetic tokens, exercises all eight SDK tools, checks users cannot share carts or orders, rejects a closed venue, unsafe dishes and missing high-value acknowledgement, and cancels three simulated orders, including exactly ₹2,000. Run the separate Inspector example in README to exercise a second client.
3. With confirmed model allowance, follow the [current hosted demonstration](WALKTHROUGH.md#entrant-operated-hosted-demonstration--23-december). Show the ₹500 ceiling surviving a ₹272 price reference, denial of the ₹544 edit and fresh consent for one dish. The historical spice demo is labeled separately. For an additional challenge set a fresh account budget to ₹2,500, review six D0001 at ₹2,058, and verify there is no order between the first and second approval.
4. For a group, choose Chaat Hub 1 and open the copied invitation in an independent browser profile. Join with another account and contribute one dosa from each. Only the organizer gets checkout. Revoke the link before taking screenshots. For speech, select a language, dictate into a draft, edit before sending, and play or stop the last reply.
5. Read [all official measurements](EVALUATION.md) and the [latest result per ID](docs/evidence/comparison.json). The real follow-up reached 32 unblocked cases on one revision. The combined local comparison has 34/40 strict passes across three revisions and retains all 48 attempts. The 26 self-authored holdouts are separate.

The historical [real Gemini journey](docs/evidence/negation-browser.json) at 9a428c2 ended with [one accepted ₹572 order](docs/evidence/live-negation.png) after two denied obsolete reviews. [Local test evidence](docs/evidence/local-acceptance.json) covers the later b7c4804 application and release checks. The 23 December hosted browser journey used D2101: ₹272 under a preserved ₹500 budget, rejection of the ₹544 quantity edit, a fresh review, explicit “Yes”, and all five states through Delivered. That journey was observed in entrant-supplied screenshots; it is not an independently metered provider evaluation. See the [current hosted ledger](docs/evidence/hosted-acceptance-2026-12-23.md) for exact scope. Hardware speech and the entrant's refresh check are deliberately pending. Check [remaining request capacity](DAILY_RUNBOOK.md) before another live demo. Personal checkout, shared meals and tracking are simulations with no real payment.

The rules and landing page were rechecked on 25 December: rules still say 26 December at 11:59 PM IST; the landing page says 27 December. Use 26 December operationally until the organizer resolves the conflict. The review window runs through 31 January 2027. Confirm the links and hosting lifetime again before submission. No competition form was submitted or locked.
