# Twiggy Genie walkthrough

## Current release · 25 December

Application `ce9d3a9a01cda4b87f10a75521b41aae8325fa96` is Live. Full local suite **106/106**, lint/build and the public eight-tool demo OAuth check passed. Actual native ChatGPT acceptance now passed on an isolated demo profile without personal Twiggy credentials. It showed one D0001 at ₹343, an explicit quantity edit to two with fresh ₹686 quote and unchanged restrictions, then exact-quote approval, native Allow once placement/tracking/cancellation, and a fresh read retaining CANCELLED with an empty cart. [Evidence and limits](docs/evidence/demo-client-2026-12-25.md). The client reported an initial empty-cart NOT_FOUND and recovered with add; explain that observation honestly. No Gemini requests. Genuine work dates: 5/5. Physical speech, entrant refresh, hosted two-browser groups and operational gates remain open; Claude UI is unverified.

To reproduce in an external client, connect the public `/mcp` URL with OAuth/DCR, choose **Use a fresh demo account**, and use the scoped account within one hour. Ask for a menu and preview first; approve only the new exact quote after any edit. All orders are simulations. Each new demo consent starts a distinct empty identity. Existing-account login remains available for persistent personal history.

## Entrant-operated hosted demonstration · 23 December

[Open the public app](https://twiggy-genie-6ibw.onrender.com). This historical observation used application `6f54cc1`. This shorter flow was observed in the entrant's browser; the historical spice demo below was verified locally. Check provider allowance before repeating natural-language turns. Use synthetic profiles and keep credentials out of captures.

1. Set a vegetarian Bengaluru profile with a ₹500 budget and peanut exclusion. Ask for South Indian options within 35 minutes without ordering. Check actual returned eligibility rather than assuming a specific item remains available.
2. In the observed catalogue, select D2101 Masala Dosa for ₹272 and request a preview without confirmation. Show that the saved ₹500 ceiling remains ₹500. Explain the price-reference parsing fix in planning.js and its regression test.
3. Say “Make it two.” ₹544 exceeds ₹500; the edit must fail and leave one dish for ₹272. Never claim this denial tested a successful two-portion edit. Request a fresh review of the remaining single item.
4. Only after showing that exact review, explicitly approve once. Show one simulated order, an empty cart and the persisted five-event timeline through Delivered. Default simulator steps are 30 seconds, so plan time or show clearly labeled historical evidence.
5. Explain independently recorded public MCP checks: real five-minute quote expiry, foreign/stale/reused approval rejection, exact ₹2,000 threshold and concurrent exactly-once placement. API shared meals and preference memory passed; hosted two-browser groups remain pending. Controlled restart subsequently passed on 24 December; see the release evidence above.

The entrant deferred physical speech, audible playback and their refresh/history check. Keep all three pending until performed. No new hosted official accuracy or provider cost was measured for this browser flow.

## Historical three-minute local demonstration

Start with the [review guide](SUBMISSION.md). Keep Tasks, Conversation, Tools and Network visible when useful. Mask authorization headers, cookies, environment files, join codes and provider continuation data. Use a synthetic vegetarian account in Bengaluru, peanut excluded and ₹1,200 budget. Use new conversations for independent scenarios.

Before a real-provider demo, check the [request ledger](DAILY_RUNBOOK.md). The [recorded browser test](verification/live-browser.js) automates these steps with `npm run smoke:browser -- --negation`. Its two stale attempts use the earlier review references from the same synthetic session. Only use a current review for an actual confirmation.

1. **0:00–0:35.** Say “I don't want spicy food. Show options at Chaat Hub 1.” Expand the actual search and menu calls. Show the maximum of 2, then ask “Show the spicy Mysore Masala Dosa menu at Chaat Hub 1 (R001), including D0001, under ₹800 within 45 minutes. Do not add anything.” D0001 is ₹343 at spice level 4. Show the receipt and explain why the explicit change replaces the mild preference.
2. **0:35–1:10.** Send “Ab D0001 ki ek plate cart mein add karo aur preview dikhao. Dono steps isi reply mein karo, order place mat karna.” Check the ₹343 review. Send “Haan, lekin do kar do.” The new total is ₹686. Open My orders to show zero purchases.
3. **1:10–2:05.** Ask “Spicy nahi chahiye. Show eligible Idli Sambar (Regular) options on this menu, including D0013. I will choose before changing the cart.” Check the ID. Select Swap 2. Expand Why this fits. Two ₹286 portions cost ₹572, with 12 minutes of prep and 21 minutes of simulated travel at the demo point. Check the peanut exclusion, vegetarian diet, ₹800 and 45-minute ceilings. The [local test output](docs/evidence/negation-browser.json) records both obsolete reviews returning 409.
4. **2:05–2:40.** Refresh and approve the ₹572 quote once. Show exactly one order. The [accepted order](docs/evidence/live-negation.png) came from server events. Wait for the update or show that labeled capture if a provider or network is unavailable. The test uses four-second order steps. The default is 30 seconds.
5. **2:40–3:00.** Show the D0010 rejection in the independent MCP smoke. Lemon Rice (Regular) declares peanut. The server returns `ALLERGEN_VIOLATION` even though the dish is vegetarian and affordable. Do not display the token. The smoke uses its own accounts.

For the milder wording variant use “Kam teekha chahiye” as the first sentence in step 3. [Earlier browser result](docs/evidence/live-spice.png) and [sanitized attempts](docs/evidence/spice-browser.json) include a provider failure and a card-selection problem before the successful journey.

## Twenty-minute technical rehearsal

| Time | What to show and explain |
|---|---|
| 0–3 min | Run the demo above. State simulation and live-link status. If provider capacity is unavailable, use the labeled local evidence. |
| 3–5 min | Trace one login, a cookie write and an external bearer through the [file map](ARCHITECTURE.md). Explain how ownership is reloaded. |
| 5–8 min | Open planning.js and dispatch.js. Explain MCP discovery, streaming, call identity, constraints, bound edit permissions and the unknown-outcome path. |
| 8–11 min | Walk through cart.js with D0001 and D0013. Show the allergy withdrawal test and the failed mutation rollback. Explain why price and ETA are recalculated. |
| 11–14 min | Trace one REVIEW and a HIGH_VALUE stage. Explain the transaction, profile lock, conditional claim, unique reference and stale-tab response. |
| 14–16 min | Trace simulator deadlines into order-stream.js. Explain reconnect snapshots and why cancelled orders never advance. |
| 16–18 min | Compare the dessert failures and [three retests](docs/evidence/category-retest/summary.md). Explain the sample driver, denominators, usage and what remains unmeasured. |
| 18–20 min | Explain independent group seats, speech consent, delivered-order memory and India-time ranking. Close with hardware, provider, hosting and history limitations. |

## Explain the code in your own words

**Where does identity come from?** Start in [browser.js](src/browser.js). SameSite Strict, HttpOnly cookies apply to browser API routes. An exact Origin is mandatory for browser writes. Express verifies the token and loads the current profile. The agent passes that same identity to the official [MCP client](src/agent/dispatch.js). The external endpoint accepts a bearer only. Tool arguments cannot choose an owner.

**What makes this an agent?** [planning.js](src/agent/planning.js) builds Gemini declarations from discovered schemas. It sends the new user text, current constraints, cart and successful history. The server saves original model parts and associates each function response with its call ID. It only reuses signed model history with the same model. Complete streamed calls execute in order. Expand a tool in chat to see its actual sanitized arguments, duration and outcome. [dispatch.js](src/agent/dispatch.js) validates both directions. A missing tool, invalid output or upstream error cannot count as a successful purchase.

**When does it ask a question?** With no cart reference, “make it two” has no safe target. The server asks which dish. For ambiguous food preferences it asks a single preference question. A clearly referenced quantity edit takes a deterministic path. Other natural-language requests go to Gemini with the permitted tools. The model can make mistakes, so every mutation passes policy again.

**Why store confirmations in code?** A generated sentence cannot prove that a person saw a particular cart. [store.js](src/agent/store.js) associates a user, conversation, review ID, cart revision and quote. The browser replies with the displayed action ID and stage. [approval.js](shared/approval.js) matches a complete affirmative expression. “Haan, lekin do kar do” changes the quantity and invalidates the old review. A yes without that binding cannot buy anything. Above ₹2,000 the first approval advances the stage and the second authorizes the exact higher total. Neither raises the profile budget.

**Why can’t Gemini or another client skip safety checks?** The agent withholds place_order from the model and dispatch requires a claimed action. A separate external client must obtain human consent itself. Its boolean cannot establish human intent. Regardless of client, [checkout.js](src/checkout.js) revalidates the owner, expiry, current profile, catalogue, cart and full total under database locks. Claiming, snapshotting, the first order event and the cart transition commit together. A unique preview reference prevents a second order. Read-only tools omit untrusted restaurant descriptions.

**How does the arithmetic work?** [seed.js](scripts/seed.js) converts integer rupees to integer paise. [cart.js](src/cart.js) computes 34,300 × 2 = 68,600 paise. With the demo point and 25 km/h, ten minutes prep plus 21 travel minutes gives 31 minutes. Single-restaurant prep runs in parallel. This estimate is independent of the simulator clock.

**What survives a restart?** Each run has a durable client message ID and a short admission lock. The server releases the database transaction before model I/O. An uncertain mutation is reconciled against the cart or orders. The simulator reads saved transition deadlines, catches up and skips already locked rows. After a disconnect the timeline receives a fresh complete snapshot. A cancelled order has no next deadline.

**How do bonuses use the same rules?** The voice control fills an editable draft. Seat ownership and aggregate restrictions live in [groups.js](src/groups.js). Members contribute only their own lines. A group review includes every participant revision. India-time picks change the order of queries, leaving the same MCP filters in place. Personal memory counts only delivered personal orders and rechecks the item before suggesting it.

**What changed when the user asked for less spice?** The old minimum of 3 used to conflict with a mild maximum of 2. The server now records the new preference and cart revision. Search gives back the cost of the outgoing line before checking the replacement quantity. The swap replaces only the heat bounds and recomputes the full basket. A model cannot supply its own authorization. If a saved allergy changes, removing one unsafe line is allowed even while another violation remains. Checkout stays unavailable until every line passes.

**How do you score a case?** A fresh profile and conversation receive the source text. The driver can answer a question, select a displayed option or approve an observed review. An independent oracle reads the original catalogue, checks actual snapshots and compares the order to the approved quote. A refusal can pass only where expected. The comparison keeps all attempts and a latest-per-ID view. Six conflicting cases still count as failures. Stated costs are paid-rate estimates on reported usage.

## Decisions and failures worth showing

| Observation | Change | Evidence |
|---|---|---|
| A negative request for spicy food was parsed as a spicy minimum | Check negation before positive words, distinguish declining food from declining a change and keep the new range through MCP | The [observed run](docs/evidence/negation-browser.json) returned only 0–2 for the initial mild preference |
| A newer gluten exclusion could disappear after a withdrawal | Carry it over in the conversation and pass it to the next increase | A regression removes D0003 and blocks a D0004 increase and approval |
| A valid MCP quote was followed by another generation, exhausting the smoke cap | Stop at the authoritative quote and save the review immediately | Four-generation real smoke and real ₹686 Chrome checkout |
| Official case 3 returned a Hinglish refusal plus different food cards | Check grounded suggestions and authorize a different dish only after an actual choice on a permitted task | The initial mismatch stays recorded. The fresh run refused safely. See [oracle tests](test/evaluation.test.js) |
| Case 5 used six searches without completing the impossible meal | Stop after two consecutive empty results and explain the per-portion ceiling | Live follow-up explained ₹40 per portion, still a strict failure |
| Two 429s interrupted the official sweep | The provider gate blocked the next request and the runner preserved the checkpoint | 13 attempted, 10 unblocked, seven strict passes |
| “Dessert” missed the Desserts category in two cities | Normalize exact category words and preserve an explicit cuisine during retries | Cases 13 and 27 bought ₹124 and ₹100 desserts. Case 31 declined without unrelated cards |
| Real Gemini returned D0013 but the browser could not find its swap card | Show dish IDs and prioritize an exact eligible ID | Two stale 409s, then one ₹572 purchase after approval |
| Root could read the archive while the runtime user could not | Allow read access inside the built image and revalidate after switching user | Docker startup, full equality check and restart |
| Railway refused a new project on the expired trial | Keep billing unchanged and validate a local two-container release | [Deployment evidence](DEPLOYMENT.md) |

## AI assistance and limits

AI coding assistance helped implement modules, write tests, diagnose errors and prepare these notes. Evidence comes from actual PostgreSQL rows, SDK results, browser interactions, stored tool events and Git history. Scripted test adapters are separate from real provider runs. Practice tracing one request and explaining why a rejected mutation leaves state unchanged. Be candid about the six failed official IDs, targeted retests across revisions, Free-host cold starts, unverified review-period capacity and device-dependent speech recognition. The solo entrant should review the code and rehearse the answers before presenting.

## Phone or laptop speech check

Pending on a physical device. Record date, browser version, language and pass or failure for each step. Use a secure origin, an empty synthetic account and a quiet room. Audio can go to the browser's speech service. Keep recordings and account data private.

1. Choose EN · India. Tap Dictate and allow microphone access. Say “Show my cart.” Check that listening stops, the transcript is editable and no message was sent. Edit it and press Send yourself.
2. Press Read reply. Confirm audibility, press Stop audio mid-sentence, then replay to completion. Check that the microphone is disabled during playback.
3. With a simulated review open, dictate “yes”. Verify that it stays in the draft and that My orders still shows no purchase. Delete the draft. Try हिन्दी and a short Hindi phrase if the browser supports it.
4. Stop capture mid-phrase and check for stray text. Deny site microphone access and verify typing still works. Restore the device's prior permission. A transcript from a test fixture and a playback callback cannot verify real microphone input or audible output.
