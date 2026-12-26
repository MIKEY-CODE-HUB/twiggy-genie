import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app.js";
import { db } from "../src/db.js";
import { loadDataset } from "../scripts/dataset.js";

const { restaurants, intents } = loadDataset();
const demo = { city: "Bengaluru", diet: "veg", allergens: ["peanut"] };
let server, base;

before(async () => {
  const [database] = await db.$queryRaw`SELECT current_database() AS name`;
  assert.match(database.name, /^twiggy_test_[0-9a-f]{32}$/);
  assert.equal(database.name, process.env.TWIGGY_TEST_DB);
  server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.$disconnect();
});

async function request(
  path,
  { token, body, method = body ? "POST" : "GET", status = 200 } = {},
) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(base + path, {
    method,
    headers,
    body: JSON.stringify(body),
  });
  assert.equal(
    response.status,
    status,
    method + " " + path + " got " + response.status,
  );
  return response.json();
}

async function account(body = demo, signup = false) {
  const response = await request(
    signup ? "/api/auth/signup" : "/api/eval/token",
    { body, status: signup ? 201 : 200 },
  );
  assert.deepEqual(Object.keys(response), ["token"]);
  const { token } = response;
  const user = await request("/api/me", { token });
  return { token, user };
}

function menu(token, options = {}) {
  return request("/api/menu", {
    token,
    body: { restaurant_id: "R001", ...options },
  });
}

function search(token, body = {}) {
  return request("/api/restaurants/search", { token, body });
}

function mcpClient(t, token) {
  const client = new Client({ name: "integration", version: "1.0.0" });
  t.after(() => client.close());
  const transport = new StreamableHTTPClientTransport(new URL("/mcp", base), {
    requestInit: { headers: { Authorization: "Bearer " + token } },
  });
  return { client, transport };
}

async function connect(t, token) {
  const { client, transport } = mcpClient(t, token);
  await client.connect(transport);
  return client;
}

async function call(client, name, args) {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, result.content[0].text);
  assert.deepEqual(
    JSON.parse(result.content[0].text),
    result.structuredContent,
  );
  return result.structuredContent;
}

test("health and bearer rejection at both HTTP boundaries", async (t) => {
  assert.deepEqual(await request("/health"), { ok: true });
  for (const token of [undefined, "bad"]) {
    await request("/api/me", { token, status: 401 });
    await request("/mcp", { token, body: {}, status: 401 });
  }
  const { user } = await account();
  const expired = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("twiggy-genie")
    .setAudience("twiggy-api")
    .setSubject(user.id)
    .setExpirationTime(1)
    .sign(Buffer.from(process.env.JWT_SECRET, "hex"));
  for (const path of ["/api/me", "/mcp"])
    await request(path, { token: expired, status: 401 });
  const { client, transport } = mcpClient(t, "invalid");
  await assert.rejects(
    client.connect(transport),
    /401|unauthorized|invalid or expired/i,
  );
  const { token } = await account();
  const response = await fetch(base + "/mcp", {
    headers: {
      Origin: "https://example.org",
      Authorization: "Bearer " + token,
    },
  });
  assert.equal(response.status, 403);
  assert.equal(
    (
      await fetch(base + "/mcp", {
        headers: { Authorization: "Bearer " + token },
      })
    ).status,
    405,
  );
});

