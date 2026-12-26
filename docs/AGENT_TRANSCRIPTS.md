# Agent & MCP Transcripts (Recorded Evidence)

All transcripts below are **verbatim or redacted excerpts from real recorded runs**. Zero transcripts are fabricated.

---

## 1. Multi-Turn Edit, Quantity Change, Spice Swap & Confirmation Gate (Real Gemini + Real MCP)

**Source:** [negation-browser.json](evidence/negation-browser.json) (`2026-12-22`, commit `9a428c2`, Chrome 159, `gemini-3.5-flash-lite`, 9 generation requests, 17 MCP calls, 41.073 s, loopback disposable PostgreSQL).

- **Turn 1 — Mild preference (`max_spice: 2`):**
  - User requests non-spicy options at Chaat Hub 1 (`R001`).
  - MCP calls: `view_cart` (`SUCCEEDED`) → `search_restaurants` (`SUCCEEDED`, `max_spice=2`) → `get_menu` (`SUCCEEDED`, `R001`, all 15 eligible levels in `0–2`: `2,1,1,2,2,2,2,2,2,0,2,1,1,2,1`).
- **Turn 2 — Spicy menu lookup:**
  - User asks for spicy Mysore Masala Dosa (`D0001`) at `R001` under ₹800 / 45 min without adding.
  - MCP calls: `view_cart` (`SUCCEEDED`) → `get_menu` (`SUCCEEDED`). Cart remains empty.
- **Turn 3 — Add 1 & preview (NO order placed):**
  - User adds `D0001` and requests preview.
  - MCP calls: `view_cart` → `add_to_cart` → `preview_order` (`₹343`, 31 min). `orders.length === 0`.
- **Turn 4 — `"Haan, lekin do kar do"` (quantity edit invalidates old review):**
  - MCP calls: `view_cart` → `add_to_cart` (`set` qty 2) → `preview_order` (`₹686`). Old review returns **`HTTP 409`**; `orders.length === 0`.
- **Turn 5 — `"Spicy nahi chahiye"` (spice replacement):**
  - MCP calls: `view_cart` → `get_menu` (`max_spice: 2`). User selects `D0013` (Idli Sambar).
- **Turn 6 — Swap 2 & fresh review:**
  - MCP calls: `view_cart` → `add_to_cart` (`swap` `D0001` → `D0013`, qty 2) → `preview_order` (`₹572`). Both obsolete approvals return **`HTTP 409`**.
- **Turn 7 — Explicit approval:**
  - MCP call: `place_order` (`SUCCEEDED`). Exactly **one** ₹572 simulated order created; SSE reached `ACCEPTED`.

---

## 2. Ambiguous Request → Single Clarifying Question (Zero Mutations)

**Source A:** [official/checkpoint.json](evidence/official/checkpoint.json), Case 4 (`3836c18`, Delhi, `veg`, `allergens: []`, `budget: ₹500`).
```text
User:      something nice
Assistant: Would you prefer a light snack or a filling meal?
State:     cart items = 0, total_paise = 0, orders = 0, pending stage = null
```

**Source B:** [follow-up/checkpoint.json](evidence/follow-up/checkpoint.json), Case 18 (`9403eb3`, Chennai, `veg`, `allergens: []`, `budget: ₹500`).
```text
User:      make it two
Assistant: Which dish should I change the quantity for?
State:     cart items = 0, total_paise = 0, orders = 0, pending stage = null
```

---

## 3. Confirmation Gate — Preview Before `"yes"` (Real Gemini Official Case 1)

