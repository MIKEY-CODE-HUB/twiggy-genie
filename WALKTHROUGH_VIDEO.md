# Walkthrough Video Script (SCRIPT READY — VIDEO RECORDING MANUAL)

> **Status:** **SCRIPT READY — VIDEO RECORDING MANUAL.** No video has been recorded yet. Replace this notice with the final YouTube/Drive URL after recording and update `README.md`.

**Target length:** 3:00  
**Safety rule:** Use **synthetic demo accounts only**. Never show `.env`, `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, Bearer tokens, or personal credentials on screen.

## Timed Recording Script

| Time | Segment | Screen Action | Talking Points & Code References |
| --- | --- | --- | --- |
| **0:00–0:20** | Intro & Simulation Notice | Open https://twiggy-genie-6ibw.onrender.com (click **Try a fresh demo**). | "Twiggy Genie is a simulated food-ordering platform for India AI Open Round 2. No real payments, deliveries, or restaurant integrations happen. External assistants and Genie share the exact same eight authenticated MCP tools." |
| **0:20–1:00** | Live Flow: Search → Preview → Confirm → Place → Track → Cancel | Run the camera commands below (or use chat). Show `search_restaurants` → `get_menu` (`R001`/`D0001`, ₹343) → `preview_order` (UUID minted) → `place_order` → `track_order` → `cancel_order`. | "Every step runs through real Streamable HTTP MCP with Zod schemas. `preview_order` returns a single-use expiring confirmation ID; `place_order` refuses missing, wrong, expired, or cross-user IDs." |
| **1:00–1:40** | Q1: Why the Confirmation ID Lives in Code | Show `src/checkout.js` lines 47–67 (`savePreview`) & 76–146 (`consumePreview`), and `src/agent/dispatch.js` lines 132–140. | "Prompts are probabilistic and untrusted text can sway an LLM. `savePreview()` binds the UUID to `user_id`, `cart_revision`, `profile_revision`, exact `quote`, and `expires_at`. `consumePreview()` enforces single-use, freshness, ownership, and `> ₹2,000` extra approval under `FOR UPDATE` row locks. `place_order` is hidden from Gemini declarations and blocked without a server-claimed `PendingAction`." |
| **1:40–2:10** | Q2: How the Agent Decides to Ask vs Act | Show `src/agent/turn.js` lines 381–518 (`askLine`, vague craving, `"make it two"`). | "Ambiguous cravings (`'something nice'`), unbound `'yes'`, missing/multi-line targets (`'make it two'`), or ambiguous heat wording trigger exactly one clarifying question with zero cart mutations. Clear, grounded requests execute sequentially via validated MCP calls and always stop at `preview_order`." |
| **2:10–2:40** | Q3: One Eval Failure & What Changed | Show `docs/eval/FAILURE_ANALYSIS.md` (`"dessert"` vs `"Desserts"` on cases 13 & 27) and `src/agent/planning.js` lines 152–193 (`categoryQuery`). | "On `9403eb3`, official cases 13 and 27 failed because the model searched singular `'dessert'` while the catalogue uses plural `'Desserts'`. Adding `categoryQuery()` in code fixed both — on the `d655496` retest, case 13 purchased ₹124 and case 27 purchased ₹100 with zero violations. Combined historical local eval is **34/40 (85%)** with **0.00% violations** (`34/34` on feasible intents; 6 dataset conflicts kept honestly as `source_conflict`)." |
| **2:40–3:00** | Guardrail Demo & Honest Limitations | Show live `npm run smoke` summary + `test/injection.test.js` (`26` adversarial payloads, `0` leaks). | "Allergen (`D0010`), diet, budget, `> ₹2,000`, closed restaurant, and prompt-injection checks run deterministically in code (`omit: { description: true }` across all 3 Prisma queries). Known open items — physical mic test, Claude web UI, hosted 2-browser group UI, and video — are labeled honestly in the README." |

## Exact Commands to Run on Camera (Zero Secrets Printed)
```sh
# 1. Live health & exact eval token contract (redact token)
curl -sS https://twiggy-genie-6ibw.onrender.com/health
curl -sS -X POST https://twiggy-genie-6ibw.onrender.com/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}' \
  | node --input-type=module -e 'import {readFileSync} from "node:fs"; const j = JSON.parse(readFileSync(0,"utf8")); console.log("keys:", Object.keys(j), "token_len:", j.token.length);'

# 2. Live 8-tool MCP smoke test (no Gemini key required)
node scripts/smoke.js https://twiggy-genie-6ibw.onrender.com

# 3. Offline 5-metric historical evaluation summary
node scripts/eval/report.js --summary docs/evidence/official docs/evidence/follow-up docs/evidence/category-retest
```

## Pre-Recording Checklist
- [ ] Hide browser bookmarks, notifications, and `.env` files.
- [ ] Do **not** paste raw JWT Bearer tokens in terminal output shown on camera.
- [ ] Confirm `https://twiggy-genie-6ibw.onrender.com/health` returns `200 {"ok":true}` before hitting record (free tier may cold-start; retry once if slow).
- [ ] State clearly on camera that all orders, payments, and deliveries are simulated.
- [ ] Upload as Unlisted/Public YouTube or view-only Drive link and add the link to `README.md`.
