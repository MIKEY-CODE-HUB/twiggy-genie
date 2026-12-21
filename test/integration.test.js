import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app.js";
import { db } from "../src/db.js";
import { loadDataset } from "../scripts/dataset.js";

const { restaurants, intents } = loadDataset();
const demo = { city: "Bengaluru", diet: "veg", allergens: ["peanut"] };
let server, base;
const createdIds = [];

before(async () => {
  server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.user.deleteMany({ where: { id: { in: createdIds } } });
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
  createdIds.push(user.id);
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
    "get_menu",
    "search_restaurants",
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