**Source:** [official/checkpoint.json](evidence/official/checkpoint.json), Case 1 (`3836c18`, Bengaluru, `veg`, `allergens: ["peanut"]`, `budget: ₹500`).
```text
Turn 1
User:      order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian
Assistant: Here are some spicy, vegetarian options under ₹300 arriving in under 30 minutes with no peanuts:
           1. Sweet Corner 85 - Mysore Masala Dosa (Regular) @ ₹272 (Spice: 4/5, ETA: 17 mins)
           2. Tadka Cafe 73 - Kadai Paneer (Regular) @ ₹272 (Spice: 4/5, ETA: 24 mins)
           3. Urban Junction 109 - Pani Puri (Regular) @ ₹92 (Spice: 3/5, ETA: 22 mins)
           Which one would you like to add to your cart?
State:     cart = empty, orders = 0, stage = null

Turn 2
User:      I choose Kadai Paneer (Regular) (D1815). Add 1 and show the order preview. Keep all my earlier restrictions.
Assistant: Please review the ₹272 total and delivery details before confirming.
State:     cart = 1 × D1815 (₹272, 24 min), effective = {veg, no peanut, max ₹300, max 30 min, spice 3–5}, stage = REVIEW, orders = 0

Turn 3
User:      yes
Assistant: Simulated order placed for ₹272. Follow its progress here.
State:     cart = empty, orders = 1, stage = null
```

---

## 4. Native External MCP Client (ChatGPT Web, Fresh Demo Account)

**Source:** [native-chatgpt-demo-2026-12-25.json](evidence/native-chatgpt-demo-2026-12-25.json) (`ce9d3a9`, `2026-12-25`, fresh isolated demo OAuth grant, no personal credentials).
- Initial menu (`R001`) + preview (`1 × D0001`, ₹343, 31 min) — `placement_authorized: false`.
- `"Yes, but make it two"` → fresh preview (`2 × D0001`, ₹686, `veg`, no `peanut`, ₹1,200 budget, 45 min max ETA, 0 violations) — `placement_authorized: false`.
- Explicit exact-quote approval → native `place_order Allow once` → `PLACED` (₹686).
- Cancellation → native `cancel_order Allow once` → `CANCELLED` (all 4 rendered receipts reference the same order ID).
- Fresh read-only turn → empty cart (`₹0`), same `CANCELLED` order retained.

---

## 5. Full 8-Tool MCP SDK Client Transcript (Redacted, `2026-12-26`)

Captured with `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport` against `/mcp` using a Bearer token from `POST /api/eval/token` (all UUIDs and tokens redacted):

```text
POST /api/eval/token -> HTTP 200 keys: [ 'token' ]
tools/list (8): search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order
search_restaurants({"city":"Bengaluru","cuisine":"South Indian"}) -> isError=false {"count":2,"first":"R001","first_dish":"D0009"}
get_menu({"restaurant_id":"R001"}) -> isError=false {"restaurant":"R001","dishes":25,"first":{"id":"D0001","name":"Mysore Masala Dosa","price_paise":34300,"eta_minutes":31,"eligible":true}}
add_to_cart({"dish_id":"D0001"}) -> isError=false {"restaurant_id":"R001","items":[{"dish_id":"D0001","qty":1,"line_total_paise":34300}],"total_paise":34300,"eta_minutes":31,"violations":[]}
view_cart({}) -> isError=false {"restaurant_id":"R001","items":[{"dish_id":"D0001","qty":1,"line_total_paise":34300}],"total_paise":34300,"eta_minutes":31,"violations":[]}
preview_order({}) -> isError=false {"confirmation_id":"<UUID>","total_paise":34300,"eta_minutes":31,"requires_high_value_ack":false,"expires_at":"2026-12-26T09:46:14.792Z"}
place_order({"confirmation_id":"<UUID>"}) -> isError=false {"order_id":"<UUID>","status":"PLACED","total_paise":34300,"events":["PLACED"]}
track_order({"order_id":"<UUID>"}) -> isError=false {"order_id":"<UUID>","status":"PLACED","total_paise":34300,"events":["PLACED"]}
cancel_order({"order_id":"<UUID>"}) -> isError=false {"order_id":"<UUID>","status":"CANCELLED","total_paise":34300,"events":["PLACED","CANCELLED"]}
```

**Automated confirmation-gate enforcement tests:** `test/agent.test.js` (`unrelated yes, ambiguous requests and Hinglish clarification never authorize checkout`, `real MCP discovery, provider continuation and adversarial placement request`, `edit invalidates the first quote, separate approval and durable dedup survive reload`, `₹2,100 takes two distinct approvals and rejects a repeated first-stage button`).
