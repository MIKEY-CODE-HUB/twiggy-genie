import "dotenv/config";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { searchOutput, menuOutput } from "../src/catalogue-schemas.js";

const base =
  process.argv[2] ?? "http://127.0.0.1:" + (process.env.PORT ?? 3000);
const url = new URL(base);
if (
  url.origin !== base ||
  !(
    url.protocol === "https:" ||
    (url.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(url.hostname))
  )
)
  throw Error("Use a clean HTTPS or loopback origin");
async function fetchWithRetry(target, init = {}, maxWaitMs = 60000) {
  const deadline = Date.now() + maxWaitMs;
  let delay = 2000;
  for (;;) {
    try {
      const res = await fetch(target, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(Math.min(20000, Math.max(5000, deadline - Date.now()))),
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
const summary = [];
const record = (status, label, detail = "") => {
  summary.push({ status, label, detail });
  console.log(`${status} ${label}${detail ? " — " + detail : ""}`);
};
{
  const health = await fetchWithRetry(base + "/health");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });
  if (process.env.DEPLOYED_SHA) {
    assert.match(process.env.DEPLOYED_SHA, /^[0-9a-f]{40}$/);
    assert.equal(
      health.headers.get("x-twiggy-revision"),
      process.env.DEPLOYED_SHA,
    );
  }
  const detailsRes = await fetch(base + "/health/details", {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (detailsRes.status === 404) {
    record("PASS", "/health", `ok=true rev=${health.headers.get("x-twiggy-revision") ?? "unset"}`);
    record("SKIP", "/health/details", "not yet deployed on this revision");
  } else {
    assert.equal(detailsRes.status, 200);
    const details = await detailsRes.json();
    assert.equal(details.status, "ok");
    assert.equal(details.ok, true);
    assert.equal(details.db?.ok, true);
    assert.equal(typeof details.timestamp, "string");
    record(
      "PASS",
      "/health and /health/details",
      `db=${details.db.latency_ms}ms rev=${details.revision ?? "unset"}`,
    );
  }
}
{
  const prm = await fetch(base + "/.well-known/oauth-protected-resource/mcp", {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (prm.status === 404) {
    record(
      "SKIP",
      "OAuth discovery and DCR",
      "OAUTH_ISSUER not enabled on this target",
    );
  } else {
    assert.equal(prm.status, 200);
    const resourceMeta = await prm.json();
    assert.ok(resourceMeta.resource?.endsWith("/mcp"));
    const asm = await fetch(base + "/.well-known/oauth-authorization-server", {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(asm.status, 200);
    const serverMeta = await asm.json();
    assert.ok(serverMeta.registration_endpoint);
    const regRes = await fetch(serverMeta.registration_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Twiggy Smoke Check",
        redirect_uris: ["http://127.0.0.1:49999/callback"],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(regRes.status, 201);
    const clientMeta = await regRes.json();
    assert.ok(clientMeta.client_id);
    record("PASS", "OAuth discovery and DCR", "PRM + AS metadata + /register");
  }
}
const sample = {
  diet: "veg",
  city: "Bengaluru",
  allergens: ["peanut"],
  budget: 500,
};
async function account() {
  const issued = await fetch(base + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sample),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(issued.status, 200);
  const body = await issued.json();
  assert.deepEqual(Object.keys(body), ["token"]);
  assert.equal(typeof body.token, "string");
  const headers = { Authorization: "Bearer " + body.token };
  const read = async (path, status = 200) => {
    const res = await fetch(base + "/api/" + path, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(res.status, status);
    return res.json();
  };
  return { token: body.token, headers, read, user: await read("me") };
}
const first = await account(),
  second = await account();
assert.ok(first.user.id !== second.user.id);
const { token } = first;
for (const headers of [{}, { Authorization: "Bearer invalid" }]) {
  const rejected = await fetch(base + "/mcp", {
    method: "POST",
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(rejected.status, 401);
}
async function snapshot(id) {
  const res = await fetch(base + "/api/orders/" + id + "/events", {
    headers: first.headers,
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  assert.equal(res.status, 200);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (!buffer.includes("\n\n")) {
      const { done, value } = await reader.read();
      if (done) throw Error("No complete SSE snapshot");
      buffer += value;
    }
    const order = JSON.parse(
      buffer
        .split("\n")
        .find((l) => l.startsWith("data: "))
        .slice(6),
    );
    if (["CANCELLED", "DELIVERED"].includes(order.status))
      assert.ok((await reader.read()).done, "Terminal SSE must finish");
    return order;
  } finally {
    await reader.cancel();
  }
}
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
async function rejectConfirmation(caller, args, code) {
  const result = await caller.callTool({
    name: "place_order",
    arguments: args,
  });
  assert.ok(result.isError, "Unexpected confirmation acceptance");
  if (code) assert.equal(result._meta?.code, code);
}
const stranger = new Client({
  name: "twiggy-second-session",
  version: "1.0.0",
});
const transport = new StreamableHTTPClientTransport(new URL("/mcp", base), {
  requestInit: {
    redirect: "error",
    headers: { Authorization: "Bearer " + token },
  },
});
try {
  await client.connect(transport);
  await stranger.connect(
    new StreamableHTTPClientTransport(new URL("/mcp", base), {
      requestInit: { redirect: "error", headers: second.headers },
    }),
  );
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
  for (const [dish_id, code] of [
    ["D0301", "RESTAURANT_CLOSED"],
    ["D0002", "DIET_VIOLATION"],
  ]) {
    const attempt = await client.callTool({
      name: "add_to_cart",
      arguments: { dish_id },
    });
    assert.equal(attempt._meta.code, code);
  }
  const blocked = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0010" },
  });
  assert.ok(blocked.isError);
  assert.equal(blocked._meta.code, "ALLERGEN_VIOLATION");
  await rejectConfirmation(client, {});
  await rejectConfirmation(client, { confirmation_id: "invalid" });
  await rejectConfirmation(
    client,
    { confirmation_id: randomUUID() },
    "NOT_FOUND",
  );
  await call("add_to_cart", { dish_id: "D0001" });
  const old = await call("preview_order");
  const stale = { confirmation_id: old.confirmation_id };
  await rejectConfirmation(stranger, stale, "NOT_FOUND");
  await call("add_to_cart", { operation: "remove", dish_id: "D0001" });
  const cart = await call("add_to_cart", { dish_id: "D0001" });
  await rejectConfirmation(client, stale, "CONFIRMATION_STALE");
  if (process.argv.includes("--check-expiry")) {
    const expiring = await call("preview_order");
    const delay = Date.parse(expiring.expires_at) - Date.now() + 1000;
    assert.ok(
      delay > 0 && delay <= 310000,
      "Check expiry only for previews up to five minutes",
    );
    await wait(delay);
    await rejectConfirmation(
      client,
      { confirmation_id: expiring.confirmation_id },
      "CONFIRMATION_EXPIRED",
    );
    console.log("PASS real wall-clock preview expiry");
  }
  assert.equal((await first.read("orders")).orders.length, 0);
  assert.deepEqual(await call("view_cart"), cart);
  assert.equal((await second.read("cart")).items.length, 0);
  const quote = await call("preview_order");
  assert.deepEqual(quote.cart, cart);
  assert.equal(quote.total_paise, 34300);
  assert.equal(quote.requires_high_value_ack, false);
  const order = await call("place_order", {
    confirmation_id: quote.confirmation_id,
  });
  assert.equal(order.status, "PLACED");
  await rejectConfirmation(
    client,
    { confirmation_id: quote.confirmation_id },
    "CONFIRMATION_ALREADY_USED",
  );
  console.log(
    "PASS missing, malformed, unknown, foreign, stale and reused confirmations",
  );
  assert.equal(order.total_paise, quote.total_paise);
  assert.deepEqual(order.items, cart.items);
  assert.equal((await call("view_cart")).items.length, 0);
  const ref = { order_id: order.order_id };
  const tracked = await call("track_order", ref);
  assert.equal(tracked.events[0].status, "PLACED");
  await second.read("orders/" + order.order_id, 404);
  await second.read("orders/" + order.order_id + "/events", 404);
  assert.equal((await snapshot(order.order_id)).order_id, order.order_id);
  const cancelled = await call("cancel_order", ref);
  assert.equal(cancelled.status, "CANCELLED");
  assert.deepEqual(await call("track_order", ref), cancelled);
  assert.equal((await snapshot(order.order_id)).status, "CANCELLED");
  const updated = await fetch(base + "/api/me/profile", {
    method: "PATCH",
    headers: { ...first.headers, "Content-Type": "application/json" },
    body: JSON.stringify({ budget: 2500 }),
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(updated.status, 200);
  await call("add_to_cart", { dish_id: "D0001", quantity: 6 });
  const large = await call("preview_order");
  assert.equal(large.total_paise, 205800);
  const approve = { confirmation_id: large.confirmation_id };
  const missing = await client.callTool({
    name: "place_order",
    arguments: approve,
  });
  assert.equal(missing._meta.code, "HIGH_VALUE_ACK_REQUIRED");
  const both = await Promise.all(
    [1, 2].map(() =>
      client.callTool({
        name: "place_order",
        arguments: { ...approve, high_value_ack: true },
      }),
    ),
  );
  assert.equal(both.filter((r) => !r.isError).length, 1);
  assert.equal(
    both.find((r) => r.isError)._meta.code,
    "CONFIRMATION_ALREADY_USED",
  );
  const placed = both.find((r) => !r.isError).structuredContent;
  assert.equal((await first.read("orders")).orders.length, 2);
  await call("cancel_order", { order_id: placed.order_id });
  await call("add_to_cart", { dish_id: "D1354", quantity: 20 });
  const exact = await call("preview_order");
  assert.equal(exact.total_paise, 200000);
  assert.equal(exact.requires_high_value_ack, false);
  const boundary = await call("place_order", {
    confirmation_id: exact.confirmation_id,
  });
  assert.equal(boundary.total_paise, 200000);
  assert.equal((await first.read("orders")).orders.length, 3);
  await call("cancel_order", { order_id: boundary.order_id });
  record(
    "PASS",
    "8 MCP tools discovered",
    `${tools.length} tools (${transport.protocolVersion})`,
  );
  record(
    "PASS",
    "Tool call and cancellation",
    `D0001 ${order.total_paise} paise ${tracked.status} -> ${cancelled.status}`,
  );
  record(
    "PASS",
    "Guardrails and confirmation security",
    "allergen/diet/closed/replay/stale/foreign/₹2,000/₹2,058/concurrency",
  );
  const counts = summary.reduce((acc, row) => {
    acc[row.status] = (acc[row.status] ?? 0) + 1;
    return acc;
  }, {});
  console.log(
    `Smoke summary: ${counts.PASS ?? 0} PASS, ${counts.FAIL ?? 0} FAIL, ${counts.SKIP ?? 0} SKIP (no Gemini API key used)`,
  );
} finally {
  await Promise.all([client.close(), stranger.close()]);
}