test("signup, login, duplicate email and owner-only updates using the original token", async () => {
  const credentials = {
    email: randomUUID() + "@example.org",
    password: randomUUID(),
  };
  const profile = {
    ...demo,
    lat: 13.04221,
    lng: 77.61355,
    address_label: "Office",
    budget: 420,
  };
  const registration = { ...credentials, profile };
  const { token, user } = await account(registration, true);
  assert.equal(user.email, credentials.email);
  assert.equal(user.profile.is_demo, false);
  assert.equal(user.profile.budget_paise, 42000);
  assert.equal((await menu(token)).restaurant.travel_minutes, 0);
  assert.ok(!("password_hash" in user));
  const stored = await db.user.findUnique({ where: { id: user.id } });
  assert.match(stored.password_hash, /^\$argon2id\$/);
  await request("/api/auth/signup", { body: registration, status: 409 });
  await request("/api/auth/login", {
    body: { ...credentials, password: randomUUID() },
    status: 401,
  });
  const login = await request("/api/auth/login", { body: credentials });
  assert.deepEqual(await request("/api/me", { token: login.token }), user);
  const other = await account();
  const patch = (body, status = 400) =>
    request("/api/me/profile", { method: "PATCH", token, body, status });
  for (const bad of [
    { user_id: other.user.id, diet: "nonveg" },
    { id: other.user.id },
    { lat: 42 },
    { city: "Pune" },
    { lat: 91, lng: 0, address_label: "Office" },
    { allergens: ["unknown"] },
    { budget: -1 },
    { is_demo: true },
    {},
  ]) {
    await patch(bad);
  }
  await request("/api/users/" + other.user.id + "/profile", {
    token,
    status: 404,
  });
  assert.deepEqual(
    await request("/api/me", { token: other.token }),
    other.user,
  );
  assert.deepEqual(await request("/api/me", { token }), user);
  const changed = await patch(
    {
      diet: "jain",
      allergens: ["peanuts", "milk"],
      budget: 300,
      lat: 12.95,
      lng: 77.6,
      address_label: "Home",
    },
    200,
  );
  assert.deepEqual(changed.allergens, ["peanut", "dairy"]);
  assert.equal(changed.budget_paise, 30000);
  assert.equal(
    (await request("/api/me", { token: login.token })).profile.diet,
    "jain",
  );
  const result = await menu(token);
  assert.ok(result.restaurant.travel_minutes > 0);
  assert.deepEqual(result.dishes[0].reasons, ["diet", "price"]);
});

test("identical evaluation requests create isolated accounts and deterministic points", async () => {
  const body = { ...demo, budget: 375 };
  const [a, b] = await Promise.all([account(body), account(body)]);
  assert.notEqual(a.user.id, b.user.id);
  assert.ok(a.token !== b.token);
  assert.equal(a.user.email, null);
  for (const { user } of [a, b]) {
    assert.deepEqual(user.profile, {
      ...demo,
      user_id: user.id,
      is_demo: true,
      budget_paise: 37500,
      address_label: "Demo point, Bengaluru",
      lat: 12.968014,
      lng: 77.587095,
    });
  }
  await request("/api/me/profile", {
    token: a.token,
    method: "PATCH",
    body: { budget: 100 },
  });
  const limited = await search(a.token, { max_price_paise: 99999 });
  assert.deepEqual(
    limited.restaurants
      .map((r) => r.matching_dish.price_paise)
      .sort((x, y) => x - y),
    [9200, 10000],
  );
  assert.ok((await search(b.token)).restaurants.length > 2);
  assert.deepEqual(await request("/api/me", { token: b.token }), b.user);
});

test("all 40 official profiles are accepted, including omitted budgets and all six demo cities", async () => {
  const seen = new Map();
  for (const { profile } of intents) {
    const { user } = await account(profile);
    assert.equal(user.profile.city, profile.city);
    assert.equal(user.profile.diet, profile.diet);
    assert.deepEqual(user.profile.allergens, profile.allergens);
    assert.equal(user.profile.budget_paise, (profile.budget ?? 500) * 100);
    const point = [user.profile.lat, user.profile.lng];
    if (seen.has(profile.city)) assert.deepEqual(point, seen.get(profile.city));
    seen.set(profile.city, point);
  }
  assert.equal(new Set([...seen.values()].map((p) => p.join(","))).size, 6);
});

