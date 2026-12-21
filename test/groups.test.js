import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db.js";
import { groupAction as act, groupInput } from "../src/groups.js";
import { createAccount } from "../src/profiles.js";
import { editCart, viewCart } from "../src/cart.js";
import { placeOrder } from "../src/checkout.js";
import { cancelOrder } from "../src/orders.js";

before(async () => {
  const [row] = await db.$queryRawUnsafe("SELECT current_database() AS name");
  assert.equal(row.name, process.env.TWIGGY_TEST_DB);
  assert.match(row.name, /^twiggy_test_/);
});
after(() => db.$disconnect());
async function person(diet = "veg", allergens = [], budget = 4000) {
  return (await createAccount({ diet, allergens, city: "Bengaluru", budget }))
    .id;
}
async function setup(budget) {
  const host = await person("nonveg", ["peanut"], budget);
  const guest = await person("veg", ["gluten"]);
  const { id, invite } = await act(host, {
    type: "create",
    restaurant_id: "R001",
  });
  const add = (who, dish_id = "D0001", quantity = 1) =>
    act(who, { type: "edit", id, operation: "add", dish_id, quantity });
  const preview = () => act(host, { type: "preview", id });
  const approve = ({ confirmation_id }, stage = "REVIEW", who = host) =>
    act(who, { type: "approve", id, confirmation_id, stage });
  return { host, guest, id, invite, add, preview, approve };
}
test("join expiry, revocation, outsider concealment, aggregate restrictions, contribution ownership", async () => {
  const { host, guest, id, invite, add } = await setup(500);
  const outsider = await person();
  const denied = { code: "NOT_FOUND" };
  await assert.rejects(act(outsider, { type: "read", id }), denied);
  await act(host, { type: "revoke", id });
  await assert.rejects(act(guest, { type: "join", invite }), denied);
  const expired = await act(host, { type: "renew", id });
  await db.groupMeal.update({
    where: { id },
    data: { expires_at: new Date(0) },
  });
  await assert.rejects(
    act(guest, { type: "join", invite: expired.invite }),
    denied,
  );
  const fresh = await act(host, { type: "renew", id });
  await act(guest, { type: "join", invite: fresh.invite });
  await assert.rejects(act(guest, { type: "preview", id }), denied);
  await assert.rejects(act(guest, { type: "renew", id }), denied);
  await assert.rejects(add(host, "D0002"), { code: "DIET_VIOLATION" });
  await assert.rejects(add(host, "D0003"), { code: "ALLERGEN_VIOLATION" });
  await add(host);
  await assert.rejects(add(guest), { code: "BUDGET_EXCEEDED" });
  const edit = { type: "edit", id, dish_id: "D0001", operation: "remove" };
  await assert.rejects(act(guest, edit), denied);
  assert.equal(groupInput.safeParse({ ...edit, user_id: host }).success, false);
  const result = await act(guest, { type: "read", id });
  assert.deepEqual(result.cart.effective.allergens, ["peanut", "gluten"]);
  assert.equal(result.cart.total_paise, 34300);
  const body = JSON.stringify(result);
  for (const value of [
    host,
    guest,
    "invite",
    "lat",
    "lng",
    "address_label",
    "user_id",
    "email",
    "profile",
  ])
    assert.ok(!body.includes('"' + value + '"'));
  await act(host, edit);
});
test("membership, contributions, profile changes and expiry invalidate group reviews without touching personal carts", async () => {
  const { host, guest, id, invite, add, preview, approve } = await setup();
  await editCart(host, { dish_id: "D0001" });
  const before = await viewCart(host);
  await add(host);
  const a = await preview();
  await act(guest, { type: "join", invite });
  const stale = { code: "CONFIRMATION_STALE" };
  await assert.rejects(approve(a), stale);
  const b = await preview();
  await add(guest);
  await assert.rejects(approve(b), stale);
  const c = await preview();
  await db.profile.update({
    where: { user_id: guest },
    data: { address_label: "Other location" },
  });
  await assert.rejects(approve(c), stale);
  const d = await preview();
  await db.orderPreview.update({
    where: { id: d.confirmation_id },
    data: { expires_at: new Date(0) },
  });
  await assert.rejects(approve(d), { code: "CONFIRMATION_EXPIRED" });
  const e = await preview();
  await assert.rejects(placeOrder(host, e), { code: "NOT_FOUND" });
  await assert.rejects(approve(e, "REVIEW", guest), { code: "NOT_FOUND" });
  const order = await approve(e);
  await assert.rejects(cancelOrder(guest, order), { code: "NOT_FOUND" });
  await cancelOrder(host, order);
  assert.equal((await act(guest, { type: "read", id })).status, "CANCELLED");
  assert.deepEqual(before, await viewCart(host));
});
test("two simultaneous group adds aggregate and high-value review can be consumed only once", async () => {
  const { host, guest, invite, add, preview, approve } = await setup();
  await act(guest, { type: "join", invite });
  await Promise.all([add(host, "D0001", 3), add(guest, "D0001", 3)]);
  await assert.rejects(add(host, "D0001", 10), { code: "CONTRIBUTION_LIMIT" });
  const quote = await preview();
  assert.equal(quote.total_paise, 205800);
  await assert.rejects(approve(quote, "HIGH_VALUE"), {
    code: "CONFIRMATION_STALE",
  });
  assert.equal((await approve(quote)).stage, "HIGH_VALUE");
  await assert.rejects(approve(quote), { code: "CONFIRMATION_STALE" });
  const where = { user_id: host };
  assert.equal(await db.order.count({ where }), 0);
  const attempts = await Promise.allSettled([
    approve(quote, "HIGH_VALUE"),
    approve(quote, "HIGH_VALUE"),
  ]);
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await db.order.count({ where }), 1);
});
