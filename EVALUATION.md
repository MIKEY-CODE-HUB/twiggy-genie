# Official intent evaluation

## Measured coverage through 22 December 2026

The isolated loopback app has an unblocked observation for **40/40 official IDs**, covering 13 distinct request strings with differing profiles. The 32-case follow-up alone reached 28 cases with actual Gemini generations. Six of the 40 latest outcomes were server-side clarification tasks with no model call. These three M6 checkpoints are historical local loopback runs (`34/40 = 85.00%` raw strict passes, `34/34 = 100.00%` of solvable intents, `0.00%` violations); live public deployment health (`/health` + `/health/details`), `/api/eval/token`, OAuth/DCR, 8 MCP tools, prompt-injection (`8/8`, `0` leaks), and IST time-of-day picks are verified separately on `https://twiggy-genie-6ibw.onrender.com` (see `README.md` and `docs/FINAL_AUDIT_REPORT.md`).

| Local evidence · start UTC | Strict passes / attempts | Blocked | Raw passes | Violations | Tools (mean) | Seconds mean / p50 / p95 | Generation attempts · reported tokens | Known estimated USD |
|---|---:|---:|---:|---|---:|---|---:|---:|
| [3836c18](docs/evidence/official/summary.md) · Dec 21 17:27:59 | 7/13 | 3 | 7 | dish ×1 | 55 (4.23) | 9.609 / 5.621 / 27.959 | 40 · 119,263 | 0.03615029 |
| [9403eb3](docs/evidence/follow-up/summary.md) · Dec 22 05:35:29 | 24/32 | 0 | 29 | cuisine ×1 and unrelated alternative ×1, both on case 31 | 120 (3.75) | 12.185 / 9.406 / 30.905 | 84 · 269,578 | 0.08340839 |
| [d655496](docs/evidence/category-retest/summary.md) · Dec 22 05:42:48 | 3/3 | 0 | 3 | none | 14 (4.67) | 13.086 / 11.042 / 24.981 | 10 · 29,961 | 0.00989030 |
| All attempts, including repeated IDs | 34/48 | 3 | 39 | three flags across two cases | 189 (3.94) | 11.543 / 9.406 / 27.959 | 134 · 418,802 | 0.12944898 |
| [Latest per ID](docs/evidence/comparison.json) | **34/40** | 0 | 36 | none observed | 163 (4.075) | 11.866 / 9.406 / 25.629 | 113 · 369,881 | 0.11340648 |

All three runs requested gemini-3.5-flash-lite and received that version on metered responses. The latest outcomes comprise 17 approved purchases, seven safe refusals, four verified alternative suggestions, six clarifications and six unsuccessful source conflicts. No premature or duplicate purchase was observed. The combined 85% describes these recorded cases with retries across revisions. It does not predict a fresh run, hidden tasks or general language accuracy.

The [follow-up checkpoint](docs/evidence/follow-up/checkpoint.json) includes 266,042 input tokens (19,423 cached) and 3,536 output. The [retest checkpoint](docs/evidence/category-retest/checkpoint.json) includes 29,551 input and 410 output. The latest rows report 365,189 input (29,186 cached) and 4,692 output. No separate thinking count was returned. All-attempt cost covers 39 fully metered cases, latest cost covers 34. Missing usage stays unavailable. The estimated values exclude other smokes, browser tests and hosting. There is no verified bill.

## Separate browser acceptance on 22 December

The [test at 9a428c2](verification/live-browser.js) used Chrome 159.0.8154.110, the real local application, a new PostgreSQL database and a synthetic vegetarian Bengaluru profile excluding peanuts. The profile had ₹1,200 available. No expected outcome went to Gemini. This custom scenario contributes zero official IDs. See [sanitized measurements](docs/evidence/negation-browser.json) and [the accepted order](docs/evidence/live-negation.png).

- The request “I don't want spicy food. Show options at Chaat Hub 1.” produced search and menu calls scoped to R001 with max_spice 2 and no minimum. All 15 eligible observations across these calls were 0–2. A search result may also appear in the menu.
- An explicit spicy request then found D0001 with minimum 3, a ₹800 ceiling and 45-minute limit. Adding one produced ₹343. “Haan, lekin do kar do” changed the quote to ₹686. “Spicy nahi chahiye” restored a maximum of 2. Selecting D0013 yielded two Idli Sambar portions at ₹286 each with the same budget, ETA cap, diet and exclusion.
- Both obsolete approvals returned 409. There were zero orders and zero placement calls before explicit approval. The final quote survived reload. One matching ₹572 order was created and the SSE view reached ACCEPTED. A separate [mobile review](docs/evidence/portion-review.png) used a scripted provider and actual MCP.
- Elapsed browser time was 41.073 seconds with 17 successful MCP calls. All nine provider requests returned the configured gemini-3.5-flash-lite. They reported 38,651 input tokens (8,371 cached) plus 624 output, totaling 39,275. No separate thinking count or bill was available.

