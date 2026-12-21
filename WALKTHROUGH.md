# Twiggy Genie walkthrough

## Three-minute demonstration

Start with the [review guide](SUBMISSION.md). Keep Tasks, Conversation, Tools and Network visible when useful. Mask authorization headers, cookies, environment files, join codes and provider continuation data. Use a synthetic vegetarian account in Bengaluru, peanut excluded and ₹1,200 budget. Use new conversations for independent scenarios.

1. **0:00–0:35.** Ask “Show the Mysore Masala Dosa menu at Chaat Hub 1 (R001), including D0001. Do not add anything.” Open the get_menu result and Why this fits. D0001 costs ₹343, spice 4, with no declared allergens. A declaration cannot rule out cross-contact.
2. **0:35–1:20.** Ask “Ab D0001 ki ek plate cart mein add karo aur preview dikhao. Dono steps isi reply mein karo, order place mat karna.” Check the single item review. Send “Yes, but make it two.” The total changes to ₹686. Open My orders to check that nothing was bought. Refresh, then confirm the current simulated order once.
3. **1:20–2:05.** Show the timeline. Explain the authenticated event stream and open My orders. Cancel before PREPARING if desired. Use the [real browser capture](docs/evidence/live.png) to explain the previous run if the provider is unavailable. Clearly label a manual demo or a stored screenshot.
4. **2:05–3:00.** Show the [guest view](docs/evidence/group-member.png) beside the [organizer review](docs/evidence/group-host.png). Note the two separate seats and common limits. Open [case 5](docs/evidence/official/summary.md) and explain the unavailable item. End with remaining quota and hosting work.

## Explain the code in your own words

**Where does identity come from?** Start in [browser.js](src/browser.js). SameSite Strict, HttpOnly cookies apply to browser API routes. An exact Origin is mandatory for browser writes. Express verifies the token and loads the current profile. The agent passes that same identity to the official [MCP client](src/agent/dispatch.js). The external endpoint accepts a bearer only. Tool arguments cannot choose an owner.

**What makes this an agent?** [planning.js](src/agent/planning.js) builds Gemini declarations from discovered schemas. It sends the new user text, current constraints, cart and successful history. The server saves original model parts and associates each function response with its call ID. It only reuses signed model history with the same model. Complete streamed calls execute in order. Expand a tool in chat to see its actual sanitized arguments, duration and outcome. [dispatch.js](src/agent/dispatch.js) validates both directions. A missing tool, invalid output or upstream error cannot count as a successful purchase.

**When does it ask a question?** With no cart reference, “make it two” has no safe target. The server asks which dish. For ambiguous food preferences it asks a single preference question. A clearly referenced quantity edit takes a deterministic path. Other natural-language requests go to Gemini with the permitted tools. The model can make mistakes, so every mutation passes policy again.

**Why store confirmations in code?** A generated sentence cannot prove that a person saw a particular cart. [store.js](src/agent/store.js) associates a user, conversation, review ID, cart revision and quote. The browser replies with the displayed action ID and stage. [approval.js](shared/approval.js) matches a complete affirmative expression. “Haan, lekin do kar do” changes the quantity and invalidates the old review. A yes without that binding cannot buy anything. Above ₹2,000 the first approval advances the stage and the second authorizes the exact higher total. Neither raises the profile budget.

**Why can’t Gemini or another client skip safety checks?** The agent withholds place_order from the model and dispatch requires a claimed action. A separate external client must obtain human consent itself. Its boolean cannot establish human intent. Regardless of client, [checkout.js](src/checkout.js) revalidates the owner, expiry, current profile, catalogue, cart and full total under database locks. Claiming, snapshotting, the first order event and the cart transition commit together. A unique preview reference prevents a second order. Read-only tools omit untrusted restaurant descriptions.

**How does the arithmetic work?** [seed.js](scripts/seed.js) converts integer rupees to integer paise. [cart.js](src/cart.js) computes 34,300 × 2 = 68,600 paise. With the demo point and 25 km/h, ten minutes prep plus 21 travel minutes gives 31 minutes. Single-restaurant prep runs in parallel. This estimate is independent of the simulator clock.

**What survives a restart?** Each run has a durable client message ID and a short admission lock. The server releases the database transaction before model I/O. An uncertain mutation is reconciled against the cart or orders. The simulator reads saved transition deadlines, catches up and skips already locked rows. After a disconnect the timeline receives a fresh complete snapshot. A cancelled order has no next deadline.

**How do bonuses use the same rules?** The voice control fills an editable draft. Seat ownership and aggregate restrictions live in [groups.js](src/groups.js). Members contribute only their own lines. A group review includes every participant revision. India-time picks change the order of queries, leaving the same MCP filters in place. Personal memory counts only delivered personal orders and rechecks the item before suggesting it.

## Decisions and failures worth showing

| Observation | Change | Evidence |
|---|---|---|
| A valid MCP quote was followed by another generation, exhausting the smoke cap | Stop at the authoritative quote and save the review immediately | Four-generation real smoke and real ₹686 Chrome checkout |
| Official case 3 returned a Hinglish refusal plus different food cards | The deterministic user now stops on the refusal. The initial run's strict oracle still reports the dish mismatch | [Raw run](docs/evidence/official/checkpoint.json), test/evaluation.test.js |
| Case 5 used six searches without completing the impossible meal | Stop after two consecutive empty results and explain the per-portion ceiling | Unavailable tart holdout. No live retest after quota exhaustion |
| Two 429s interrupted the official sweep | The provider gate blocked the next request and the runner preserved the checkpoint | 13 attempted, 10 unblocked, seven strict passes |
| Root could read the archive while the runtime user could not | Allow read access inside the built image and revalidate after switching user | Docker startup, full equality check and restart |
| Railway refused a new project on the expired trial | Keep billing unchanged and validate a local two-container release | [Deployment evidence](DEPLOYMENT.md) |

## AI assistance and limits

AI coding assistance helped implement modules, write tests, diagnose errors and prepare these notes. Evidence comes from actual PostgreSQL rows, SDK results, browser interactions, stored tool events and Git history. Scripted test adapters are separate from real provider runs. Practice tracing one request and explaining why a rejected mutation leaves state unchanged. Be candid about the incomplete official sweep, unavailable public host and device-dependent speech recognition. The solo entrant should review the code and rehearse the answers before presenting.
