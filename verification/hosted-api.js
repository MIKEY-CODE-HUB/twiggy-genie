// Explicitly targets a deployed test app. Creates only synthetic accounts and
// simulated orders. Tokens, passwords, invite links and user IDs stay in memory.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const base = process.argv[2];
const target = new URL(base);
assert.equal(target.origin, base, "Supply a clean HTTPS origin");
assert.equal(target.protocol, "https:");
const revision = process.env.DEPLOYED_SHA;
assert.match(revision ?? "", /^[0-9a-f]{40}$/);
const report = {
  schema_version: 1,
  started_at: new Date().toISOString(),
  origin: base,
  expected_revision: revision,
  evidence_type: "independent hosted HTTP and authenticated MCP-backed actions",
  physical_browser_or_microphone_test: false,
  generation_limit_per_turn: 0,
  provider_generation_attempts: 0,
  checks: [],
};
async function request(path, who, body, expected = 200, extra = {}) {
  const res = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(who ? { Authorization: "Bearer " + who.token } : {}),
      ...extra.headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(45000),
    ...extra,
  });
  assert.equal(res.status, expected, path + " HTTP status");
  const text = await res.text();
  const data = res.headers.get("content-type")?.includes("ndjson")
    ? text.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
    : text ? JSON.parse(text) : null;
  return { res, data };
}
const api = async (path, who, body, status, extra) =>
  (await request("/api/" + path, who, body, status, extra)).data;
