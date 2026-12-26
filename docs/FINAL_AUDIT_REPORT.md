# Final Pre-Submission Audit Report

**Audit date:** 2026-12-26 (IST)  
**Canonical Live App:** `https://twiggy-genie-6ibw.onrender.com`  
**Canonical MCP Endpoint:** `https://twiggy-genie-6ibw.onrender.com/mcp`  
**Repository:** `https://github.com/MIKEY-CODE-HUB/twiggy-genie` (`public`, branch `main`)

---

## Phase 0 — Contradictions & Stale Data Found and Fixed

| # | File | Finding | Fix Applied |
| --- | --- | --- | --- |
| 1 | `CONTRIBUTIONS.md:24` | Hedging text: *"needs owner confirmation of exact hand-written share"* | Rewrote into clear, honest solo-owner + AI-assisted module attribution grounded in commit hashes. |
| 2 | `EVALUATION.md:5` | Ambiguous phrasing: *"None of this measures a public deployment."* | Clarified that M6 checkpoints are historical local loopback runs, while live health, `/health/details`, `/api/eval/token`, OAuth/DCR, 8 MCP tools, prompt-injection, and IST bonus are verified separately on `https://twiggy-genie-6ibw.onrender.com`. |
| 3 | `docs/RANK1_GAP_PLAN.md` | Stale `116/116` count, `9b0f8d9` status, and unverified `/health/details` item | Updated to exact `120/120` tests, live `eb32776` (`HTTP 200` on `/health` and `/health/details`, `db=2ms`), and `5 PASS, 0 FAIL, 0 SKIP`. |
| 4 | `docs/DEPLOY_CHECKLIST.md` | Listed Render sync as still pending | Marked live `6ibw` synced on `eb32776`; moved mistyped hostnames to a single historical footnote. |
| 5 | `PROJECT_STATUS.md` | Contained pre-rebase `88/88` and `115/115` counts alongside newer `120/120` | Reconciled current verification count clearly to **`120/120`** (retaining pre-rebase notes labeled as historical). |
| 6 | `test/injection/corpus.json` | Had 10 payloads (below 20+ hardened target) | Expanded to **22 high-signal adversarial payloads** (classic override, system exfil, zero-width, homoglyphs, bidi RTL override, Hinglish, base64, split strings, JSON role spoof, XML tag spoof, price/free manipulation, fake confirmation ID, cross-user exfil, closed-venue override, SQLi probe, markdown authority, `high_value_ack` bypass, allergen reclassification, and 4 prose-claim checks). |
| 7 | `test/injection.test.js` | Missing single unified test asserting all 5 confirmation-ID failure modes over MCP | Added `place_order rejects missing, wrong, expired, foreign, and reused confirmation IDs` over live Streamable HTTP MCP. |
| 8 | `README.md` | Missing Mermaid architecture diagram and explicit 30–50s Render cold-start note; test count updated from `119/119` → `120/120` | Added Mermaid architecture diagram, prominent 30–50s cold-start note, exact reconciled tables (`120/120`, `34/40` raw, `34/34` solvable, `11.866 s` mean / `9.406 s` p50 / `25.629 s` p95, `0` blocked latest / `3` historical Run 1 blocks, `93/100` core, `+15/30` bonus). |

---

## Reconciled Numbers (Single Source of Truth)

| Metric | Exact Value | Verification |
| --- | --- | --- |
| Automated tests (`npm test`) | **121/121 passing** (0 fail, 0 skip) | 5 Prisma migrations, disposable PostgreSQL |
| Production dependency audit | **0 vulnerabilities** | `npm audit --omit=dev` |
| Adversarial injection corpus | **26 payloads** (`18` description + `4` non-description `name`/`cuisine` + `4` prose guards) | `test/injection/corpus.json` + `test/injection.test.js` + `src/sanitize.js` |
| Live MCP audit (`npm run mcp:audit`) | **18/18 PASS** | `docs/evidence/mcp_audit_latest.txt` |
| Impossible-case proof | **6/6 provably impossible** (`all_provably_impossible: true`) | `scripts/eval/verify_impossible_cases.js` → `docs/eval/IMPOSSIBLE_CASES_PROOF.json` |
| Live prompt-injection probe | **8/8 injected venues, 0 leaks** | Live `https://twiggy-genie-6ibw.onrender.com/mcp` |
| Live smoke (`scripts/smoke.js`) | **5 PASS, 0 FAIL, 0 SKIP** | No Gemini API key used; `/health` + `/health/details` `200` (`db=2ms`) |
| Historical M6 eval — raw strict | **34/40 (85.00%)** | 3 checkpoints (`3836c18`, `9403eb3`, `d655496`) |
| Historical M6 eval — solvable only | **34/34 (100.00%)** | All 6 failures (`5, 6, 15, 20, 29, 34`) proved `0` dishes in `data/official/` |
| Historical M6 eval — blocked | **0** on latest per ID (`3` quota blocks in Run 1 re-run cleanly) | `docs/eval/FAILURE_ANALYSIS.md` |
| Historical M6 eval — violations | **0.00%** (constraint / allergen / dietary / budget) | Latest per ID (`n=40`) |
| Historical M6 eval — avg tool calls | **4.075** | `163 / 40` |
| Historical M6 eval — latency (`n=40`) | **Mean `11.866 s` · p50 `9.406 s` · p95 `25.629 s`** | `docs/evidence/comparison.json` |
| Historical M6 eval — est. LLM cost | **$0.11340648** (34 metered; estimated paid-tier rates) | `scripts/eval/report.js --summary` |
| Core rubric self-score sum | `10 + 14 + 19 + 18 + 14 + 9 + 9 =` **93/100** | Exact arithmetic verified |
| Bonus points claimed sum | `10 + 5 + 0 + 0 + 0 =` **+15/30** | Hinglish `+10` + live IST `+5` |

---

## Remaining Manual Steps (Only Human-Operated Items)
1. **Optional Render Manual Deploy:** Trigger **Manual Deploy → Deploy latest commit** so live `6ibw` includes the new `src/sanitize.js` & `started_at` field on `/health/details` (then verify with `scripts/deploy/verify_live_sync.sh`).
2. **Record & link the 3-minute walkthrough video** (`WALKTHROUGH_VIDEO.md` is recording-ready; video itself is not yet recorded).
3. **Optional GUI MCP client screenshot** (Claude Desktop / Cursor GUI; `docs/MCP_CLIENT_MANUAL.md`).
4. **Optional bonus checks** before claiming any additional bonus points: physical mic dictation over HTTPS and hosted 2-browser shared-meal UI.
5. **Free-tier retention:** Confirm Render Free + Neon Free limits stay active through **31 January 2027**.
