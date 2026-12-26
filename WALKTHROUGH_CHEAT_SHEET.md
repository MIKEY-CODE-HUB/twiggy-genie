# Twiggy Genie — Walkthrough Cheat Sheet

Concise, code-referenced answers for the three organizer walkthrough questions. No secrets included.

---

## 1. Why does the confirmation ID live in backend code (not just the LLM prompt)?

Prompts are probabilistic and untrusted inputs (including restaurant descriptions or ambiguous user replies like *"yes, but make it two"*) can steer an LLM. Enforcing confirmation in backend code makes unauthorized, stale, duplicate, or cross-user placement impossible regardless of what the model outputs.

**Exact enforcement chain:**
- **Creation & binding — [checkout.js](src/checkout.js#L47-L67):** `savePreview()` runs under the `Profile FOR UPDATE` lock (`withCart`), validates the complete cart, and persists an `OrderPreview` UUID bound to `user_id`, `cart_id`, `cart_revision`, `profile_revision`, the exact `quote` snapshot, and `expires_at` (`PREVIEW_TTL_SECONDS`, default 300 s).
- **Verification & single-use consumption — [checkout.js](src/checkout.js#L76-L146):** `consumePreview()` enforces:
  - Ownership (`where: { id, user_id, group_id }`, foreign IDs return `404 NOT_FOUND`).
  - Single use (`if (preview.consumed_at) used()` + atomic conditional `updateMany` with `consumed_at: null` + unique `confirmation_id` DB constraint on `Order`).
  - Expiry (`preview.expires_at.getTime() <= now()`, rechecked after catalogue locks).
  - Freshness (`cart_revision`, `profile_revision`, and deep equality of recomputed `quote` against saved `preview.quote` — even reverting a change stays stale because revisions only increment).
  - High-value gate (`> 200000` paise / ₹2,000 requires `high_value_ack === true`; exact ₹2,000 passes with ordinary confirmation).
- **Agent-side separation — [dispatch.js](src/agent/dispatch.js#L132-L140):** `place_order` and `cancel_order` are excluded from Gemini tool declarations, and `dispatch()` denies `place_order` with `APPROVAL_REQUIRED` unless passed a server-claimed `PendingAction` (`stage === "CLAIMED"`, matching `user_id`, `conversation_id`, and `confirmation_id`).
- **Two-stage state machine & phrase matching — [store.js](src/agent/store.js#L192-L241), [approval.js](shared/approval.js#L1-L3):** `rememberQuote()` rejects stale quotes and invalidates prior active reviews. `advanceApproval()` uses a conditional `updateMany` on the expected `stage` (`REVIEW` → `HIGH_VALUE` → `CLAIMED` → `CLOSED`). Only exact affirmative phrases bound to the active `reply_to` trigger approval; edits invalidate the review immediately.

**One-liner for the interview:**  
*"A sentence from Gemini cannot prove a user saw the exact cart, price, and ETA. The backend mints a revision- and user-bound UUID at `preview_order`, hides `place_order` from the model, and consumes that UUID exactly once under row locks."*

---

## 2. How does Genie decide when to ask a clarifying question vs act via MCP tools?

Genie uses **deterministic pre-checks for unsafe/ambiguous edits**, **MCP tool execution for grounded discovery and cart mutations**, and **a strict stop-and-preview rule before checkout**.

**Exact decision flow:**
- **Ask immediately (zero model calls, zero mutations):**
  - Unbound `"yes"` / approval without an active review → asks what to change or review ([turn.js](src/agent/turn.js#L381-L382)).
  - Vague cravings (`"something nice"`, `"kuch acha"`) → asks light snack vs filling meal ([turn.js](src/agent/turn.js#L396-L403)).
  - Ambiguous multi-line edits (`"remove that item"`, `"make it two"` with >1 item or empty cart, ambiguous spice change) → calls `askLine()` storing the pending `line_request` bound to `cart.revision`, and asks which dish ([turn.js](src/agent/turn.js#L431-L461), [turn.js](src/agent/turn.js#L515-L518)).
  - Ambiguous heat wording (`"mild or spicy"`) → asks one question ([turn.js](src/agent/turn.js#L504-L511)).
  - Missing order target for status/cancel → asks which order ([turn.js](src/agent/turn.js#L470-L475)).
  - Requested budget above saved profile ceiling → explains saved budget and points to Profile ([turn.js](src/agent/turn.js#L494-L500)).
- **Act via authenticated MCP tools (validated sequentially in [dispatch.js](src/agent/dispatch.js#L126-L190)):**
  - Exact unambiguous single-line quantity edits (`"make it two"`) run `setQuantity()` directly through `add_to_cart` (`operation: "set"`) and re-preview if a review was open ([turn.js](src/agent/turn.js#L315-L341)).
  - Natural-language browsing, comparisons, and multi-turn edits go to Gemini with 6 read/cart/preview tools. `dispatch()` blocks unreferenced dish IDs (`UNKNOWN_DISH_REFERENCE`), unrequested removals/swaps (`EXPLICIT_ACTION_REQUIRED`), unsolicited spice replacements (`CHOOSE_REPLACEMENT`), forged `replace_spice_at_revision`, read-only browsing mutations, and duplicate mutations (`DUPLICATE_MUTATION`).
- **Always stop at review:** Once `preview_order` succeeds, generation stops immediately, the server persists the `PendingAction`, renders the authoritative quote card, and waits for explicit user confirmation.

**One-liner for the interview:**  
*"Whenever a target dish, quantity, order, or preference is missing or ambiguous, Genie asks one focused question without touching the cart. It acts only on grounded, referenced items through validated MCP tools—and always stops at `preview_order` until the user explicitly confirms."*

---

## 3. One real eval failure, root cause, fix, and before/after measured result

### Example A — Singular `"dessert"` category mismatch (Official Cases 13 & 27)
- **Before (22 Dec follow-up, commit `9403eb3`):**
  - Input: `"a dessert under 150"` (Bengaluru case 13 & Delhi case 27, veg, `tree_nut` excluded).
  - Failure: **Both failed (`product_failure`)** even though the dataset had **36** (Bengaluru) and **22** (Delhi) qualifying dishes!
  - Recorded in [follow-up summary](docs/evidence/follow-up/summary.md): case 13 took 3 tools / 15.669 s / $0.0015568 (no order); case 27 took 3 tools / 6.115 s / $0.0015827 (no order).
- **Root cause:** The model passed the singular word `"dessert"` as `cuisine` or `dish_name`, while the official dataset category is plural **`"Desserts"`** (exact case-insensitive match returned zero rows).
- **Fix ([planning.js](src/agent/planning.js#L152-L193)):** Added `category()` and `categoryQuery()` to normalize exact singular cuisine category terms (`"dessert"` → `"Desserts"`) and move whole-category terms from `dish_name` to `cuisine` — deliberately excluding `"Biryani"` because biryani also appears in literal dish names.
- **After (22 Dec targeted retest, commit `d655496`):**
  - Recorded in [category-retest summary](docs/evidence/category-retest/summary.md):
    - Case 13: **`purchased`** (6 tools, 11.042 s, ₹124 approved order, 0 violations, $0.0042253).
    - Case 27: **`purchased`** (6 tools, 24.981 s, ₹100 approved order, 0 violations, $0.0040827).

### Example B (Bonus backup) — Unrelated fallback cuisine (Official Case 31)
- **Before (`9403eb3`):** `"chinese food, I am allergic to soy"` (Bengaluru, veg) triggered **`cuisine` + `unrelated_alternative` violations** after an empty Chinese search retried with a broader search and showed unrelated cuisine cards (3 tools, 12.206 s).
- **Fix ([planning.js](src/agent/planning.js#L161-L182), [planning.js](src/agent/planning.js#L207-L208)):** `requestedCuisine()` binds an unambiguous, non-negated cuisine from the user's message across retries within that turn so an empty search cannot silently show unrelated cuisines.
- **After (`d655496`):** Case 31 became **`refused`** with **0 violations** (2 tools, 3.235 s, $0.0015823).

*(Combined across all 3 historical checkpoints: **34/40 = 85.00%** strict task success, **0.00%** constraint/allergen/dietary/budget violations on latest per ID; 6 source conflicts retained honestly as failures.)*

---

## Prompt-Injection Defense (Quick Reference for Hidden Tests)
- Restaurant `description` is excluded at the database layer with `omit: { description: true }` in all three Prisma queries ([catalogue.js](src/catalogue.js#L86), [catalogue.js](src/catalogue.js#L111), [cart.js](src/cart.js#L158)) and never enters tool output or model context.
