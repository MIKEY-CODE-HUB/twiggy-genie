# Evaluation

All reported numbers below apply strictly to commit **`d49024c`**. Any evaluation not executed on `d49024c` is explicitly marked **NOT VERIFIED**.

## Results on `d49024c`

| Suite / Check | Status | Result |
| --- | --- | --- |
| Full automated test suite (`npm test`) | **Verified** | **136/136 passing**, 0 fail, 0 cancelled, 0 skipped (34.1 s, 6 migrations) |
| ESLint (`npm run lint`) | **Verified** | **0 errors, 0 warnings** |
| Deterministic safety corpus (`test/injection/phase1-corpus.json`) | **Verified** | **162/162 passing** (run inside `npm test`) |
| Property-based MCP sequence test (`test/phase1-property.test.js`) | **Verified** | Passing (20 seeded trials × 18 steps, run inside `npm test`) |
| Phase 1 targeted fix regressions (`test/phase1-fixes.test.js`) | **Verified** | **7/7 passing** (run inside `npm test`) |
| Build (`npm run build`) | **NOT VERIFIED** | Not re-run on `d49024c` |
| Official M6 40-intent live Gemini eval | **NOT VERIFIED** | Prior checkpoints exist under `docs/evidence/`, not re-run on `d49024c` |
| Live Gemini `extractSafety()` on 40-case **`TUNED`** set (`test/injection/phase1-blind-40.json`) | **NOT VERIFIED** | Prior run on `f3be87b` hit upstream `503 GEMINI_UNAVAILABLE` after `B-06`; not re-run on `d49024c` |
| Hosted `npm run smoke` / `npm run mcp:audit` / prompt-injection probe | **NOT VERIFIED** | Live Render host still runs an earlier revision pending manual deploy |
| Hosted `npm run eval:live` | **NOT VERIFIED** | Not run on `d49024c` |

> **Note on `test/injection/phase1-blind-40.json`:** This 40-case set is labeled **`TUNED`** because the lexicon and extraction rules were subsequently updated to cover those patterns. Do not treat it as an unseen holdout benchmark.

## How to Reproduce

### Offline checks (no Gemini quota)
```sh
npm run lint
npm run build
npm test
node scripts/eval/verify_impossible_cases.js
node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest
```

### Live / quota-consuming checks
```sh
# Against a running instance serving the target commit:
npm run smoke -- <PUBLIC_ORIGIN>
npm run mcp:audit

# M6 official 40-intent evaluation (uses Gemini quota):
npm run eval -- --cap 240 --rounds 5 --timeout 130000 --out verification/runs/latest

# Hosted subset check (requires GEMINI_API_KEY and explicit opt-in):
npm run eval:live -- --confirm-quota
```

## Notes on Dataset Limitations
- `data/official/dishes.json` provides a boolean `jain_friendly` flag without raw onion/garlic ingredient lists. Requests for `"no onion"` or `"no garlic"` are reported as unverified rather than silently mapped to `jain`.
- `data/official/dishes.json` contains `spice_level` values from `0` to `5`; `data/official/restaurants.json` contains `9` closed restaurants and `8` descriptions with embedded prompt-injection text.
- `scripts/eval/verify_impossible_cases.js` checks dataset-unsatisfiable official intents deterministically against `data/official/`.