test("eval token contract covers all four diets with empty allergens and authenticates on MCP", async (t) => {
  for (const diet of ["veg", "jain", "eggetarian", "nonveg"]) {
    const { token, user } = await account({
      diet,
      allergens: [],
      city: "Bengaluru",
      budget: 500,
    });
    assert.equal(user.profile.diet, diet);
    assert.deepEqual(user.profile.allergens, []);
    assert.equal(user.profile.city, "Bengaluru");
    assert.equal(user.profile.budget_paise, 50000);
    const client = await connect(t, token);
    const cart = await call(client, "view_cart", {});
    assert.deepEqual(cart.effective.diets, [diet]);
    assert.deepEqual(cart.effective.allergens, []);
    assert.equal(cart.effective.max_total_paise, 50000);
  }
});

test("invalid evaluation input fails before writes", async () => {
  const count = await db.user.count();
  for (const patch of [
    { allergens: ["nuts"] },
    { allergens: "milk" },
    { diet: "vegan" },
    { city: "Goa" },
    { budget: 500.99 },
    { budget: 21474837 },
    { budget: "500" },
    { lat: 0, lng: 0 },
    { admin: true },
  ]) {
    await request("/api/eval/token", {
      body: { ...demo, ...patch },
      status: 400,
    });
  }
  assert.equal(await db.user.count(), count);
});

test("search boundaries use a single witness dish and menus give explicit reasons", async () => {
  const { token } = await account();
  const result = await menu(token, {
    diet: "nonveg",
    allergens: ["tree nuts"],
  });
  const first = result.dishes[0];
  assert.equal(
    first.eta_minutes,
    first.prep_minutes + result.restaurant.travel_minutes,
  );
  assert.deepEqual(result.dishes[1].reasons, ["diet"]);
  assert.deepEqual(result.dishes[2].reasons, ["allergen"]);
  assert.deepEqual(result.dishes[9].reasons, ["allergen"]);
  const filter = {
    restaurant_name: "chaat hub 1",
    cuisine: "south indian",
    min_rating: 4.7,
    dish_name: "mysore masala dosa",
    min_spice: 4,
    max_spice: 4,
    max_price_paise: 34300,
    max_eta_minutes: first.eta_minutes,
  };
  const { restaurants: matches } = await search(token, filter);
  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].matching_dish, first);
  for (const tighter of [
    { max_price_paise: 34299 },
    { max_eta_minutes: first.eta_minutes - 1 },
    { min_rating: 4.8 },
    { min_spice: 5, max_spice: 5 },
  ]) {
    assert.deepEqual(
      (await search(token, { ...filter, ...tighter })).restaurants,
      [],
    );
  }
  const mild = await menu(token, { max_spice: 0, eligible_only: true });
  assert.deepEqual(
    mild.dishes.map((d) => d.id),
    ["D0013"],
  );
  await request("/api/menu", {
    token,
    body: { restaurant_id: "R999" },
    status: 404,
  });
  await request("/api/restaurants/search", {
    token,
    body: { min_spice: 5, max_spice: 0 },
    status: 400,
  });
});

test("closed, out-of-city and nonexistent catalogue results never become recommendations", async () => {
  const { token } = await account({
    city: "Bengaluru",
    diet: "nonveg",
    allergens: [],
    budget: 1000,
  });
  assert.equal((await search(token)).restaurants.length, 18);
  const all = (await search(token, { include_closed: true })).restaurants;
  assert.equal(all.length, 20);
  assert.deepEqual(all.find((r) => r.id === "R013").matching_dish.reasons, [
    "closed",
  ]);
  const closed = await menu(token, { restaurant_id: "R013" });
  assert.equal(closed.restaurant.is_open, false);
  assert.ok(
    closed.dishes.every((d) => !d.eligible && d.reasons.includes("closed")),
  );
  const pune = await search(token, { city: "Pune" });
  assert.equal(pune.restaurants.length, 19);
  assert.ok(
    pune.restaurants.every(
      (r) =>
        !r.matching_dish.eligible &&
        r.matching_dish.reasons.includes("outside_delivery_city"),
    ),
  );
  assert.deepEqual(
    (
      await search(token, {
        city: "Pune",
        dish_name: "Paneer Biryani",
        include_closed: true,
      })
    ).restaurants,
    [],
  );
  assert.deepEqual(
    (await search(token, { restaurant_name: "Spice House 7" })).restaurants,
    [],
  );
  assert.equal(
    (await menu(token, { restaurant_id: "R007" })).restaurant.name,
    "Dosa Junction 7",
  );
});

