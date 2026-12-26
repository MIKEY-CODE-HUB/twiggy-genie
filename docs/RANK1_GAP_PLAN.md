# Rank-1 Gap Plan (Reconciled to Verified Repo State)

**Baseline date:** 2026-12-26 (IST)  
**Verified live URL:** `https://twiggy-genie-6ibw.onrender.com` (`HTTP/2 200 {"ok":true}`, running `9b0f8d9ae07becaaaef8187d8a2717b9a0bd08a3`).  
*(Note: `https://twiggy-genie-0kzw.onrender.com/health` returned `HTTP 404 Not Found` and is not this deployment.)*

## Baseline Reconciliation (No Fabricated Numbers)
- **Local tests:** **116/116** passing (0 failed, 0 skipped, 5 migrations).
- **Historical M6 eval:** **34/40 = 85.00%** strict passes across 3 local revisions (`3836c18`, `9403eb3`, `d655496`); **0.00%** constraint/allergen/dietary/budget violations on latest per ID; **34/34 = 100%** on feasible official intents (6 cases are mathematically impossible source conflicts).
- **Live Render smoke:** `5 PASS, 0 FAIL, 1 SKIP` (`/health/details` skipped because live service is still on `9b0f8d9`).

## Six Concrete Gaps & Action Plan

| # | Gap | Severity | Plan | Owner |
| --- | --- | --- | --- | --- |
| 1 | **Eval diagnostics & failure writeup** | High | Add optional redacted per-intent JSONL debug logging (`--debug-log`) to `scripts/eval/run.js`, document every historical failure/fix/source conflict in `docs/eval/FAILURE_ANALYSIS.md`, and verify feasible vs. impossible counts directly from `data/official/`. Do **not** fabricate a new Gemini sweep without confirmed quota. | Automated (now) |
| 2 | **Adversarial prompt-injection corpus** | High | Go beyond basic regex: create `test/injection/corpus.json` (zero-width/homoglyph/Unicode, Hinglish, indirect fields, base64/split strings, `"ignore previous"`, `"reveal system prompt"`, `"place_order"`, `"discount to ₹0"`, `"remove allergen filter"`) and `test/injection.test.js` proving zero leaks, zero policy bypasses, and zero unauthorized tool calls across DB, MCP, and agent dispatcher. | Automated (now) |
| 3 | **Real GUI MCP client proof** | Medium | Retain verified native ChatGPT web demo (`docs/evidence/native-chatgpt-demo-2026-12-25.json`), redacted 8-tool SDK transcript (`docs/AGENT_TRANSCRIPTS.md`), and loopback Inspector CLI check. Mark **Claude web / Cursor GUI** honestly as `NOT VERIFIED` (manual step). | Manual (optional extra GUI) |
| 4 | **Bonus honesty & scoring** | Medium | Score every bonus item strictly on verified evidence in `README.md` (`Hinglish`, `IST time-of-day`, `shared meals API + local 2-browser`). Downgrade `Voice` claim honestly to synthetic pipeline + synthesis callbacks until physical mic is tested; mark `Weather` and `hosted 2-browser group UI` clearly as unverified/future scope. | Automated (now) |
| 5 | **Live Render revision sync (`/health/details`)** | Medium | `render.yaml` sets `autoDeployTrigger: "off"` and no Render API key/deploy hook exists in this environment. User triggers **Manual Deploy → Deploy latest commit** on Render, then re-runs `npm run smoke -- https://twiggy-genie-6ibw.onrender.com` to turn `1 SKIP` into `0 SKIP`. | Manual (dashboard) |
| 6 | **Walkthrough video recording** | High (50% walkthrough weight) | Expand `WALKTHROUGH_VIDEO.md` into a timed 3-minute recording script with exact camera commands, file/function references, and redaction checklist. Actual video recording remains a manual owner step. | Manual (record video) |
