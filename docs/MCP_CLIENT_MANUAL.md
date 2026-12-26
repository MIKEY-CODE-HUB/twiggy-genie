# Manual GUI MCP Client Verification Steps

The automated live Streamable HTTP MCP transcript is saved at [docs/evidence/mcp_inspector_live.txt](evidence/mcp_inspector_live.txt), and native ChatGPT web demo acceptance is recorded at [docs/evidence/native-chatgpt-demo-2026-12-25.json](evidence/native-chatgpt-demo-2026-12-25.json).

Use these 5 steps if you also want a **Claude Desktop / MCP Inspector GUI** screenshot:

1. **Generate a fresh Bearer token** (do not share or commit it):
   ```sh
   curl -fsS -X POST https://twiggy-genie-6ibw.onrender.com/api/eval/token \
     -H 'Content-Type: application/json' \
     -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
   ```
2. **Launch MCP Inspector GUI:**
   ```sh
   npx @modelcontextprotocol/inspector
   ```
3. **Connect:** Set Transport to **Streamable HTTP**, URL to `https://twiggy-genie-6ibw.onrender.com/mcp`, and add header `Authorization: Bearer <token>` (or choose **OAuth** with automatic/dynamic registration).
4. **Verify all 8 tools:** Click **List Tools** (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`). Run `get_menu` with `{"restaurant_id":"R001"}` and verify `D0001` (`34300` paise, `31` min).
5. **Run a safe confirmation test & screenshot:** Call `add_to_cart` (`{"dish_id":"D0001"}`) → `preview_order` (`{}`) → `place_order` (`{}` first to confirm rejection!) → `place_order` (`{"confirmation_id":"<uuid>"}`) → `cancel_order`. Redact the Bearer token before saving any screenshot.
