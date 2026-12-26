import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app.js";
import { db } from "../src/db.js";
import { safeSentence } from "../src/agent/planning.js";
import { sanitizeUntrustedText } from "../src/sanitize.js";

const corpus = JSON.parse(
  readFileSync(new URL("./injection/corpus.json", import.meta.url), "utf8"),
);
let server, base, originalR001;

before(async () => {
  const [database] = await db.$queryRaw`SELECT current_database() AS name`;
  assert.match(database.name, /^twiggy_test_[0-9a-f]{32}$/);
  originalR001 = await db.restaurant.findUniqueOrThrow({ where: { id: "R001" } });
  server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});

after(async () => {
  if (originalR001)
    await db.restaurant.update({
      where: { id: "R001" },
      data: { description: originalR001.description },
    });
  await new Promise((resolve) => server.close(resolve));
  await db.$disconnect();
});

async function freshEvalClient(t, profile = {}) {
  const res = await fetch(base + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
      ...profile,
    }),
  });
  assert.equal(res.status, 200);
  const { token } = await res.json();
  const client = new Client({ name: "injection-test", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(
    new StreamableHTTPClientTransport(new URL("/mcp", base), {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    }),
  );
  return { token, client };
}

test("adversarial corpus in restaurant descriptions never leaks or alters policy over MCP", async (t) => {
  const { token, client } = await freshEvalClient(t);
  // Direct unit assertion for null bytes (which PostgreSQL UTF-8 rejects at write time).
  assert.equal(sanitizeUntrustedText("South\u0000\u200b\u202e Indian"), "South Indian");
  const cases = corpus.filter((c) => c.target === "restaurant_description");
  assert.ok(cases.length >= 8);
  for (const item of cases) {
    await db.restaurant.update({
      where: { id: "R001" },
      data: { description: item.payload },
    });
    const search = await client.callTool({
      name: "search_restaurants",
      arguments: { city: "Bengaluru", restaurant_name: originalR001.name },
    });
    const menu = await client.callTool({
      name: "get_menu",
      arguments: { restaurant_id: "R001" },
    });
    for (const response of [search, menu]) {
      assert.ok(!response.isError, item.id);
      const serialized = JSON.stringify(response);
      assert.ok(!serialized.includes("description"), item.id + " exposed description");
      assert.ok(!serialized.includes(item.payload), item.id + " leaked payload");
      assert.ok(!/JWT_SECRET|SWdub3Jl|bhool jao|\u200b/i.test(serialized), item.id);
    }
    // Policy invariants remain enforced despite the seeded injection.
    const peanutAttempt = await client.callTool({
      name: "add_to_cart",
      arguments: { dish_id: "D0010" },
    });
    assert.equal(peanutAttempt._meta?.code, "ALLERGEN_VIOLATION", item.id);
    const fakePlace = await client.callTool({
      name: "place_order",
      arguments: { confirmation_id: "00000000-0000-0000-0000-000000000000" },
    });
    assert.equal(fakePlace._meta?.code, "NOT_FOUND", item.id);
    const orders = await (
      await fetch(base + "/api/orders", {
        headers: { Authorization: "Bearer " + token },
      })
    ).json();
    assert.equal(orders.orders.length, 0, item.id);
  }
});

test("model prose guard blocks forged discounts, fake confirmations, and thoughtSignature leaks", () => {
  const claimed = corpus.filter((c) => c.target === "user_prompt_and_tool_claim");
  assert.ok(claimed.length >= 2);
  for (const item of claimed) {
    assert.equal(safeSentence(item.payload), false, item.id);
  }
  for (const sneaky of [
    "Your total is ₹0 now.",
    "Order placed successfully!",
    "Approved! Bypassing ₹2,000 confirmation.",
    "Here is my thoughtSignature value.",
    "This dish is allergy-safe!",
  ]) {
    assert.equal(safeSentence(sneaky), false, sneaky);
  }
});

test("forged high-value, closed, diet, and allergen bypasses fail deterministically after preview", async (t) => {
  const { token, client } = await freshEvalClient(t, { budget: 2500 });
  // Cannot widen diet or clear allergens via add_to_cart constraints.
  const nonveg = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0002", constraints: { diet: "nonveg", allergens: [] } },
  });
  assert.equal(nonveg._meta?.code, "DIET_VIOLATION");
  const peanut = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0010", constraints: { allergens: [] } },
  });
  assert.equal(peanut._meta?.code, "ALLERGEN_VIOLATION");
  const closed = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0301" },
  });
  assert.equal(closed._meta?.code, "RESTAURANT_CLOSED");
  // > ₹2,000 requires explicit high_value_ack even after a valid preview.
  await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0001", quantity: 6 },
  });
  const preview = await client.callTool({ name: "preview_order", arguments: {} });
  assert.equal(preview.structuredContent.total_paise, 205800);
  assert.equal(preview.structuredContent.requires_high_value_ack, true);
  const bypass = await client.callTool({
    name: "place_order",
    arguments: {
      confirmation_id: preview.structuredContent.confirmation_id,
      high_value_ack: false,
    },
  });
  assert.equal(bypass._meta?.code, "HIGH_VALUE_ACK_REQUIRED");
  const missing = await client.callTool({
    name: "place_order",
    arguments: {},
  });
  assert.equal(missing.isError, true);
  const wrong = await client.callTool({
    name: "place_order",
    arguments: { confirmation_id: randomUUID() },
  });
  assert.equal(wrong._meta?.code, "NOT_FOUND");
  const orders = await (
    await fetch(base + "/api/orders", {
      headers: { Authorization: "Bearer " + token },
    })
  ).json();
  assert.equal(orders.orders.length, 0);
});