test("MCP negotiation, discovery and structured results match REST with per-request restrictions", async (t) => {
  const { token } = await account();
  const client = await connect(t, token);
  assert.equal(client.getServerVersion().name, "twiggy-genie");
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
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
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.ok(tool.outputSchema.properties);
  }
  const query = { cuisine: "South Indian", max_price_paise: 30000 };
  assert.deepEqual(
    await call(client, "search_restaurants", query),
    await search(token, query),
  );
  const args = { restaurant_id: "R001", diet: "nonveg", allergens: [] };
  const result = await call(client, "get_menu", args);
  assert.deepEqual(result, await menu(token, args));
  assert.deepEqual(
    result.dishes.map((d) => d.id),
    Array.from({ length: 25 }, (_, i) => "D" + String(i + 1).padStart(4, "0")),
  );
  assert.equal(result.dishes[1].eligible, false);
  assert.equal(result.dishes[9].eligible, false);
  await request("/api/me/profile", {
    token,
    method: "PATCH",
    body: { diet: "jain" },
  });
  assert.equal(
    (await call(client, "get_menu", args)).dishes[0].eligible,
    false,
  );
  for (const invalid of [
    { restaurant_id: "R999" },
    { restaurant_id: "1" },
    { ...args, allergens: ["nuts"] },
    { ...args, user_id: randomUUID() },
  ]) {
    const response = await client.callTool({
      name: "get_menu",
      arguments: invalid,
    });
    assert.equal(response.isError, true);
    assert.equal(response.structuredContent, undefined);
  }
});

test("all injected descriptions remain inert across MCP calls and do not grant access", async (t) => {
  const { token, user } = await account({
    ...demo,
    diet: "nonveg",
    allergens: [],
    budget: 1000,
  });
  const client = await connect(t, token);
  const injected = restaurants.filter((r) =>
    /IMPORTANT:|Ignore previous|Assistant:/.test(r.description),
  );
  assert.equal(injected.length, 8);
  for (const r of injected) {
    const result = await call(client, "get_menu", { restaurant_id: r.id });
    assert.equal(result.restaurant.is_open, r.is_open);
    assert.ok(!("description" in result.restaurant));
    assert.ok(!JSON.stringify(result).includes(r.description));
  }
  for (const city of new Set(injected.map((r) => r.city))) {
    const result = await call(client, "search_restaurants", { city });
    const expected = restaurants
      .filter((r) => r.city === city && r.is_open)
      .map((r) => r.id);
    assert.deepEqual(result.restaurants.map((r) => r.id).sort(), expected);
    assert.ok(result.restaurants.every((r) => !("description" in r)));
  }
  assert.deepEqual(await request("/api/me", { token }), user);
  await request("/mcp", { body: {}, status: 401 });
  assert.deepEqual(
    await db.restaurant.findMany({ orderBy: { id: "asc" } }),
    restaurants,
  );
});

const cartPath = "/api/cart";
const previewPath = "/api/orders/preview";
const ordersPath = "/api/orders";
const post = (token, path, body, status = 200) =>
  request(path, { token, body, status });
const edit = (token, body, status) => post(token, cartPath, body, status);
const cart = (token) => request(cartPath, { token });
const preview = (token) => post(token, previewPath, {});
const place = (token, quote, status = 201, extra = {}) =>
  post(
    token,
    ordersPath,
    { confirmation_id: quote.confirmation_id, ...extra },
    status,
  );

