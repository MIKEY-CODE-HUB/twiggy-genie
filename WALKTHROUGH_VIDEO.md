# Walkthrough Video Script (Placeholder)

> **Status:** No walkthrough video has been recorded yet. Replace this notice with the final video URL once recorded, and link it from `README.md`.

**Target length:** 2–3 minutes  
**Rule:** Use a **synthetic demo account** only. Never display `.env`, `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, Bearer tokens, or personal credentials. Explicitly state that all orders, payments, and deliveries are **simulated**.

## Recording Outline

| Time | Segment | What to Show on Screen | What to Say (Brief) |
| --- | --- | --- | --- |
| **0:00–0:20** | Intro & Simulation Notice | App landing page (`Try a fresh demo`) | "Twiggy Genie is a simulated food-ordering assistant built for India AI Open Round 2. No real payments or deliveries happen. External assistants and Genie share the same eight authenticated MCP tools." |
| **0:20–0:55** | Voice / Text Command & MCP Tool Call | Dictate or type: *"Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"* (or Chaat Hub 1 / `D0001` flow). Expand **Activity** to show real `search_restaurants` / `get_menu` JSON args & duration. | "Voice dictation only fills an editable draft—it never auto-sends. Genie runs real validated MCP calls; restaurant descriptions are stripped at the DB layer to prevent prompt injection." |
| **0:55–1:30** | Permission Gate & Fresh Approval | Add `D0001` (₹343 preview card appears with countdown). Then send *"Yes, but make it two"* → show ₹686 updated preview. Show `My orders` still has **0 orders**. | "Every `preview_order` mints a single-use expiring confirmation ID tied to the user, cart revision, and profile revision. Changing quantity invalidates the old review—nothing is placed until explicit approval." |
| **1:30–2:10** | Placement & Live Order State Update | Click **Confirm simulated order**. Watch the live SSE timeline transition (`PLACED → ACCEPTED → ...`) or cancel while `PLACED`/`ACCEPTED`. Mention `> ₹2,000` requires a second approval stage. | "Order status advances in PostgreSQL via a `FOR UPDATE SKIP LOCKED` worker and pushes snapshots over authenticated SSE." |
| **2:10–2:45** | Memory Persistence & Eval Honesty | Open a new chat and click **Check my usual** (for an account with ≥2 delivered personal orders) or show the `node scripts/eval/report.js --summary` output (`34/40`, 0% violations on latest per ID, 6 source conflicts). | "Memory counts only delivered personal orders and re-validates against the live menu and budget. Historical evals report 34/40 strict passes across three revisions, with six source conflicts kept honestly as failures." |
| **2:45–3:00** | Close & Honest Limits | Show `/health/details` and README verification table | "All 115+ local tests pass; physical mic testing, Claude UI, and live Render redeploy status are tracked openly in the README." |

## Pre-Recording Checklist
- [ ] Confirm live URL returns `200` on `/health` (or clearly state recording is on loopback `127.0.0.1:3000`).
- [ ] Hide browser bookmarks, notifications, and developer console headers containing tokens.
- [ ] Use a fast local simulator step (`ORDER_STEP_MS=5000`) if showing full lifecycle transitions.
- [ ] Upload to YouTube (Unlisted/Public) or Drive (view-only) and update the link in `README.md`.

## Scripted Q&A (Organizer Walkthrough Questions)
1. **Why does the confirmation ID live in backend code?**  
   Prompts are probabilistic and untrusted text can influence an LLM. `savePreview()` ([src/checkout.js](src/checkout.js#L47-L67)) mints a UUID bound to `user_id`, `cart_id`, `cart_revision`, `profile_revision`, exact `quote`, and `expires_at`. `consumePreview()` ([src/checkout.js](src/checkout.js#L76-L146)) enforces single-use, expiry, freshness, ownership, and `> ₹2,000` extra approval under row locks. In [src/agent/dispatch.js](src/agent/dispatch.js#L132-L140), `place_order` is hidden from Gemini and rejected without a server-claimed `PendingAction`.
2. **How does the agent decide to ask versus act?**  
   Deterministic pre-checks in [src/agent/turn.js](src/agent/turn.js#L381-L518) ask one clarifying question (zero cart edits) whenever approval lacks an active review, a craving is vague (`"something nice"`), a target dish is missing/ambiguous (`"make it two"` with >1 item or empty cart), or heat wording is ambiguous. Clear, grounded requests execute sequentially through validated MCP tools in [src/agent/dispatch.js](src/agent/dispatch.js#L126-L190) and always stop at `preview_order` for explicit confirmation.
3. **One real eval failure and what you changed:**  
   In the 22 Dec follow-up (`9403eb3`), official cases 13 and 27 (`"a dessert under 150"`) failed because the model queried singular `"dessert"` while the dataset category is plural **`"Desserts"`**. Adding `category()` / `categoryQuery()` in [src/agent/planning.js](src/agent/planning.js#L152-L193) normalized singular cuisine terms without altering literal dish names like `"Biryani"`. On the targeted retest (`d655496`), both passed as approved purchases (₹124 and ₹100, 0 violations). See [WALKTHROUGH_CHEAT_SHEET.md](WALKTHROUGH_CHEAT_SHEET.md) for the full backup example (Case 31).
