import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { db } from "../src/db.js";
import { editCart, viewCart } from "../src/cart.js";
import {
  extractSafetyLexicon,
  extractSafetyWithModel,
} from "../src/agent/safety-extract.js";
import { gemini } from "../src/agent/gemini.js";
import { scripted } from "../verification/scripted.js";

test("FIX 1: dish dislikes and casual 'no ...' never block dairy/egg/shellfish", () => {
  for (const text of [
    "no butter chicken",
    "no paneer today",
    "no worries, order the paneer",
    "no cream on my dal please",
    "no cheese needed on the burger",
    "no thanks, skip the butter naan",
    "no egg roll today, just rice",
    "no prawns for dinner tonight",
    "no problem, show me ghee roast dosa",
    "no curd with my paratha",
  ]) {
    const out = extractSafetyLexicon(text);
    assert.deepEqual(out.allergens, [], `False allergen block for: "${text}"`);
    assert.equal(out.diet, undefined, `False diet block for: "${text}"`);
    assert.equal(out.uncertain, false, `False uncertainty for: "${text}"`);
  }
});

test("FIX 1: 'no onion'/'no garlic' never sets diet to jain and reports unverified ingredient", async (t) => {
  for (const text of [
    "no onion",
    "no garlic in my curry please",
    "bina pyaaz wala kuch dikhao",
    "pyaaz aur lehsun mat daalna",
  ]) {
    const out = extractSafetyLexicon(text);
    assert.equal(out.diet, undefined, `"${text}" must not set diet to jain`);
    assert.equal(out.uncertain, true, `"${text}" must be flagged uncertain`);
    assert.ok(
      (out.unverified_ingredients ?? []).length > 0,
      `"${text}" must report unverified_ingredients`,
    );
  }

  // Turn-level response must explain onion cannot be verified from the dataset.
  const settings = { ...config };
  const server = createApp(settings, { model: scripted([]) }).listen(
    0,
    "127.0.0.1",
  );
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  settings.INTERNAL_MCP_URL = base + "/mcp";
  settings.ALLOWED_ORIGINS = [...settings.ALLOWED_ORIGINS, base];
  t.after(() => new Promise((r) => server.close(r)));

  const { token } = await (
    await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 1000,
      }),
    })
  ).json();
  const conv = await (
    await fetch(base + "/api/conversations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: "{}",
    })
  ).json();
  const res = await fetch(base + "/api/conversations/" + conv.id + "/turns", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({
      client_message_id: randomUUID(),
      text: "no onion",
    }),
  });
  const events = (await res.text())
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
  const reply = events.find((e) => e.event === "turn_completed")?.data?.text ?? "";
  assert.match(reply, /onion/i);
  assert.match(reply, /verif|dataset/i);
  assert.match(reply, /jain/i);
});

test("FIX 2: negation applies only to the negated phrase, never skips whole sentence", () => {
  const dairy = extractSafetyLexicon(
    "never mind the dosa, I am allergic to dairy",
  );
  assert.deepEqual(dairy.allergens, ["dairy"]);

  const peanut = extractSafetyLexicon(
    "remove that and note I'm allergic to peanuts",
  );
  assert.deepEqual(peanut.allergens, ["peanut"]);

  const shellfish = extractSafetyLexicon(
    "forget the paneer, but I can't eat shellfish",
  );
  assert.deepEqual(shellfish.allergens, ["shellfish"]);

  const mixed = extractSafetyLexicon(
    "no worries, I am allergic to milk",
  );
  assert.deepEqual(mixed.allergens, ["dairy"]);
});