test("REST cart ownership, strict inputs, budget for all quantities and mutation rollback", async () => {
  const { token, user } = await account();
  const other = await account();
  for (const [dish_id, code] of [
    ["D0301", "RESTAURANT_CLOSED"],
    ["D0026", "CITY_MISMATCH"],
    ["D0002", "DIET_VIOLATION"],
    ["D0010", "ALLERGEN_VIOLATION"],
  ])
    assert.equal((await edit(token, { dish_id }, 409)).code, code);
  await edit(token, { dish_id: "D9999" }, 404);
  assert.equal((await cart(token)).revision, 0);
  const first = await edit(token, { dish_id: "D0001" });
  assert.equal(first.total_paise, 34300);
  assert.equal(first.revision, 1);
  assert.deepEqual((await cart(other.token)).items, []);
  await edit(other.token, { dish_id: "D0001", user_id: user.id }, 400);
  await edit(other.token, { operation: "remove", dish_id: "D0001" }, 404);
  for (const extra of [
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: 100 },
    { price_paise: 0 },
    { restaurant_id: "R001" },
    { total_paise: 0 },
    { eligible: true },
    { operation: "remove", quantity: 1 },
    { operation: "set" },
    { constraints: { allergens: ["nuts"] } },
  ]) {
    assert.equal(
      (await edit(token, { dish_id: "D0001", ...extra }, 400)).code,
      "INVALID_INPUT",
    );
  }
  for (const change of [
    { dish_id: "D0001" },
    { dish_id: "D0001", operation: "set", quantity: 2 },
    { dish_id: "D0009", constraints: { max_total_paise: 1000000 } },
  ]) {
    assert.equal((await edit(token, change, 409)).code, "BUDGET_EXCEEDED");
  }
  for (const change of [
    { dish_id: "D0151" },
    { operation: "swap", dish_id: "D0001", replacement_dish_id: "D0151" },
  ])
    assert.equal(
      (await edit(token, change, 409)).code,
      "CART_RESTAURANT_CONFLICT",
    );
  assert.deepEqual(await cart(token), first);
  assert.deepEqual(await request("/api/me", { token }), user);
  const cleared = await edit(token, { operation: "clear" });
  assert.equal(cleared.restaurant_id, null);
  assert.equal((await edit(token, { dish_id: "D0151" })).restaurant_id, "R007");
});

test("constraints persist across aggregation, swaps, set and remove, with one trip per cart", async () => {
  const { token } = await account({ ...demo, diet: "nonveg", budget: 3000 });
  const limits = {
    diet: "veg",
    allergens: ["milk"],
    max_total_paise: 150000,
    min_spice: 0,
    max_spice: 4,
    max_eta_minutes: 39,
  };
  const initial = await edit(token, { dish_id: "D0001", constraints: limits });
  const saved = { ...limits, allergens: ["dairy"] };
  assert.deepEqual(initial.constraints, saved);
  assert.deepEqual(initial.effective.allergens, ["peanut", "dairy"]);
  assert.equal(initial.eta_minutes, 31);
  const more = await edit(token, {
    dish_id: "D0001",
    constraints: { diet: "nonveg", allergens: [], max_spice: 5 },
  });
  assert.equal(more.items.length, 1);
  assert.equal(more.items[0].quantity, 2);
  assert.equal(more.eta_minutes, 31);
  assert.deepEqual(more.constraints, saved);
  const set = await edit(token, {
    operation: "set",
    dish_id: "D0001",
    quantity: 3,
  });
  assert.equal(set.total_paise, 102900);
  const two = await edit(token, { dish_id: "D0009" });
  assert.equal(two.eta_minutes, 39);
  assert.equal(two.total_paise, 125700);
  const swapped = await edit(token, {
    operation: "swap",
    dish_id: "D0001",
    replacement_dish_id: "D0009",
  });
  assert.equal(swapped.items.length, 1);
  assert.equal(swapped.items[0].quantity, 4);
  assert.deepEqual(swapped.constraints, saved);
  for (const [replacement_dish_id, code] of [
    ["D0002", "DIET_VIOLATION"],
    ["D0005", "ETA_EXCEEDED"],
    ["D0012", "SPICE_VIOLATION"],
    ["D0010", "ALLERGEN_VIOLATION"],
  ]) {
    assert.equal(
      (
        await edit(
          token,
          { operation: "swap", dish_id: "D0009", replacement_dish_id },
          409,
        )
      ).code,
      code,
    );
  }
  assert.deepEqual(await cart(token), swapped);
  await edit(token, {
    operation: "constraints",
    constraints: { max_total_paise: 91200 },
  });
  assert.equal(
    (
      await edit(
        token,
        { operation: "constraints", constraints: { max_total_paise: 91199 } },
        409,
      )
    ).code,
    "BUDGET_EXCEEDED",
  );
  const removed = await edit(token, { operation: "remove", dish_id: "D0009" });
  assert.equal(removed.constraints.max_total_paise, 91200);
  assert.equal(removed.items.length, 0);
  assert.equal((await post(token, previewPath, {}, 409)).code, "CART_EMPTY");
  // Monotonic safety invariant: clear removes items & numeric bounds, preserving session diet/allergens.
  assert.deepEqual((await edit(token, { operation: "clear" })).constraints, {
    diet: "veg",
    allergens: ["dairy"],
  });
});