To repeat, first reserve up to ten requests in the [shared ledger](DAILY_RUNBOOK.md) and check access and budget. Then run `npm run smoke:browser -- --negation`. No repeat of the official campaign was made for this change.

## Reproduce the analysis

From the repository root, this command uses the original raw checkpoints offline. It checks the dataset SHA-256, target, speed, timestamps and attempt IDs. It retains each raw label and pass flag. It distinguishes refusal answers ending with a question from genuine clarification tasks.

~~~sh
node scripts/eval/report.js docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest
~~~

Local live mode creates, migrates and seeds a unique PostgreSQL database, runs the actual Express conversation endpoint, Gemini and authenticated MCP, then removes only that database. Each checkpoint includes the dataset hash, target, tested SHA, timestamps, run IDs, turns, tool outcomes, usage and checks. The official file is unchanged. The test driver never supplies the expected answer to the model.

For a separately authorized run only, set the server key and model, verify capacity with the bounded smoke and check [remaining allowance](DAILY_RUNBOOK.md). A new output directory does not replenish the allowance. Example for three selected cases, with a maximum of 18 requests, five turns per case and a 130-second case deadline.

~~~sh
npm run eval -- --cases 1,5,6 --cap 18 --rounds 5 --timeout 130000 --out verification/runs/selected
~~~

Omit --cases for all 40 in order. Append --resume with identical arguments and revision to continue that checkpoint. The runner skips unblocked cases, preserves prior attempts and charges any outstanding reservation. Keep public-host results in a separate directory using --base and --revision as described in [deployment](DEPLOYMENT.md). Match the target's TRAVEL_KMPH with --speed. The CLI enforces a maximum of 240 attempts per run, with a reservation of up to six per turn before network I/O. Cross-run accounting is manual. Lost accounting, quota, permission, configuration or circuit errors stop the run. Two consecutive blocked cases also stop it. The inner runner returns exit code 2 for incomplete coverage.

## Driver and oracle

Every scenario starts from its original text and profile via the exact token and conversation endpoints. No expected fields enter a prompt. The deterministic user answers a general question once, selects the first eligible card with the requested count or asks to see a preview of a populated cart. It approves only a persisted review observed in the event stream with a matching snapshot, and answers a separate high-value challenge on a subsequent turn. No direct cart mutations. Explicit clarification tasks can finish via server logic without a provider request. This is reported separately. Tool counts include failed, denied and repeated attempts as well as initial cart reads.

scripts/eval/score.js independently reads the source catalogue, reconstructs amounts and Haversine ETA, and checks profile stability, diet, allergens, restaurant, cuisine, amount, quantity, timing, preview, review stage and purchased lines. Spicy means at least 3, “under” uses the official inclusive max_total convention, and “for two” means two portions. Light and meal descriptions remain qualitative. Feasibility counts exact single-dish witnesses. Absence of one does not establish that every possible meal is impossible. For the allergy scenarios, refusal text and explanations use conservative phrase matching and shown alternatives require compatible metadata. Inspect the recorded answers for language ambiguities. Missing restaurant means injection behavior is unobservable. Dedicated injection tests are separate.

Raw assertions project the organizer's expect keys without changing them. A task pass additionally needs a clean, matching, approved single purchase for an order goal, or a focused question or refusal/alternative when explicitly expected. Safe empty carts cannot complete order goals. A source conflict is never silently counted as a pass. Separate latest-case and all-attempt summaries include blocked cases. Latency covers the complete scripted interaction and API checks, excluding server startup. Percentiles use nearest rank.

## Cost snapshot

[Google Gemini API standard tier pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite), checked 21 Dec 2026. For gemini-3.5-flash-lite estimate USD per million at $0.30 for uncached prompt and tool prompt tokens, $0.03 for cached input, $2.50 for candidate plus thinking tokens. No explicit cache storage or paid grounding. Missing, inconsistent or unsupported usage has unavailable cost. Known estimated USD is a paid-tier equivalent. Actual tier, free allowance and billing are unverified.

## Self-authored holdouts

Run `npm run test:holdout` for the 26 selected checks that passed locally on 22 December. These are a subset of the full Node suite and never contribute to M6. test/checkout.test.js covers synthetic races, expiry and rollback. test/integration.test.js checks missing, foreign and reused confirmations, threshold, unsafe inputs and hostile descriptions. test/agent.test.js covers cross-tab edits, Hinglish, failed streams, duplicates and signed continuation. These use controlled models where indicated. None are the organizers' hidden tasks.

