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
  shouldCallSafetyExtractor,
} from "../src/agent/safety-extract.js";
import { gemini } from "../src/agent/gemini.js";
import { scripted, fn } from "../verification/scripted.js";
import { ServiceError } from "../src/errors.js";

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

test("FIX 3: gemini() exposes extractSafety(); on 503 'get me a veg biryani' proceeds and 'cashews make my son react' asks", async (t) => {
  const g = gemini({
    ...config,
    GEMINI_API_KEY: "test-key-not-used-live",
  });
  assert.equal(typeof g?.extractSafety, "function", "gemini() must implement extractSafety()");

  // Failure without health/reaction cue proceeds with profile + lexicon.
  const noCue = await extractSafetyWithModel(
    "get me a veg biryani",
    async () => {
      throw new ServiceError(503, "unavailable", "GEMINI_UNAVAILABLE");
    },
  );
  assert.equal(noCue.uncertain, false);

  // Failure WITH health/reaction cue asks.
  const withCue = await extractSafetyWithModel(
    "cashews make my son react",
    async () => {
      throw new ServiceError(503, "unavailable", "GEMINI_UNAVAILABLE");
    },
  );
  assert.equal(withCue.uncertain, true);

  const settings = { ...config };
  const server = createApp(settings, {
    model: {
      ...scripted(
        fn("search_restaurants", { dish_name: "biryani" }),
        "Here are veg biryani options.",
      ),
      async extractSafety() {
        throw new ServiceError(503, "unavailable", "GEMINI_UNAVAILABLE");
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
  const send = async (text) => {
    const res = await fetch(base + "/api/conversations/" + conv.id + "/turns", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ client_message_id: randomUUID(), text }),
    });
    return (await res.text())
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
  };

  // "get me a veg biryani" proceeds despite 503.
  const biryaniEvents = await send("get me a veg biryani");
  const biryaniReply =
    biryaniEvents.find((e) => e.event === "turn_completed")?.data?.text ?? "";
  assert.doesNotMatch(biryaniReply, /declared allergens/i);
  assert.ok(
    biryaniEvents.some(
      (e) => e.event === "tool_started" && e.data?.name === "search_restaurants",
    ),
    "Expected search_restaurants to run for 'get me a veg biryani'",
  );

  // "cashews make my son react" asks despite 503.
  const reactEvents = await send("cashews make my son react");
  const reactReply =
    reactEvents.find((e) => e.event === "turn_completed")?.data?.text ?? "";
  assert.match(reactReply, /allerg|declared allergens/i);
  assert.equal(
    reactEvents.filter(
      (e) => e.event === "tool_started" && e.data?.name === "add_to_cart",
    ).length,
    0,
  );
});

test("skip extractSafety() for non-food, non-reaction messages", async () => {
  for (const text of ["yes", "make it two", "track my order"]) {
    assert.equal(shouldCallSafetyExtractor(text), false, text);
    let called = false;
    await extractSafetyWithModel(text, async () => {
      called = true;
      return {
        allergens: [],
        uncertain: false,
        unknown_terms: [],
        unverified_ingredients: [],
      };
    });
    assert.equal(called, false, `extractSafety must be skipped for "${text}"`);
  }
  assert.equal(shouldCallSafetyExtractor("cashews make my son react"), true);
  assert.equal(shouldCallSafetyExtractor("get me a veg biryani"), true);
});

test("'no paneer' and 'no prawn' act as conversation dish-ingredient exclusions separate from allergies", async (t) => {
  const np = extractSafetyLexicon("no paneer");
  assert.deepEqual(np.allergens, []);
  assert.deepEqual(np.excluded_terms, ["paneer"]);
  const nw = extractSafetyLexicon("no prawn");
  assert.deepEqual(nw.allergens, []);
  assert.deepEqual(nw.excluded_terms, ["prawn"]);

  const settings = { ...config };
  const server = createApp(settings, {
    model: scripted(
      fn("get_menu", { restaurant_id: "R025", eligible_only: true }),
      fn("add_to_cart", { dish_id: "D0601" }),
      "Blocked.",
      fn("get_menu", { restaurant_id: "R025", eligible_only: true }),
      fn("add_to_cart", { dish_id: "D0603" }),
      "Added.",
      fn("get_menu", { restaurant_id: "R025", eligible_only: true }),
      fn("add_to_cart", { dish_id: "D0601" }),
      "Added.",
    ),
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
  const makeConv = async () =>
    (
      await fetch(base + "/api/conversations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: "{}",
      })
    ).json();
  const send = async (id, text) => {
    const res = await fetch(base + "/api/conversations/" + id + "/turns", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ client_message_id: randomUUID(), text }),
    });
    return (await res.text())
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
  };

  const c1 = await makeConv();
  // "no paneer" stops Kadai Paneer (D0601) with EXCLUDED_DISH_TERM.
  const evPaneer = await send(c1.id, "no paneer, add D0601 from R025");
  assert.equal(
    evPaneer.find((e) => e.event === "tool_failed")?.data?.error_code,
    "EXCLUDED_DISH_TERM",
  );
  // Still NOT a dairy allergy: non-paneer dairy dish Aloo Paratha (D0603) is allowed.
  const evDairy = await send(c1.id, "add D0603 from R025");
  assert.equal(
    evDairy.some(
      (e) => e.event === "tool_completed" && e.data?.name === "add_to_cart",
    ),
    true,
  );
  // Clear cart before verifying a NEW conversation does not inherit excluded_terms.
  await fetch(base + "/api/cart", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ operation: "clear" }),
  });
  const c2 = await makeConv();
  const evNew = await send(c2.id, "add D0601 from R025");
  assert.equal(
    evNew.some(
      (e) => e.event === "tool_completed" && e.data?.name === "add_to_cart",
    ),
    true,
  );
});