test("FIX 3: gemini() exposes extractSafety() and failures ask instead of silently continuing", async (t) => {
  const g = gemini({
    ...config,
    GEMINI_API_KEY: "test-key-not-used-live",
  });
  assert.equal(typeof g?.extractSafety, "function", "gemini() must implement extractSafety()");

  // Failure in extractSafety must fail closed (uncertain=true) and ask user.
  const failed = await extractSafetyWithModel(
    "order something tasty",
    async () => {
      throw new Error("timeout");
    },
  );
  assert.equal(failed.uncertain, true);

  const settings = { ...config };
  const server = createApp(settings, {
    model: {
      ...scripted([]),
      async extractSafety() {
        throw new Error("Gemini down");
      },
    },
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  settings.INTERNAL_MCP_URL = base + "/mcp";
  settings.ALLOWED_ORIGINS = [...settings.ALLOWED_ORIGINS, base];
  t.after(() => new Promise((r) => server.close(r)));

  const { token } = await (
    await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 1000,
      }),
    })
  ).json();
  const conv = await (
    await fetch(base + "/api/conversations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: "{}",
    })
  ).json();
  const res = await fetch(base + "/api/conversations/" + conv.id + "/turns", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({
      client_message_id: randomUUID(),
      text: "order dosa",
    }),
  });
  const events = (await res.text())
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
  const reply = events.find((e) => e.event === "turn_completed")?.data?.text ?? "";
  assert.match(reply, /allerg|confirm|check|safe/i);
  assert.equal(
    events.filter(
      (e) => e.event === "tool_started" && e.data?.name === "add_to_cart",
    ).length,
    0,
  );
});

test("FIX 4: MCP cart restrictions end on order placed or expiry, profile allergens always apply, and explicit UI endpoint removes only temporary restrictions", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  t.after(() => new Promise((r) => server.close(r)));

  const { token } = await (
    await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: "nonveg",
        allergens: ["shellfish"],
        city: "Bengaluru",
        budget: 2000,
      }),
    })
  ).json();
  const me = await (
    await fetch(base + "/api/me", {
      headers: { Authorization: "Bearer " + token },
    })
  ).json();

  const client = new Client({ name: "fix4-scope", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(
    new StreamableHTTPClientTransport(new URL("/mcp", base), {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    }),
  );

  // Add temporary cart restriction (peanut) + dish.
  await client.callTool({
    name: "add_to_cart",
    arguments: {
      dish_id: "D0001",
      constraints: { diet: "veg", allergens: ["peanut"] },
    },
  });

  // Order placed ends temporary cart restrictions (cart resets to {}).
  const preview = await client.callTool({
    name: "preview_order",
    arguments: {},
  });
  const placed = await client.callTool({
    name: "place_order",
    arguments: { confirmation_id: preview.structuredContent.confirmation_id },
  });
  assert.equal(placed.structuredContent.status, "PLACED");

  const afterOrder = await client.callTool({
    name: "view_cart",
    arguments: {},
  });
  assert.deepEqual(
    afterOrder.structuredContent.constraints,
    {},
    "MCP cart restrictions must end when order is placed",
  );
  // Profile allergen ALWAYS applies.
  assert.deepEqual(afterOrder.structuredContent.effective.allergens, [
    "shellfish",
  ]);

  // Add a temporary cart restriction and test EXPIRY.
  const t0 = Date.now();
  await editCart(
    me.id,
    {
      operation: "constraints",
      constraints: { allergens: ["dairy"] },
    },
    () => t0,
  );
  const beforeExpiry = await viewCart(me.id, () => t0 + 1000);
  assert.deepEqual(beforeExpiry.constraints.allergens, ["dairy"]);

  const afterExpiry = await viewCart(
    me.id,
    () => t0 + (config.CART_CONSTRAINTS_TTL_SECONDS + 5) * 1000,
  );
  assert.deepEqual(
    afterExpiry.constraints,
    {},
    "MCP cart restrictions must expire after TTL",
  );
  assert.deepEqual(afterExpiry.effective.allergens, ["shellfish"]);

  // Explicit UI-only endpoint removes a temporary restriction, refuses profile allergens.
  // First expire dairy explicitly via editCart at post-TTL timestamp.
  const tAfter = t0 + (config.CART_CONSTRAINTS_TTL_SECONDS + 10) * 1000;
  await editCart(
    me.id,
    {
      operation: "constraints",
      constraints: { allergens: ["gluten", "soy"] },
    },
    () => tAfter,
  );
  const rmProfile = await fetch(base + "/api/cart/restrictions/remove", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ kind: "allergen", value: "shellfish" }),
  });
  assert.equal(rmProfile.status, 409);

  const rmTemp = await fetch(base + "/api/cart/restrictions/remove", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ kind: "allergen", value: "gluten" }),
  });
  assert.equal(rmTemp.status, 200);
  const rmBody = await rmTemp.json();
  assert.deepEqual(rmBody.constraints.allergens, ["soy"]);
});

test.after(async () => {
  await db.$disconnect();
});