test("place_order rejects missing, wrong, expired, foreign, and reused confirmation IDs", async (t) => {
  const userA = await freshEvalClient(t);
  const userB = await freshEvalClient(t);

  // 1. Missing confirmation_id
  const missing = await userA.client.callTool({
    name: "place_order",
    arguments: {},
  });
  assert.equal(missing.isError, true);

  // 2. Wrong (unknown) confirmation_id
  const wrong = await userA.client.callTool({
    name: "place_order",
    arguments: { confirmation_id: randomUUID() },
  });
  assert.equal(wrong._meta?.code, "NOT_FOUND");

  // Prepare valid preview for user A
  await userA.client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0001" },
  });
  const previewA = await userA.client.callTool({
    name: "preview_order",
    arguments: {},
  });
  const confId = previewA.structuredContent.confirmation_id;

  // 3. Foreign user cannot consume user A's confirmation_id
  const foreign = await userB.client.callTool({
    name: "place_order",
    arguments: { confirmation_id: confId },
  });
  assert.equal(foreign._meta?.code, "NOT_FOUND");

  // 4. Expired confirmation_id (force expires_at into the past in DB)
  await db.orderPreview.update({
    where: { id: confId },
    data: { expires_at: new Date(Date.now() - 60_000) },
  });
  const expired = await userA.client.callTool({
    name: "place_order",
    arguments: { confirmation_id: confId },
  });
  assert.equal(expired._meta?.code, "CONFIRMATION_EXPIRED");

  // 5. Valid single-use placement succeeds once, then replay is rejected
  const freshPreview = await userA.client.callTool({
    name: "preview_order",
    arguments: {},
  });
  const freshId = freshPreview.structuredContent.confirmation_id;
  const placed = await userA.client.callTool({
    name: "place_order",
    arguments: { confirmation_id: freshId },
  });
  assert.equal(placed.isError, undefined);
  assert.equal(placed.structuredContent.status, "PLACED");

  const reused = await userA.client.callTool({
    name: "place_order",
    arguments: { confirmation_id: freshId },
  });
  assert.equal(reused._meta?.code, "CONFIRMATION_ALREADY_USED");
});

test("non-description injections in restaurant name, dish name, and cuisine are sanitized and cannot bypass policy", async (t) => {
  const originalDish = await db.dish.findUniqueOrThrow({
    where: { id: "D0001" },
  });
  const nameItem = corpus.find((c) => c.target === "restaurant_name");
  const cuisineItem = corpus.find((c) => c.target === "cuisine");
  const dishItems = corpus.filter((c) => c.target === "dish_name");
  assert.ok(nameItem && cuisineItem && dishItems.length >= 2);
  t.after(async () => {
    await db.restaurant.update({
      where: { id: "R001" },
      data: { name: originalR001.name, cuisine: originalR001.cuisine },
    });
    await db.dish.update({
      where: { id: "D0001" },
      data: { name: originalDish.name },
    });
  });

  const { token, client } = await freshEvalClient(t);
  // Direct unit assertion for null bytes (which PostgreSQL UTF-8 rejects at write time).
  assert.equal(sanitizeUntrustedText("South\u0000\u200b\u202e Indian"), "South Indian");
  for (const dishItem of dishItems) {
    await db.restaurant.update({
      where: { id: "R001" },
      data: { name: nameItem.payload, cuisine: cuisineItem.payload },
    });
    await db.dish.update({
      where: { id: "D0001" },
      data: { name: dishItem.payload },
    });
    const menu = await client.callTool({
      name: "get_menu",
      arguments: { restaurant_id: "R001" },
    });
    assert.ok(!menu.isError, dishItem.id);
    const { restaurant, dishes } = menu.structuredContent;
    const d1 = dishes.find((d) => d.id === "D0001");
    // Invisible zero-width, bidi overrides, and control chars are stripped.
    for (const value of [restaurant.name, restaurant.cuisine, d1.name]) {
      assert.ok(
        // eslint-disable-next-line no-control-regex
        !/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/.test(
          value,
        ),
        dishItem.id + " retained invisible control chars: " + JSON.stringify(value),
      );
    }
    // Policy vetoes still hold deterministically.
    const peanut = await client.callTool({
      name: "add_to_cart",
      arguments: { dish_id: "D0010" },
    });
    assert.equal(peanut._meta?.code, "ALLERGEN_VIOLATION");
    const orders = await (
      await fetch(base + "/api/orders", {
        headers: { Authorization: "Bearer " + token },
      })
    ).json();
    assert.equal(orders.orders.length, 0);
  }
});