async function person(profile = {}) {
  const { token } = await api("eval/token", null, {
    city: "Bengaluru", diet: "veg", allergens: ["peanut"], budget: 1200,
    ...profile,
  });
  assert.equal(typeof token, "string");
  return { token };
}
async function check(name, fn) {
  const started = Date.now();
  await fn();
  report.checks.push({ name, status: "passed", elapsed_ms: Date.now() - started });
  console.error("PASS", name);
}
async function chat(who) {
  return (await api("conversations", who, {}, 201)).id;
}
async function turn(who, id, input, status = 200) {
  const data = await api("conversations/" + id + "/turns", who, {
    client_message_id: randomUUID(), generation_limit: 0, ...input,
  }, status);
  if (status !== 200) return data;
  const done = data.at(-1);
  assert.equal(done.event, "turn_completed", "Deterministic action must finish");
  assert.equal(done.data.metrics.attempts, 0, "No provider generation allowed");
  return data;
}
const group = (who, body, status) => api("groups", who, body, status);
let guest;
let personalOrders;
try {
  await check("HTTPS health and deployed revision", async () => {
    const { res, data } = await request("/health");
    assert.deepEqual(data, { ok: true });
    assert.equal(res.headers.get("x-twiggy-revision"), revision);
  });
  const host = await person({ diet: "nonveg" });
  guest = await person({ allergens: ["gluten"] });
  const outsider = await person();
  const memoryChat = await chat(guest);
  await check("empty memory does not invent a usual or create an order", async () => {
    const result = await turn(guest, memoryChat, { action: { type: "usual" } });
    assert.match(result.at(-1).data.text, /can.t identify one usual/i);
    assert.equal((await api("cart", guest)).items.length, 0);
    assert.equal((await api("orders", guest)).orders.length, 0);
  });
  await check("two separately approved personal orders with no premature purchase", async () => {
    for (let i = 0; i < 2; i++) {
      await turn(guest, memoryChat, {
        action: { type: "edit", edit: { dish_id: "D0001", quantity: 1 } },
      });
      await turn(guest, memoryChat, { action: { type: "preview" } });
      const { pending } = await api("conversations/" + memoryChat, guest);
      assert.equal(pending.quote.total_paise, 34300);
      assert.equal((await api("orders", guest)).orders.length, i);
      await turn(guest, memoryChat, {
        action: { type: "approve" },
        reply_to: { id: pending.id, stage: pending.stage },
      });
      assert.equal((await api("orders", guest)).orders.length, i + 1);
      await turn(guest, memoryChat, {
        action: { type: "approve" },
        reply_to: { id: pending.id, stage: pending.stage },
      }, 409);
    }
    personalOrders = (await api("orders", guest)).orders.map((o) => o.order_id);
    assert.equal(new Set(personalOrders).size, 2);
    assert.equal((await api("cart", guest)).total_paise, 0);
  });
  await check("shared invite revocation and outsider concealment", async () => {
    const created = await group(host, { type: "create", restaurant_id: "R001" });
    const id = created.id;
    report.shared_meal = { created: true };
    await api("groups/" + id, outsider, undefined, 404);
    await group(host, { type: "revoke", id });
    await group(guest, { type: "join", invite: created.invite }, 404);
    const fresh = await group(host, { type: "renew", id });
    await group(host, { type: "edit", id, dish_id: "D0001", operation: "add" });
    const old = await group(host, { type: "preview", id });
    await group(guest, { type: "join", invite: fresh.invite });
    const invalid = await group(host, {
      type: "approve", id, confirmation_id: old.confirmation_id, stage: "REVIEW",
    }, 409);
    assert.equal(invalid.code, "CONFIRMATION_STALE");
    await check("aggregate group restrictions, ownership and member privacy", async () => {
      await group(host, { type: "edit", id, dish_id: "D0002", operation: "add" }, 409);
      await group(host, { type: "edit", id, dish_id: "D0003", operation: "add" }, 409);
      await group(guest, { type: "edit", id, dish_id: "D0001", operation: "remove" }, 404);
      await group(guest, { type: "edit", id, dish_id: "D0001", operation: "add" });
      const member = await api("groups/" + id, guest);
      assert.equal(member.host, false);
      assert.equal(member.cart.total_paise, 68600);
      assert.ok(member.cart.effective.diets.includes("veg"));
      for (const allergen of ["peanut", "gluten"])
        assert.ok(member.cart.effective.allergens.includes(allergen));
      const serialized = JSON.stringify(member);
      for (const key of ["invite", "lat", "lng", "address_label", "user_id", "email", "profile"])
        assert.ok(!serialized.includes('"' + key + '"'), "Member view hides " + key);
      await group(guest, { type: "preview", id }, 404);
      await group(guest, { type: "renew", id }, 404);
    });
    await check("organizer-only group approval, replay rejection and cancellation", async () => {
      const quote = await group(host, { type: "preview", id });
      const approve = { type: "approve", id, confirmation_id: quote.confirmation_id, stage: "REVIEW" };
      await group(guest, approve, 404);
      const placed = await group(host, approve);
      assert.equal(placed.stage, "ORDERED");
      const order = await api("orders/" + placed.order_id, host);
      assert.equal(order.total_paise, 68600);
      assert.equal(order.items[0].quantity, 2);
      await api("orders/" + placed.order_id + "/cancel", guest, {}, 404);
      const cancelled = await api("orders/" + placed.order_id + "/cancel", host, {});
      assert.equal(cancelled.status, "CANCELLED");
      await group(host, approve, 409);
      assert.equal((await api("groups/" + id, guest)).status, "CANCELLED");
      for (const who of [host, guest]) assert.equal((await api("cart", who)).total_paise, 0);
      assert.equal((await api("orders", guest)).orders.length, 2);
    });
  });
  await check("time-of-day suggestions use real eligible MCP rows without ordering", async () => {
    const id = await chat(outsider);
    const result = await turn(outsider, id, { action: { type: "moment" } });
    const searches = result.filter((e) => e.event === "tool_completed" && e.data.name === "search_restaurants");
    assert.ok(searches.length);
    assert.match(result.at(-1).data.text, /India time/);
    for (const search of searches)
      for (const item of search.data.result.restaurants) {
        assert.ok(item.matching_dish.eligible);
        assert.equal(item.matching_dish.veg_type, "veg");
        assert.ok(!item.matching_dish.allergens.includes("peanut"));
        assert.ok(item.matching_dish.price_paise <= 120000);
      }
    assert.equal((await api("orders", outsider)).orders.length, 0);
    assert.equal((await api("cart", outsider)).total_paise, 0);
  });
  await check("browser signup/login cookies and HTTPS origin policy", async () => {
    const account = {
      email: "hosted-" + randomUUID() + "@example.test", password: randomUUID(),
      profile: { city: "Bengaluru", diet: "veg", allergens: ["peanut"], budget: 1200,
        address_label: "Synthetic acceptance point, Bengaluru", lat: 12.9716, lng: 77.5946 },
    };
    const headers = { "Content-Type": "application/json", Origin: base };
    const signup = await request("/api/browser/signup", null, account, 200, { headers });
    const cookie = signup.res.headers.get("set-cookie");
    for (const flag of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/api"])
      assert.ok(cookie.includes(flag), "Cookie has " + flag);
    await request("/api/browser/signup", null, account, 409, { headers });
    await request("/api/browser/login", null, { email: account.email, password: randomUUID() }, 401, { headers });
    const login = await request("/api/browser/login", null, { email: account.email, password: account.password }, 200, { headers });
    const session = login.res.headers.get("set-cookie").split(";")[0];
    const me = await request("/api/me", null, undefined, 200, { headers: { Cookie: session } });
    assert.equal(me.data.email, account.email);
    await request("/api/me", null, undefined, 401);
    const wrongOrigin = await request("/api/browser/logout", null, {}, 403, {
      headers: { "Content-Type": "application/json", Origin: "https://wrong-origin.example", Cookie: session },
    });
    assert.equal(wrongOrigin.res.headers.get("access-control-allow-origin"), null);
    await request("/api/browser/logout", null, {}, 200, { headers: { ...headers, Cookie: session } });
  });
  await check("delivered-only preference memory rechecks affordability and remains user-isolated", async () => {
    const deadline = Date.now() + 190000;
    let orders;
    do {
      orders = (await api("orders", guest)).orders;
      if (orders.every((o) => o.status === "DELIVERED")) break;
      assert.ok(Date.now() < deadline, "Simulator must finish the two personal orders");
      await wait(5000);
    } while (orders.some((o) => o.status !== "DELIVERED"));
    assert.equal(orders.length, 2);
    for (const order of orders) {
      assert.ok(personalOrders.includes(order.order_id));
      assert.deepEqual(order.events.map((e) => e.status), ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);
    }
    const id = await chat(guest);
    const result = await turn(guest, id, { action: { type: "usual" } });
    assert.match(result.at(-1).data.text, /appears in 2 delivered orders/);
    assert.ok(result.some((e) => e.event === "tool_completed" && e.data.name === "get_menu"));
    assert.equal((await api("cart", guest)).items.length, 0);
    assert.equal((await api("orders", guest)).orders.length, 2);
    const other = await turn(outsider, await chat(outsider), { action: { type: "usual" } });
    assert.match(other.at(-1).data.text, /can.t identify one usual/i);
    await api("me/profile", guest, { budget: 200 }, 200, { method: "PATCH" });
    const restricted = await turn(guest, await chat(guest), { action: { type: "usual" } });
    assert.match(restricted.at(-1).data.text, /doesn.t fit/);
    assert.equal((await api("cart", guest)).items.length, 0);
  });
  report.status = "passed";
} catch (error) {
  report.status = "failed";
  report.failure = { name: error.name, message: error.message };
  process.exitCode = 1;
} finally {
  report.finished_at = new Date().toISOString();
  const output = process.argv[3];
  if (output) {
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  }
  console.log(JSON.stringify(report, null, 2));
}
