import { test, after } from "node:test";
import assert from "node:assert/strict";

const storage = new Map();
const webStorage = (values) => ({
  getItem: (key) => values.get(key),
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
});
// Frontend modules use the tab's storage; no real browser or credentials involved.
globalThis.window = { sessionStorage: webStorage(storage) };
const { demoSession, sessionOptions, demo } =
  await import("../frontend/src/demo-session.js");
const { api, turn, startDemo, endSession, startAccountSession } =
  await import("../frontend/src/api.js?web-demo-test");

const { readOrderEvents, watchOrder } =
  await import("../frontend/src/order-events.js");
const originalFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = originalFetch;
  delete globalThis.window;
});
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status });
const bytes = (text) => new TextEncoder().encode(text);

test("separate tab stores retain distinct identities and logout leaves the other tab alone", () => {
  const left = new Map(),
    right = new Map();
  const host = demoSession(webStorage(left)),
    guest = demoSession(webStorage(right));
  left.set("twiggy_chat", "old-conversation");
  host.set("fixture-host");
  guest.set("fixture-guest");
  assert.equal(left.has("twiggy_chat"), false);
  assert.equal(
    sessionOptions({}, host.token()).headers.Authorization,
    "Bearer fixture-host",
  );
  assert.equal(
    sessionOptions({}, guest.token()).headers.Authorization,
    "Bearer fixture-guest",
  );
  host.clear();
  assert.equal(host.token(), "");
  assert.equal(guest.token(), "fixture-guest");
  assert.throws(() => demoSession().set("fixture"), /session storage/);
});

test("demo requests omit cookies and never retry a rejected token as the personal account", async () => {
  // The singleton imported by api.js reads this same tab store.
  storage.set("twiggy_demo_session", "fixture-expired");
  const calls = [];
  globalThis.fetch = async (path, options) => {
    calls.push({ path, options });
    return json({ error: "Expired" }, 401);
  };
  await assert.rejects(api("groups"), (error) => error.status === 401);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(
    calls[0].options.headers.Authorization,
    "Bearer fixture-expired",
  );
  storage.clear();
});

test("fresh demo bootstrap sends only synthetic preferences then authenticates its own identity", async () => {
  const calls = [];
  globalThis.fetch = async (path, options) => {
    calls.push({ path, options });
    return path === "/api/eval/token"
      ? json({ token: "fixture-fresh" })
      : json({ id: "synthetic", email: null });
  };
  const user = await startDemo();
  assert.equal(user.id, "synthetic");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.credentials, "omit");
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    budget: 1200,
  });
  assert.equal(calls[1].options.headers.Authorization, "Bearer fixture-fresh");
  assert.equal(calls[1].options.credentials, "omit");
  await endSession();
  assert.equal(storage.size, 0);
  assert.equal(calls.length, 2);
});

test("failed demo identity validation discards its token without cookie fallback", async () => {
  globalThis.fetch = async (path) =>
    path === "/api/eval/token"
      ? json({ token: "fixture-invalid" })
      : json({ error: "Invalid" }, 401);
  await assert.rejects(startDemo(), /Invalid/);
  assert.equal(storage.has("twiggy_demo_session"), false);
  assert.equal(demo.token(), "");
});

test("demo streaming chat carries tab authorization and consumes real NDJSON completion", async () => {
  storage.set("twiggy_demo_session", "fixture-chat");
  globalThis.fetch = async (_path, options) => {
    assert.equal(options.credentials, "omit");
    assert.equal(options.headers.Authorization, "Bearer fixture-chat");
    return new Response('{"event":"turn_completed","data":{"text":"done"}}\n');
  };
  const events = [];
  await turn(
    "fixture-conversation",
    { action: { type: "browse" } },
    (...args) => events.push(args),
  );
  assert.deepEqual(events, [["turn_completed", { text: "done" }]]);
  storage.clear();
});

test("order SSE parser handles CRLF, heartbeat, split UTF-8 and stops at terminal event", async () => {
  const payload = bytes(
    ': heartbeat\r\n\r\nevent: order\r\ndata: {"status":"PLACED","name":"₹ dosa"}\r\n\r\nevent: order\ndata: {"status":"CANCELLED"}\n\nevent: order\ndata: {"status":"DELIVERED"}\n\n',
  );
  const stream = new ReadableStream({
    start(controller) {
      for (const byte of payload) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const events = [];
  await readOrderEvents(stream, (order) => {
    events.push(order);
    return order.status !== "CANCELLED";
  });
  assert.deepEqual(events, [
    { status: "PLACED", name: "₹ dosa" },
    { status: "CANCELLED" },
  ]);
});

test("authenticated demo order stream omits account cookies and closes on terminal snapshot", async () => {
  storage.set("twiggy_demo_session", "fixture-stream");
  let calls = 0;
  globalThis.fetch = async (path, options) => {
    calls++;
    assert.equal(path, "/api/orders/fixture-order/events");
    assert.equal(options.credentials, "omit");
    assert.equal(options.headers.Authorization, "Bearer fixture-stream");
    return new Response('event: order\ndata: {"status":"CANCELLED"}\n\n', {
      headers: { "Content-Type": "text/event-stream" },
    });
  };
  const orders = [];
  let finish;
  const received = new Promise((resolve) => {
    finish = resolve;
  });
  const stop = watchOrder(
    "fixture-order",
    (order) => {
      orders.push(order);
      finish();
    },
    () => {},
  );
  await received;
  stop();
  assert.deepEqual(orders, [{ status: "CANCELLED" }]);
  assert.equal(calls, 1);
  storage.clear();
});

test("ordinary account requests retain cookie authentication without a demo header", async () => {
  storage.clear();
  globalThis.fetch = async (_path, options) => {
    assert.equal(options.credentials, undefined);
    assert.equal(options.headers.Authorization, undefined);
    return json({ id: "ordinary" });
  };
  assert.equal((await api("me")).id, "ordinary");
});

test("explicit account login clears an expired demo before accepting cookie identity", async () => {
  storage.set("twiggy_demo_session", "fixture-expired");
  const calls = [];
  globalThis.fetch = async (path, options) => {
    calls.push(path);
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.credentials, undefined);
    return json(path === "/api/me" ? { id: "account-identity" } : { ok: true });
  };
  assert.equal(
    (
      await startAccountSession({
        email: "synthetic@example.invalid",
        password: "test-only-not-a-credential",
      })
    ).id,
    "account-identity",
  );
  assert.deepEqual(calls, ["/api/browser/login", "/api/me"]);
  assert.equal(storage.has("twiggy_demo_session"), false);
});