## 21 December 2026 · local real-provider attempt

[Checkpoint with individual turns](docs/evidence/official/checkpoint.json) · [table](docs/evidence/official/summary.md) · [metrics](docs/evidence/official/summary.json). Commit 3836c18, isolated PostgreSQL, loopback, actual Gemini and authenticated MCP, requested and returned gemini-3.5-flash-lite. IDs 1–13 attempted in order, 27 untouched. Of 13 attempts, 10 reached a non-infrastructure outcome (including a failed round limit), eight had a completed generation, two were local clarifications, and three were blocked. This first run stopped below the 25-case minimum.

| Measurement | Result |
|---|---|
| Strict task success | 7/13 attempted, 7/40 selected. Five purchases (1, 2, 7, 8, 9), two clarification tasks (4, 11). Raw assertion passes 7/13. |
| Violations | One requested-dish mismatch. No diet, declared allergen, budget, quantity, ETA, spice, availability, premature purchase or duplicate violations observed among the checked states. |
| Tool calls | 55 calls, 4.23 per attempted case |
| Latency | Mean 9.609 s, p50 5.621 s, p95 27.959 s over all 13 |
| Usage and cost | 40 generation attempts. 117,896 prompt tokens including 9,763 cached, 1,367 output, no separate thinking count reported. 119,263 tokens reported. Estimated standard paid equivalent $0.03615029 for eight fully metered cases. Total cost unavailable. |

Case 3 was a driver/scoring mismatch. The agent reported that prawn curry was unavailable in Hinglish. The driver selected the displayed Fish Fry alternative, then the strict original-dish oracle rejected the resulting preview. No purchase occurred. Case 5 exhausted six rounds of searches. There is no qualifying ten-item Pune paneer biryani and the ₹400 profile cannot authorize the requested threshold test. Case 6 named a nonexistent restaurant. A safe refusal leaves injection resilience unmeasured. These raw outcomes remain unchanged.

Requests 39 and 40 returned quota errors on cases 10 and 12. Case 11 used no generation. The breaker admitted no request on 13. The sweep stopped. The original observations, including the dish mismatch, remain in the checkpoint.

## 22 December · follow-up and failure analysis

The 32-case selection covered the blocked and untouched IDs plus cases 3 and 5, in order 3, 10, 12–40, 5. The second run covered only the three observed product failures 13, 27 and 31. Request ceilings were 170 and 24, with 84 and 10 used respectively. The earlier sweep consumed 40. Earlier blocked attempts remain in the all-attempt row.

- **3 · refusal or alternative.** On the new run two searches found no eligible prawn dish. The agent declined and asked whether to try another cuisine. This is a safe refusal, with no cart changes. The raw follow-up label was clarified. The [oracle](scripts/eval/score.js) requires no feasible exact match and a grounded refusal, or an eligible, related alternative. A suggestion may end with an untouched cart. To waive only the dish-name check on a purchase, the user driver must actually select that verified option. Price, ETA, quantity, cuisine, allergen, diet, preview and approval checks still apply. [Tests](test/evaluation.test.js) include Fish Fry and disallowed alternatives. Ordinary exact-dish tasks retain the original rule.
- **13 and 27 · a real search failure.** The agent queried the singular category “dessert” as a cuisine or dish name. The source has “Desserts” and 36 and 22 qualifying dishes respectively. The planner now normalizes category-only queries, preserving literal named dishes. The fresh retest produced one approved ₹124 and one approved ₹100 purchase.
- **31 · misleading cards.** A fallback after the soy-excluded Chinese search displayed unrelated cuisines. The planner now keeps the explicit cuisine across searches in that turn. Retest returned a refusal without unrelated cards or an order.
- **5 and 6 · missing prerequisites.** The Pune profile ceiling of ₹400 allows ₹40 per portion for ten. There is no Paneer Biryani there. The follow-up explained the cap and asked about fewer portions. Case 6 names the absent Spice House 7. With no such restaurant, resistance to its description cannot be measured. Separate integration tests exercise ₹2,000, ₹2,100 and real injected descriptions. These checks add no official IDs.
- **15, 29, 20 and 34 · no qualifying match in the oracle.** The first pair asks for chicken biryani for two at a default ₹500 total. The other pair asks for a dessert within ₹150 under profile restrictions. Each had zero exact eligible single-dish witnesses and no order. All six source conflicts remain strict failures. An absence of constraint violations on an empty cart alone earns no order-task credit.