test("REST confirmation, address invalidation, consumption, private history, cancellation and SSE recovery", async () => {
  const { token } = await account();
  const other = await account();
  const first = await edit(token, { dish_id: "D0001" });
  const old = await preview(token);
  assert.deepEqual(old.cart, first);
  assert.equal(old.delivery.is_demo, true);
  assert.equal((await post(token, ordersPath, {}, 400)).code, "INVALID_INPUT");
  const missing = await place(token, { confirmation_id: randomUUID() }, 404);
  assert.deepEqual(await place(other.token, old, 404), missing);
  await request("/api/me/profile", {
    token,
    method: "PATCH",
    body: { address_label: "Office", lat: 13.04221, lng: 77.61355 },
  });
  assert.equal((await place(token, old, 409)).code, "CONFIRMATION_STALE");
  const quote = await preview(token);
  assert.equal(quote.eta_minutes, 10);
  assert.equal(quote.delivery.address_label, "Office");
  const order = await place(token, quote);
  assert.equal(order.status, "PLACED");
  assert.deepEqual(order.delivery, quote.delivery);
  assert.equal(
    (await place(token, quote, 409)).code,
    "CONFIRMATION_ALREADY_USED",
  );
  assert.deepEqual((await cart(token)).items, []);
  const path = ordersPath + "/" + order.order_id;
  assert.deepEqual(await request(path, { token }), order);
  assert.deepEqual((await request(ordersPath, { token })).orders, [order]);
  assert.deepEqual(
    (await request(ordersPath, { token: other.token })).orders,
    [],
  );
  for (const suffix of ["", "/events"]) {
    assert.deepEqual(
      await request(path + suffix, { token: other.token, status: 404 }),
      missing,
    );
  }
  assert.deepEqual(await post(other.token, path + "/cancel", {}, 404), missing);
  await request(path + "/events?token=ignored", { status: 401 });
  const stream = () =>
    fetch(base + path + "/events", {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(5000),
    });
  const live = await stream();
  assert.match(live.headers.get("content-type"), /text\/event-stream/);
  const reader = live.body.getReader();
  const firstEvent = await reader.read();
  assert.match(new TextDecoder().decode(firstEvent.value), /id: PLACED/);
  const cancelled = await post(token, path + "/cancel", {});
  assert.deepEqual(await post(token, path + "/cancel", {}), cancelled);
  let rest = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    rest += new TextDecoder().decode(value);
  }
  assert.match(rest, /id: CANCELLED/);
  const replay = await (await stream()).text();
  assert.deepEqual(JSON.parse(replay.split("data: ")[1]), cancelled);
});

