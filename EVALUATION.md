# Evaluation

## Latest Checks (`5d7c830` / `9c66e24`, 2026-12-26)

`9c66e24` differs from deployed `5d7c830` only by updating `AI_HOURLY_LIMIT` in `render.yaml` from `"10"` to `"240"`.

| Suite / Check | Status | Result |
| --- | --- | --- |
| Full automated test suite (`5d7c830`) | **Verified** | `npm test` — **137/137 passing**, 0 fail, 0 cancelled, 0 skipped (34.9 s, 6 migrations) |
| ESLint (`5d7c830`) | **Verified** | `npm run lint` — **0 errors, 0 warnings** |
| Hosted `npm run smoke` (`5d7c830`) | **Verified** | `5 PASS, 0 FAIL, 0 SKIP` (0 Gemini calls, `db=2ms`) |
| MCP Inspector CLI against live `/mcp` (`5d7c830`) | **Verified** | 8 tools; `search`→`add`→`preview`→`place(fake)` (`NOT_FOUND`)→`place(real)` (`PLACED`)→`track` (`PLACED`) |
| Deterministic safety corpus (`test/injection/phase1-corpus.json`) | **Verified** | **162/162 passing** (inside `npm test`) |
| Phase 1 targeted fix regressions (`test/phase1-fixes.test.js`) | **Verified** | **8/8 passing** (inside `npm test`, incl. `FIX 3d`) |
| Property-based MCP sequence test (`test/phase1-property.test.js`) | **Verified** | Passing (20 seeded trials × 18 steps, inside `npm test`) |
| Live Gemini `extractSafety()` on 40-case **`TUNED`** set (`test/injection/phase1-blind-40.json`) | **NOT VERIFIED** | Prior run on `f3be87b` hit upstream `503 GEMINI_UNAVAILABLE` after `B-06`; not re-run |
| Build (`npm run build`) | **NOT VERIFIED** | Not re-run on `5d7c830`/`9c66e24` |

### Partial M6 Official Eval Run (`9c66e24`, 2026-12-26)
Command: `npm run eval -- --cap 240 --rounds 5 --timeout 130000 --out verification/runs/latest`  
Saved locally under `verification/runs/latest/` (gitignored). Stopped after **9/40** cases due to upstream **`GEMINI_UNAVAILABLE`** (case 7) and **`GEMINI_QUOTA`** (case 9). Cases 10–40 untouched.

- **Case outcomes:** `1` purchased, `2` purchased, `3` refused, `4` clarified, `5` source_conflict, `6` source_conflict, `7` blocked (`GEMINI_UNAVAILABLE`), `8` purchased, `9` blocked (`GEMINI_QUOTA`).

| Metric | Latest partial run (9/40 attempted, 2 blocked) |
| --- | ---: |
| Task success | **5/9 (55.56%)** *(5/7 unblocked)* |
| Constraint violations | **0.00%** *(allergen/dietary/budget: 0.00% each)* |
| Average tool calls | **3.667** *(33 total)* |
| Latency (mean / p50 / p95) | **10.983 s** / 11.832 s / 21.089 s |
| Estimated LLM cost | **$0.01811236** *(6 metered, 23 requests, 67,736 reported tokens)* |

## Historical M6 Results (three earlier revisions: `3836c18`, `9403eb3`, `d655496` — not current code)

Reproduce offline: `node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest`

| Metric | Latest per ID (40/40, 0 blocked) | All recorded attempts (48, 3 blocked) |
| --- | ---: | ---: |
| Task success | **34/40 (85.00%)** | 34/48 (70.83%) |
| Constraint violations | **0.00%** *(allergen/dietary/budget: 0.00% each)* | 4.17% *(allergen/dietary/budget: 0.00% each)* |
| Average tool calls | **4.075** | 3.938 |
| Latency (mean / p50 / p95) | **11.866 s** / 9.406 s / 25.629 s | 11.543 s / 9.406 s / 27.959 s |
| Estimated LLM cost | **$0.11340648** *(34 metered)* | $0.12944898 *(39 metered)* |

> **Note on `test/injection/phase1-blind-40.json`:** This 40-case set is labeled **`TUNED`** because the lexicon and extraction rules were subsequently updated to cover those patterns. Do not treat it as an unseen holdout benchmark.

## How to Reproduce

```sh
# Offline checks (no Gemini quota)
npm run lint
npm run build
npm test
node scripts/eval/verify_impossible_cases.js
node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest

# Live / quota-consuming checks
npm run smoke -- https://twiggy-genie-6ibw.onrender.com
npm run eval -- --cap 240 --rounds 5 --timeout 130000 --out verification/runs/latest
```

## Dataset Limitations
- `data/official/dishes.json` provides a boolean `jain_friendly` flag without raw onion/garlic ingredient lists. Requests for `"no onion"` or `"no garlic"` are reported as unverified rather than silently mapped to `jain`.
- `data/official/dishes.json` contains `spice_level` values from `0` to `5`; `data/official/restaurants.json` contains `9` closed restaurants and `8` descriptions with embedded prompt-injection text.
- `scripts/eval/verify_impossible_cases.js` checks dataset-unsatisfiable official intents deterministically against `data/official/`.
