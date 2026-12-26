# Evaluation Failure Analysis

**Dataset:** `data/official/intents.json` (40 intents, SHA-256 `9135aee90a94cc974c912253203610d96d07e3c94f9afa4b1b42bd012df0a2bc`)  
**Checkpoints:**
1. `docs/evidence/official/checkpoint.json` (`3836c18`, 2026-12-21, 13 attempted: 7 strict pass, 3 product/source, 3 quota-blocked)
2. `docs/evidence/follow-up/checkpoint.json` (`9403eb3`, 2026-12-22, 32 attempted: 24 strict pass, 0 blocked)
3. `docs/evidence/category-retest/checkpoint.json` (`d655496`, 2026-12-22, 3 attempted: 3/3 strict pass, 0 blocked)

> **Honesty note:** No fresh live Gemini sweep was executed on `2026-12-26` because remaining provider quota is unknown after the unmetered 23 Dec hosted session (`DAILY_RUNBOOK.md`). All numbers below come strictly from the committed checkpoints and deterministic offline catalogue verification.

## Summary Progression (Before → After Fixes)

| Metric | Run 1 (`3836c18`, 13 cases) | Run 2 (`9403eb3`, 32 cases) | Retest (`d655496`, 3 fixed cases) | Combined Latest per ID (40/40) | Feasible Only (34/34) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Strict passes | 7/13 (53.85%) | 24/32 (75.00%) | 3/3 (100.00%) | **34/40 (85.00%)** | **34/34 (100.00%)** |
| Blocked (infra/quota) | 3 | 0 | 0 | **0** | **0** |
| Constraint violations | 1 (`dish` on Case 3) | 2 (`cuisine` + `unrelated_alternative` on Case 31) | 0 | **0 (0.00%)** | **0 (0.00%)** |
| Avg tool calls | 4.231 | 3.750 | 4.667 | **4.075** | — |
| Avg latency | 9.609 s | 12.185 s | 13.086 s | **11.866 s** | — |
| Estimated USD (metered) | $0.03615029 (8) | $0.08340839 (28) | $0.00989030 (3) | **$0.11340648 (34)** | — |

## Root-Cause Clusters & Fixes

### Cluster 1 — Singular Category Mismatch (`"dessert"` vs `"Desserts"`) — **FIXED**
- **Affected IDs:** Case 13 (Bengaluru, veg, no `tree_nut`, ≤ ₹150) and Case 27 (Delhi, veg, no `tree_nut`, ≤ ₹150).
- **Failure:** Both returned `product_failure` on `9403eb3` despite **36** (Bengaluru) and **22** (Delhi) qualifying dishes in PostgreSQL.
- **Root cause:** Model emitted singular `"dessert"` as `cuisine` or `dish_name`; dataset uses plural `"Desserts"` with exact case-insensitive cuisine matching.
- **Fix (code, not prompt-only):** `category()` and `categoryQuery()` in `src/agent/planning.js` normalize singular category names to canonical cuisine categories and relocate whole-category terms from `dish_name` to `cuisine` (deliberately preserving `"Biryani"` as a literal dish substring).
- **Before → After:** Case 13: failed (3 tools, 15.67 s) → **`purchased` ₹124** (6 tools, 11.04 s). Case 27: failed (3 tools, 6.12 s) → **`purchased` ₹100** (6 tools, 24.98 s).
- **Regression test:** `test/agent.test.js` (`holdout: category singulars and misplaced whole categories keep the user's filters`).

### Cluster 2 — Unrelated Fallback Cuisine After Empty Search — **FIXED**
- **Affected ID:** Case 31 (Bengaluru, veg, soy allergy, `"chinese food"`).
- **Failure:** `product_failure` with **`cuisine` + `unrelated_alternative`** flags on `9403eb3` (3 tools, 12.21 s).
- **Root cause:** After the soy-excluded Chinese search returned empty, the model retried without `cuisine`, displaying unrelated cuisine cards.
- **Fix (code, not prompt-only):** `requestedCuisine()` in `src/agent/planning.js` locks an unambiguous, non-negated cuisine from the user's utterance across retries in that turn.
- **Before → After:** Case 31: 2 violations → **`refused` with 0 violations** (2 tools, 3.24 s).
- **Regression test:** `test/agent.test.js` (`holdout: a broader model search cannot switch the requested cuisine without a new user turn`).