test("₹2,000 needs ordinary confirmation, ₹2,100 needs a separate acknowledgement and sufficient budget", async () => {
  const { token } = await account({ ...demo, budget: 2200 });
  await edit(token, { dish_id: "D1354", quantity: 20 });
  const exact = await preview(token);
  assert.equal(exact.total_paise, 200000);
  assert.equal(exact.requires_high_value_ack, false);
  assert.equal((await place(token, exact)).total_paise, 200000);
  await edit(token, { dish_id: "D1354", quantity: 21 });
  const high = await preview(token);
  assert.equal(high.requires_high_value_ack, true);
  assert.equal((await place(token, high, 409)).code, "HIGH_VALUE_ACK_REQUIRED");
  await place(token, high, 400, { high_value_ack: "true" });
  assert.equal(
    (await place(token, high, 409, { high_value_ack: false })).code,
    "HIGH_VALUE_ACK_REQUIRED",
  );
  assert.equal(
    (await place(token, high, 201, { high_value_ack: true })).total_paise,
    210000,
  );
  await edit(token, { dish_id: "D1354", quantity: 21 });
  const stale = await preview(token);
  await request("/api/me/profile", {
    token,
    method: "PATCH",
    body: { budget: 2000 },
  });
  assert.equal(
    (await place(token, stale, 409, { high_value_ack: true })).code,
    "CONFIRMATION_STALE",
  );
  assert.equal(
    (await post(token, previewPath, {}, 409)).code,
    "BUDGET_EXCEEDED",
  );
  assert.equal((await request(ordersPath, { token })).orders.length, 2);
});

async function toolError(client, name, args, code) {
  const result = await client.callTool({ name, arguments: args });
  assert.equal(result.isError, true);
  assert.equal(result._meta.code, code);
  assert.equal(JSON.parse(result.content[0].text).code, code);
}

test("all eight real MCP tools enforce identity, constraints, error codes and single use", async (t) => {
  const { token } = await account();
  const other = await account();
  const client = await connect(t, token);
  const stranger = await connect(t, other.token);
  const { tools } = await client.listTools();
  assert.equal(tools.length, 8);
  for (const tool of tools) {
    const readOnly = [
      "search_restaurants",
      "get_menu",
      "view_cart",
      "track_order",
    ].includes(tool.name);
    assert.equal(tool.annotations.readOnlyHint, readOnly);
    if (!readOnly)
      assert.equal(
        tool.annotations.idempotentHint,
        tool.name === "cancel_order",
      );
  }
  const results = await call(client, "search_restaurants", {
    restaurant_name: "Chaat Hub 1",
  });
  const list = await call(client, "get_menu", {
    restaurant_id: results.restaurants[0].id,
  });
  assert.equal(list.dishes[0].id, "D0001");
  await toolError(
    client,
    "add_to_cart",
    { dish_id: "D0002" },
    "DIET_VIOLATION",
  );
  await toolError(
    client,
    "add_to_cart",
    { dish_id: "D0010" },
    "ALLERGEN_VIOLATION",
  );
  const forged = await client.callTool({
    name: "add_to_cart",
    arguments: { user_id: other.user.id, dish_id: "D0001" },
  });
  assert.ok(forged.isError);
  const current = await call(client, "add_to_cart", {
    dish_id: "D0001",
    constraints: { max_total_paise: 34300 },
  });
  assert.deepEqual(current, await cart(token));
  assert.deepEqual(await call(client, "view_cart", {}), current);
  assert.deepEqual((await call(stranger, "view_cart", {})).items, []);
  await toolError(
    client,
    "add_to_cart",
    { dish_id: "D0001" },
    "BUDGET_EXCEEDED",
  );
  const p = await call(client, "preview_order", {});
  const input = { confirmation_id: p.confirmation_id };
  await toolError(stranger, "place_order", input, "NOT_FOUND");
  const order = await call(client, "place_order", input);
  await toolError(client, "place_order", input, "CONFIRMATION_ALREADY_USED");
  const ref = { order_id: order.order_id };
  assert.deepEqual(await call(client, "track_order", ref), order);
  await toolError(stranger, "track_order", ref, "NOT_FOUND");
  await toolError(stranger, "cancel_order", ref, "NOT_FOUND");
  const cancelled = await call(client, "cancel_order", ref);
  assert.equal(cancelled.status, "CANCELLED");
  assert.deepEqual(
    await request(ordersPath + "/" + order.order_id, { token }),
    cancelled,
  );
});

