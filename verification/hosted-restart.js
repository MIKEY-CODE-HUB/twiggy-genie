// Public HTTP restart acceptance. Synthetic data only; secrets stay in memory.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";

const origin = process.argv[2];
assert.equal(new URL(origin).origin, origin);
assert.equal(new URL(origin).protocol, "https:");
const revision = process.env.DEPLOYED_SHA;
assert.match(revision ?? "", /^[0-9a-f]{40}$/);
let session;
const report = {
  schema_version: 1, started_at: new Date().toISOString(), origin,
  expected_revision: revision, provider_generation_attempts: 0,
  scope: "HTTP cookie session, MCP-backed actions and SSE across operator-confirmed service restart; not a physical browser refresh",
};
async function api(path, data, status = 200) {
  const res = await fetch(origin + "/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: {
      Origin: origin,
      ...(data === undefined ? {} : { "Content-Type": "application/json" }),
      ...(session ? { Cookie: session } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
    redirect: "error", signal: AbortSignal.timeout(160000),
  });
  assert.equal(res.status, status, path + " HTTP status");
  const text = await res.text();
  return { res, text, data: res.headers.get("content-type")?.includes("application/json") ? JSON.parse(text) : null };
}
async function health() {
  const res = await fetch(origin + "/health", { signal: AbortSignal.timeout(45000), redirect: "error" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-twiggy-revision"), revision);
  assert.deepEqual(await res.json(), { ok: true });
}
try {
  await health();
  const signup = await api("browser/signup", {
    email: "restart-" + randomUUID() + "@example.test", password: randomUUID(),
    profile: { city: "Bengaluru", diet: "veg", allergens: ["peanut"], budget: 1200,
      address_label: "Synthetic restart point, Bengaluru", lat: 12.9716, lng: 77.5946 },
  });
  session = signup.res.headers.get("set-cookie").split(";")[0];
  const identity = (await api("me")).data.id;
  const conversation = (await api("conversations", {}, 201)).data.id;
  const turn = async (action, reply_to, status = 200) => {
    const result = await api("conversations/" + conversation + "/turns", {
      client_message_id: randomUUID(), generation_limit: 0, action, reply_to,
    }, status);
    if (status !== 200) return;
    const events = result.text.trim().split("\n").map((line) => JSON.parse(line));
    assert.equal(events.at(-1).event, "turn_completed");
    assert.equal(events.at(-1).data.metrics, undefined, "Browser response hides provider telemetry");
    return Object.fromEntries(events.map((event) => [event.event, event.data]));
  };
  await turn({ type: "edit", edit: { dish_id: "D0001" } });
  const { approval_required: review } = await turn({ type: "preview" });
  assert.equal(review.quote.total_paise, 34300);
  assert.equal((await api("orders")).data.orders.length, 0);
  const binding = { id: review.id, stage: review.stage };
  const { order_placed: placed } = await turn({ type: "approve" }, binding);
  assert.equal(placed.status, "PLACED");
  report.placed_at = new Date().toISOString();
  report.before_restart_status = placed.status;
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    assert.equal(await terminal.question("PLACED. Restart only this Render service; verify Live, then type restarted.\n", {
      signal: AbortSignal.timeout(300000),
    }), "restarted");
  } finally { terminal.close(); }
  report.operator_confirmed_restart_at = new Date().toISOString();
  await health();
  assert.equal((await api("me")).data.id, identity);
  assert.equal((await api("conversations/" + conversation)).data.id, conversation);
  assert.equal((await api("cart")).data.total_paise, 0);
  const search = (await api("restaurants/search", { restaurant_name: "Chaat Hub 1" })).data;
  assert.equal(search.restaurants[0].id, "R001");
  const stream = await api("orders/" + placed.order_id + "/events");
  assert.match(stream.text, /id: DELIVERED/);
  const orders = (await api("orders")).data.orders;
  assert.equal(orders.length, 1);
  const recovered = (await api("orders/" + placed.order_id)).data;
  assert.equal(recovered.total_paise, 34300);
  assert.equal(recovered.items[0].dish_id, "D0001");
  assert.equal(recovered.items[0].quantity, 1);
  assert.deepEqual(recovered.events.map((event) => event.status), [
    "PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED",
  ]);
  await turn({ type: "approve" }, binding, 409);
  assert.equal((await api("orders")).data.orders.length, 1);
  report.status = "passed";
  report.checks = ["same cookie identity and conversation retained", "catalogue retained", "one approved order and empty cart retained",
    "five lifecycle events exactly once", "terminal SSE completion", "old approval replay rejected after restart"];
} catch (error) {
  report.status = "failed";
  report.failure = { name: error.name, message: error.message };
  process.exitCode = 1;
} finally {
  report.finished_at = new Date().toISOString();
  if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
