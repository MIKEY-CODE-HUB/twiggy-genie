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
const transport = new StreamableHTTPClientTransport(new URL("/mcp", base), {
  requestInit: { headers: { Authorization: "Bearer " + token } },
});
try {
  await client.connect(transport);
  assert.ok(transport.protocolVersion, "Expected a negotiated MCP version");
  assert.equal(client.getServerVersion().name, "twiggy-genie");
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    "get_menu",
    "search_restaurants",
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
} finally {
  await client.close();
}