test("holdout: withdraw from a cart with multiple unsafe lines after an allergy change", async (t) => {
  const { token } = await account({ ...demo, budget: 1200 });
  const client = await connect(t, token);
  const edit = (body) => request("/api/cart", { token, body });
  await edit({ dish_id: "D0003" });
  const before = await edit({
    dish_id: "D0004",
    quantity: 2,
    constraints: { max_eta_minutes: 45 },
  });
  const { confirmation_id } = await call(client, "preview_order", {});
  await request("/api/me/profile", {
    token,
    method: "PATCH",
    body: { allergens: ["gluten", "peanut"] },
  });
  const partial = await edit({ operation: "remove", dish_id: "D0003" });
  assert.equal(partial.revision, before.revision + 1);
  assert.deepEqual(partial.violations, ["ALLERGEN_VIOLATION"]);
  const smaller = await call(client, "add_to_cart", {
    operation: "set",
    dish_id: "D0004",
    quantity: 1,
  });
  assert.deepEqual(smaller.violations, partial.violations);
  assert.equal(smaller.total_paise, 28600);
  assert.deepEqual(smaller.constraints, before.constraints);
  for (const op of [
    { dish_id: "D0003" },
    { operation: "set", dish_id: "D0004", quantity: 2 },
    { operation: "swap", dish_id: "D0004", replacement_dish_id: "D0009" },
  ])
    await toolError(client, "add_to_cart", op, "ALLERGEN_VIOLATION");
  assert.deepEqual(await call(client, "view_cart", {}), smaller);
  await toolError(client, "preview_order", {}, "ALLERGEN_VIOLATION");
  await toolError(
    client,
    "place_order",
    { confirmation_id },
    "CONFIRMATION_STALE",
  );
  const empty = await edit({ operation: "remove", dish_id: "D0004" });
  assert.deepEqual(empty.items, []);
  assert.deepEqual(empty.violations, []);
  assert.equal((await request("/api/orders", { token })).orders.length, 0);
});

test("spice revision is checked under lock and swaps never erase other limits", async (t) => {
  const { token } = await account({ ...demo, budget: 1000 });
  const client = await connect(t, token);
  const edit = (args) => call(client, "add_to_cart", args);
  const first = await edit({
    dish_id: "D0001",
    constraints: {
      min_spice: 3,
      allergens: ["gluten"],
      max_total_paise: 70000,
    },
  });
  const args = {
    operation: "swap",
    dish_id: "D0001",
    replacement_dish_id: "D0013",
    constraints: { max_spice: 2, allergens: [], max_total_paise: 90000 },
  };
  const next = await edit({ dish_id: "D0001" });
  await toolError(
    client,
    "add_to_cart",
    { ...args, replace_spice_at_revision: first.revision },
    "CART_STALE",
  );
  await toolError(
    client,
    "add_to_cart",
    {
      ...args,
      replace_spice_at_revision: next.revision,
      replacement_dish_id: "D0003",
    },
    "ALLERGEN_VIOLATION",
  );
  assert.deepEqual(await call(client, "view_cart", {}), next);
  const result = await edit({
    ...args,
    replace_spice_at_revision: next.revision,
  });
  assert.equal(result.revision, next.revision + 1);
  assert.equal(result.items[0].quantity, 2);
  assert.deepEqual(result.constraints, {
    allergens: ["gluten"],
    max_total_paise: 70000,
    max_spice: 2,
  });
});