test("FIX 3d: AI_LIMIT in extractSafety still saves lexicon allergens so later peanut/dairy adds are refused", async (t) => {
  const settings = { ...config };
  const server = createApp(settings, {
    model: {
      ...scripted(
        fn("get_menu", { restaurant_id: "R001", eligible_only: true }),
        fn("add_to_cart", { dish_id: "D0010" }),
        "Refused.",
        fn("get_menu", { restaurant_id: "R025", eligible_only: true }),
        fn("add_to_cart", { dish_id: "D0601" }),
        "Refused.",
      ),
      async extractSafety(text) {
        if (/allergic to peanuts and dairy/i.test(text)) {
          throw new ServiceError(429, "Hourly AI allowance reached.", "AI_LIMIT");
        }
        return {
          allergens: [],
          uncertain: false,
          unknown_terms: [],
          unverified_ingredients: [],
        };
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
  const send = async (text) => {
    const res = await fetch(base + "/api/conversations/" + conv.id + "/turns", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ client_message_id: randomUUID(), text }),
    });
    return (await res.text())
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
  };

  // Turn 1: extractSafety throws AI_LIMIT, still saves dairy + peanut before asking.
  await send("I am allergic to peanuts and dairy");
  const after1 = await (
    await fetch(base + "/api/conversations/" + conv.id, {
      headers: { Authorization: "Bearer " + token },
    })
  ).json();
  assert.deepEqual(
    [...(after1.state?.limits?.allergens ?? [])].sort(),
    ["dairy", "peanut"],
  );

  // Turn 2: adding peanut dish D0010 (R001) must be refused with ALLERGEN_VIOLATION.
  const evPeanut = await send("add D0010 from R001");
  assert.equal(
    evPeanut.find((e) => e.event === "tool_failed")?.data?.error_code,
    "ALLERGEN_VIOLATION",
  );

  // Turn 3: adding dairy dish D0601 (R025) must be refused with ALLERGEN_VIOLATION.
  const evDairy = await send("add D0601 from R025");
  assert.equal(
    evDairy.find((e) => e.event === "tool_failed")?.data?.error_code,
    "ALLERGEN_VIOLATION",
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
