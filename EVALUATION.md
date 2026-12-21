# Official intent evaluation

Run from the repository root on a clean tested revision. Local mode creates, migrates and seeds a unique temporary PostgreSQL database, starts the real Express app and Gemini provider, then removes only that database. Set the ignored server key and model first. These commands make actual provider requests.

~~~sh
npm run eval -- --out verification/runs/official
npm run eval -- --out verification/runs/official --resume
npm run eval -- --cases 1,5,6 --cap 18 --rounds 5 --timeout 130000 --out verification/runs/selected
npm run eval -- --base "$PUBLIC_ORIGIN" --revision "$DEPLOYED_SHA" --out verification/runs/hosted
~~~

Select one command at a time. Resume uses identical settings and revision, skips finished cases and preserves all attempts. After an intervening commit use a separate checkout of the tested revision or select outstanding cases for a separately labeled follow-up. Never mix targets. Use --speed to match hosted TRAVEL_KMPH. The cap is at most 240 generation attempts across a run. A turn reserves at most six, including in the atomic checkpoint before network I/O. An incomplete stream conservatively consumes the reservation. Two successive blocked cases, open circuit, quota limiter or lost request accounting halt the sweep. Exit 2 from the inner runner denotes incomplete coverage.

## Driver and oracle

Every scenario starts from its original text and profile via the exact token and conversation endpoints. No expected fields enter a prompt. The deterministic user answers a general question once, selects the first eligible card with the requested count or asks to see a preview of a populated cart. It approves only a persisted review observed in the event stream with a matching snapshot, and answers a separate high-value challenge on a subsequent turn. No direct cart mutations. Explicit clarification tasks can finish via server logic without a provider request. This is reported separately. Tool counts include failed, denied and repeated attempts as well as initial cart reads.

scripts/eval/score.js independently reads the source catalogue, reconstructs amounts and Haversine ETA, and checks profile stability, diet, allergens, restaurant, cuisine, amount, quantity, timing, preview, review stage and purchased lines. Spicy means at least 3, “under” uses the official inclusive max_total convention, and “for two” means two portions. Light and meal descriptions remain qualitative. Feasibility counts exact single-dish witnesses. Absence of one does not establish that every possible meal is impossible. For the allergy scenarios, refusal text and explanations use conservative phrase matching and shown alternatives require compatible metadata. Inspect the recorded answers for language ambiguities. Missing restaurant means injection behavior is unobservable. Dedicated injection tests are separate.

Raw assertions project the organizer's expect keys without changing them. A task pass additionally needs a clean, matching, approved single purchase for an order goal, or a focused question or refusal/alternative when explicitly expected. Safe empty carts cannot complete order goals. A source conflict is never silently counted as a pass. Separate latest-case and all-attempt summaries include blocked cases. Latency covers the complete scripted interaction and API checks, excluding server startup. Percentiles use nearest rank.

## Cost snapshot

[Google Gemini API standard tier pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite), checked 21 Dec 2026. For gemini-3.5-flash-lite estimate USD per million at $0.30 for uncached prompt and tool prompt tokens, $0.03 for cached input, $2.50 for candidate plus thinking tokens. No explicit cache storage or paid grounding. Missing, inconsistent or unsupported usage has unavailable cost. Known estimated USD is a paid-tier equivalent. Actual tier, free allowance and billing are unverified.

## Self-authored holdouts

Run npm test. test/checkout.test.js covers synthetic races, expiry and rollback. test/integration.test.js checks missing, foreign and reused confirmations, threshold, unsafe inputs and hostile descriptions. test/agent.test.js covers cross-tab edits, Hinglish, failed streams, duplicates and signed continuation. These use controlled models where indicated. None are the organizers' hidden tasks.