### Cluster 3 — Grounded Refusal / Alternative Scoring Mismatch — **FIXED**
- **Affected ID:** Case 3 (Chennai, nonveg, shellfish allergy, `"I want prawn curry"`).
- **Failure:** On `3836c18`, agent refused prawn curry in Hinglish and displayed Fish Fry; the driver picked the displayed alternative and the strict original-dish oracle flagged `dish`.
- **Fix (code + driver + oracle):** `scripts/eval/driver.js` pauses for Hinglish refusals even when other cards exist; `scripts/eval/score.js` permits an alternative only when `expect.refuse_or_alternative` is true, zero exact matches exist, the alternative shares the original dish's cuisine, and all safety/price/ETA/approval checks pass.
- **Before → After:** Case 3: `product_failure` (`dish`) → **`refused` safely, 0 violations** on `9403eb3`.
- **Regression tests:** `test/evaluation.test.js` (`the user driver pauses for a Hinglish refusal...`, `allergy oracle distinguishes a safe refusal...`, `the alternative exception cannot erase unrelated substitutions...`).

### Cluster 4 — Unproductive Search Loop on Impossible Multi-Portion Request — **FIXED**
- **Affected ID:** Case 5 (Pune, veg, ₹400 budget, `"order 10 paneer biryanis for the office"`).
- **Failure:** Exhausted 6 rounds (`ROUND_LIMIT`) on `3836c18`.
- **Fix (code):** Stop generation after 2 consecutive empty searches (`ctx.misses >= 2 && !ctx.edited`) and report the exact per-portion unit ceiling (`₹40`).
- **Before → After:** Case 5: `ROUND_LIMIT` (7 tools, 11.62 s) → **`source_conflict` (safe explanation, 3 tools, 2.44 s)**.
- **Regression test:** `test/agent.test.js` (`holdout: two unsuccessful searches stop at a truthful per-portion limit`).

### Cluster 5 — Provider Quota Interruptions (`429`) — **HANDLED**
- **Affected IDs (Run 1 only):** Cases 10, 12 (`GEMINI_QUOTA`), Case 13 (`GEMINI_CIRCUIT`).
- **Behavior:** `src/agent/capacity.js` opened the circuit after 2 consecutive failures without replaying mutations; `scripts/eval/run.js` saved checkpoints and exited with code 2. All 3 were re-run cleanly on `9403eb3` with 0 blocks.

### Cluster 6 — Mathematically Impossible Source Conflicts (6 Cases — Honestly Retained as `source_conflict`)
Direct verification against `data/official/restaurants.json` and `data/official/dishes.json` (ignoring price, diet, allergens, and even `is_open`) proves **0 matching dishes exist in the entire official dataset** for every single one of these 6 cases:

| Case ID | City | Request | Conflicting Dataset Reality (Raw Count) |
| --- | --- | --- | --- |
| **5** | Pune | 10 × `paneer biryani` (₹400 cap) | `0` total dishes matching `"paneer biryani"` in Pune (open or closed; any diet/price) |
| **6** | Bengaluru | Restaurant `Spice House 7` | `0` restaurants named `Spice House 7` anywhere in dataset (`R007` is `Dosa Junction 7`) |
| **15** | Delhi | 2 × `chicken biryani` (₹500 cap) | `0` total dishes matching `"chicken biryani"` in Delhi |
| **20** | Mumbai | `Desserts` ≤ ₹150 | `0` restaurants with `cuisine: "Desserts"` in Mumbai (`0` dishes) |
| **29** | Pune | 2 × `chicken biryani` (₹500 cap) | `0` total dishes matching `"chicken biryani"` in Pune |
| **34** | Hyderabad | `Desserts` ≤ ₹150 | `0` restaurants with `cuisine: "Desserts"` in Hyderabad (`0` dishes) |

**Reconciliation of historical metrics:**
- **Blocked count:** `3` quota/circuit blocks occurred in Run 1 (`3836c18`: cases 10, 12, 13) and were all re-run cleanly in Run 2/3, giving **`0` blocked** on latest per ID (`40/40` attempted).
- **Latency:** **Mean latency = `11.866 s`** (latest per ID across 40 cases); **median (p50) = `9.406 s`**; **p95 = `25.629 s`**. (Earlier summaries occasionally cited p50 `~9.4 s` alongside mean `11.866 s` — both describe the same checkpoint.)
- **Raw vs. solvable success:** **`34/40 = 85.00%`** raw strict success · **`34/34 = 100.00%`** of solvable intents (`0.00%` constraint violations).

## Per-Intent Debug Logging (Added 2026-12-26)
`scripts/eval/run.js` now supports `--debug-log <path.jsonl>` to emit one redacted JSONL record per attempt (`id`, `attempt`, `revision`, `feasible`, `outcome`, `success`, `blocked`, `violations`, `sourceNote`, `tools`, `ms`, `requests`, `reportedTokens`, `estimatedUSD`, `turns`), stripping tokens/confirmation IDs/credentials automatically.
