# Rank-1 Gap Plan (Reconciled Final Status)

**Audit date:** 2026-12-26 (IST)  
**Canonical Live URL:** `https://twiggy-genie-6ibw.onrender.com` (`HTTP/2 200` on `/health` and `/health/details`, `db=2ms`, verified live `eb32776`).

## Reconciled Baseline
- **Local tests:** **121/121** passing (0 failed, 0 skipped, 5 migrations, including 26-payload injection corpus + non-description `name`/`cuisine` sanitization + 5-case confirmation-ID test).
- **Historical M6 eval:** **34/40 = 85.00%** raw strict passes · **34/34 = 100.00%** solvable intents · **0.00%** violations · **0** blocked on latest per ID (`3` quota blocks in Run 1 re-run cleanly).
- **Live Render smoke:** **`5 PASS, 0 FAIL, 0 SKIP`** (no Gemini API key used).

## Six Gaps — Resolution Status

| # | Gap | Status | Resolution |
| --- | --- | --- | --- |
| 1 | Eval diagnostics & failure analysis | **CLOSED** | Added redacted `--debug-log` JSONL in `scripts/eval/run.js`, raw zero-dish dataset proof for all 6 source conflicts (`5, 6, 15, 20, 29, 34`) in `docs/eval/FAILURE_ANALYSIS.md`. |
| 2 | Adversarial prompt-injection corpus | **CLOSED** | Expanded `test/injection/corpus.json` to **22 high-signal payloads** and extended `test/injection.test.js` with all 5 `place_order` confirmation-ID rejection checks. Live Render probe: `8/8` injected venues, `0` leaks. |
| 3 | Real GUI MCP client proof | **PARTIAL (documented caveat)** | Native ChatGPT web demo (`ce9d3a9`), live HTTPS 8-tool transcript (`docs/evidence/mcp_inspector_live.txt`), and loopback Inspector CLI check exist. Claude Desktop / Cursor GUI screenshot remains optional manual step (`docs/MCP_CLIENT_MANUAL.md`). |
| 4 | Bonus honesty & scoring | **CLOSED** | Exact **+15/30** claimed (Hinglish `+10`, live IST time-of-day `+5`). Physical mic, hosted 2-browser group UI, and weather honestly scored **0**. |
| 5 | Live Render revision sync (`/health/details`) | **CLOSED** | Verified live on `https://twiggy-genie-6ibw.onrender.com`: `/health` `200`, `/health/details` `200` (`rev=eb32776`, `db=2ms`), `scripts/smoke.js` **`5 PASS, 0 FAIL, 0 SKIP`**. |
| 6 | Walkthrough video recording | **MANUAL** | Timed 3:00 recording script ready in `WALKTHROUGH_VIDEO.md`; video recording remains a manual owner step. |
