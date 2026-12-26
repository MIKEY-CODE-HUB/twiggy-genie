import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.argv[2] ?? "https://twiggy-genie-6ibw.onrender.com";
const savePath = process.argv[3] ?? "docs/evidence/mcp_audit_latest.txt";
const lines = [];
const log = (line) => {
  lines.push(line);
  console.log(line);
};
const redact = (value) =>
  JSON.stringify(value).replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
    "<UUID>",
  );

async function fetchWithRetry(target, init = {}, maxWaitMs = 60000) {
  const deadline = Date.now() + maxWaitMs;
  let delay = 2000;
  for (;;) {
    try {
      const res = await fetch(target, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(
          Math.min(20000, Math.max(5000, deadline - Date.now())),
        ),
      });
      if (![502, 503, 504].includes(res.status) || Date.now() >= deadline)
        return res;
    } catch (error) {
      if (Date.now() >= deadline) throw error;
    }
    await wait(Math.min(delay, Math.max(500, deadline - Date.now())));
    delay = Math.min(delay * 1.5, 8000);
  }
}

async function issueUser() {
  const res = await fetchWithRetry(base + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: ["peanuts"],
      city: "Bengaluru",
      budget: 500,
    }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ["token"]);
  return body.token;
}

log(`MCP Compliance Audit · ${new Date().toISOString()}`);
log(`Target: ${base}/mcp`);

// 1. Missing / invalid Bearer -> 401
for (const [label, headers] of [
  ["missing bearer", {}],
  ["invalid bearer", { Authorization: "Bearer invalid-token" }],
]) {
  const res = await fetchWithRetry(base + "/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: "{}",
  });
  assert.equal(res.status, 401, label);
  log(`PASS auth check (${label}) -> HTTP ${res.status}`);
}

const tokenA = await issueUser();
const tokenB = await issueUser();
log("PASS POST /api/eval/token -> 2 isolated users (tokens redacted)");

const clientA = new Client({ name: "mcp-audit-a", version: "1.0.0" });
const clientB = new Client({ name: "mcp-audit-b", version: "1.0.0" });
const transportA = new StreamableHTTPClientTransport(new URL("/mcp", base), {
  requestInit: { headers: { Authorization: "Bearer " + tokenA } },
});
const transportB = new StreamableHTTPClientTransport(new URL("/mcp", base), {
  requestInit: { headers: { Authorization: "Bearer " + tokenB } },
});

try {
  await clientA.connect(transportA);
  await clientB.connect(transportB);
  assert.ok(transportA.protocolVersion);
  log(
    `PASS initialize -> protocolVersion=${transportA.protocolVersion} server=${JSON.stringify(clientA.getServerVersion())}`,
  );

  // 2. tools/list -> 8 tools with typed inputSchema & outputSchema
  const { tools } = await clientA.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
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
    assert.equal(tool.inputSchema?.type, "object", tool.name + " inputSchema");
    assert.equal(
      tool.outputSchema?.type,
      "object",
      tool.name + " outputSchema",
    );
  }
  log(`PASS tools/list (${tools.length} tools, typed JSON schemas): ${names.join(", ")}`);

  // 3. Full flow + confirmation-ID rejections
  const search = await clientA.callTool({
    name: "search_restaurants",
    arguments: { city: "Bengaluru", cuisine: "South Indian" },
  });
  assert.ok(!search.isError);
  log(`PASS search_restaurants -> count=${search.structuredContent.restaurants.length}`);

  const menu = await clientA.callTool({
    name: "get_menu",
    arguments: { restaurant_id: "R001" },
  });
  assert.ok(!menu.isError);
  log(`PASS get_menu(R001) -> dishes=${menu.structuredContent.dishes.length}`);

  const peanut = await clientA.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0010" },
  });
  assert.equal(peanut._meta?.code, "ALLERGEN_VIOLATION");
  log("PASS guardrail allergen block (D0010) -> ALLERGEN_VIOLATION");

  const add = await clientA.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0001" },
  });
  assert.ok(!add.isError);
  log(`PASS add_to_cart(D0001) -> total_paise=${add.structuredContent.total_paise}`);

  const cart = await clientA.callTool({ name: "view_cart", arguments: {} });
  assert.ok(!cart.isError);
  log(`PASS view_cart -> items=${cart.structuredContent.items.length}`);

  const preview = await clientA.callTool({
    name: "preview_order",
    arguments: {},
  });
  assert.ok(!preview.isError);
  const confId = preview.structuredContent.confirmation_id;
  log(`PASS preview_order -> confirmation_id=<UUID> total_paise=${preview.structuredContent.total_paise}`);

  const missing = await clientA.callTool({ name: "place_order", arguments: {} });
  assert.equal(missing.isError, true);
  log("PASS place_order(missing) -> rejected");

  const wrong = await clientA.callTool({
    name: "place_order",
    arguments: { confirmation_id: randomUUID() },
  });
  assert.equal(wrong._meta?.code, "NOT_FOUND");
  log("PASS place_order(wrong) -> NOT_FOUND");

  const foreign = await clientB.callTool({
    name: "place_order",
    arguments: { confirmation_id: confId },
  });
  assert.equal(foreign._meta?.code, "NOT_FOUND");
  log("PASS place_order(foreign user) -> NOT_FOUND");

  const order = await clientA.callTool({
    name: "place_order",
    arguments: { confirmation_id: confId },
  });
  assert.ok(!order.isError);
  const orderId = order.structuredContent.order_id;
  log(`PASS place_order(<UUID>) -> status=${order.structuredContent.status}`);

  const reused = await clientA.callTool({
    name: "place_order",
    arguments: { confirmation_id: confId },
  });
  assert.equal(reused._meta?.code, "CONFIRMATION_ALREADY_USED");
  log("PASS place_order(reused) -> CONFIRMATION_ALREADY_USED");

  const track = await clientA.callTool({
    name: "track_order",
    arguments: { order_id: orderId },
  });
  assert.ok(!track.isError);
  log(`PASS track_order(<UUID>) -> ${redact(track.structuredContent.events.map((e) => e.status))}`);

  const cancel = await clientA.callTool({
    name: "cancel_order",
    arguments: { order_id: orderId },
  });
  assert.equal(cancel.structuredContent.status, "CANCELLED");
  log(`PASS cancel_order(<UUID>) -> status=${cancel.structuredContent.status}`);

  log(
    "Audit summary: PASS (expired-ID rejection verified deterministically in test/injection.test.js and test/checkout.test.js; GUI click remains manual).",
  );
  writeFileSync(savePath, lines.join("\n") + "\n");
} finally {
  await Promise.all([clientA.close(), clientB.close()]);
}
