import "dotenv/config";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { searchOutput, menuOutput } from "../src/catalogue-schemas.js";

const base = "http://127.0.0.1:" + (process.env.PORT ?? 3000);
const issued = await fetch(base + "/api/eval/token", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
    budget: 500,
  }),
});
assert.equal(issued.status, 200, "Could not issue evaluation bearer");
const { token } = await issued.json();
assert.equal(typeof token, "string");

const client = new Client({ name: "twiggy-smoke", version: "1.0.0" });
async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, result.content[0]?.text);
  assert.deepEqual(
    JSON.parse(result.content[0].text),
    result.structuredContent,
  );
  return result.structuredContent;
}
const transport = new StreamableHTTPClientTransport(new URL("/mcp", base), {
  requestInit: { headers: { Authorization: "Bearer " + token } },
});
try {
  await client.connect(transport);
  assert.ok(transport.protocolVersion, "Expected a negotiated MCP version");
  assert.equal(client.getServerVersion().name, "twiggy-genie");
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    "add_to_cart",
    "cancel_order",
    "get_menu",
    "place_order",
    "preview_order",
    "search_restaurants",
    "track_order",
    "view_cart",
  ]);
  for (const tool of tools) {
    assert.ok(tool.inputSchema.properties);
    assert.ok(tool.outputSchema.properties);
  }
  console.log(
    "Negotiated MCP",
    transport.protocolVersion,
    "with",
    client.getServerVersion(),
    "Tools",
    tools.map((t) => t.name),
  );
  const search = await client.callTool({
    name: "search_restaurants",
    arguments: { city: "Bengaluru", cuisine: "South Indian" },
  });
  assert.ok(!search.isError, search.content[0]?.text);
  const { restaurants } = searchOutput.parse(search.structuredContent);
  assert.ok(restaurants.some((r) => r.id === "R001"));
  for (const r of restaurants) {
    assert.ok(r.is_open && r.matching_dish.eligible);
    assert.equal(r.matching_dish.veg_type, "veg");
    assert.ok(!r.matching_dish.allergens.includes("peanut"));
  }
  const result = await client.callTool({
    name: "get_menu",
    arguments: { restaurant_id: "R001" },
  });
  assert.ok(!result.isError, result.content[0]?.text);
  const { restaurant, dishes } = menuOutput.parse(result.structuredContent);
  assert.equal(restaurant.id, "R001");
  assert.equal(dishes.length, 25);
  assert.equal(dishes[0].id, "D0001");
  assert.equal(dishes[0].price_paise, 34300);
  assert.equal(dishes[0].eligible, true);
  assert.equal(dishes[1].eligible, false);
  console.log(
    "Passed:",
    restaurants.length,
    "restaurants, R001 menu",
    dishes.length,
    "dishes, D0001",
    dishes[0].price_paise,
    "paise,",
    dishes[0].eta_minutes,
    "minutes",
  );
  const blocked = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0010" },
  });
  assert.ok(blocked.isError);
  assert.equal(blocked._meta.code, "ALLERGEN_VIOLATION");
  const cart = await call("add_to_cart", { dish_id: "D0001" });
  assert.deepEqual(await call("view_cart"), cart);
  const quote = await call("preview_order");
  assert.deepEqual(quote.cart, cart);
  assert.equal(quote.total_paise, 34300);
  assert.equal(quote.requires_high_value_ack, false);
  const order = await call("place_order", {
    confirmation_id: quote.confirmation_id,
  });
  assert.equal(order.status, "PLACED");
  assert.equal(order.total_paise, quote.total_paise);
  assert.deepEqual(order.items, cart.items);
  assert.equal((await call("view_cart")).items.length, 0);
  const ref = { order_id: order.order_id };
  const tracked = await call("track_order", ref);
  assert.equal(tracked.events[0].status, "PLACED");
  const cancelled = await call("cancel_order", ref);
  assert.equal(cancelled.status, "CANCELLED");
  assert.deepEqual(await call("track_order", ref), cancelled);
  console.log(
    "All eight tools passed.",
    blocked._meta.code,
    "D0001",
    order.total_paise,
    "paise",
    order.order_id,
    tracked.status,
    "→",
    cancelled.status,
  );
} finally {
  await client.close();
}
