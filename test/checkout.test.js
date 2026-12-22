import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { db } from "../src/db.js";
import { createAccount } from "../src/profiles.js";
import { editCart, viewCart } from "../src/cart.js";
import { placeOrder, previewOrder } from "../src/checkout.js";
import { cancelOrder, trackOrder } from "../src/orders.js";
import { advanceDue } from "../src/simulator.js";
import { config } from "../src/config.js";

before(async () => {
  // Refuse to change catalogue fixtures or advance any live user's orders.
  const [dbName] = await db.$queryRaw`SELECT current_database() AS name`;
  assert.match(dbName.name, /^twiggy_test_[0-9a-f]{32}$/);
  assert.equal(dbName.name, process.env.TWIGGY_TEST_DB);
});
after(() => db.$disconnect());

const start = Date.UTC(2030, 0, 1);
const now = () => start;
const step = config.ORDER_STEP_MS;
async function setup(budget = 1000) {
  const { id } = await createAccount({
    diet: "veg",
    allergens: [],
    city: "Bengaluru",
    budget,
  });
  await editCart(id, { dish_id: "D0001" });
  const { confirmation_id } = await previewOrder(id, now);
  return { id, input: { confirmation_id } };
}

test("expiry is inclusive, edits and profile changes remain stale even when reverted", async () => {
  const { id, input } = await setup();
  await assert.rejects(
    placeOrder(id, input, () => start + 300000),
    { code: "CONFIRMATION_EXPIRED" },
  );
  await editCart(id, { dish_id: "D0001" });
  await editCart(id, { operation: "set", dish_id: "D0001", quantity: 1 });
  await assert.rejects(placeOrder(id, input, now), {
    code: "CONFIRMATION_STALE",
  });
  const { confirmation_id } = await previewOrder(id, now);
  for (const diet of ["jain", "veg"])
    await db.profile.update({ where: { user_id: id }, data: { diet } });
  await assert.rejects(placeOrder(id, { confirmation_id }, now), {
    code: "CONFIRMATION_STALE",
  });
  assert.equal(await db.order.count({ where: { user_id: id } }), 0);
});

test("changed quote or closure blocks checkout, and order lines survive menu changes", async () => {
  const { id, input } = await setup();
  const restaurant = { id: "R001" },
    dish = { id: "D0001" };
  const original = await db.dish.findUniqueOrThrow({ where: dish });
  try {
    await db.restaurant.update({ where: restaurant, data: { is_open: false } });
    await assert.rejects(previewOrder(id, now), { code: "RESTAURANT_CLOSED" });
    await assert.rejects(placeOrder(id, input, now), {
      code: "RESTAURANT_CLOSED",
    });
    await db.restaurant.update({ where: restaurant, data: { is_open: true } });
    await db.dish.update({ where: dish, data: { price_paise: 34301 } });
    await assert.rejects(placeOrder(id, input, now), {
      code: "CONFIRMATION_STALE",
    });
    await db.dish.update({ where: dish, data: { price_paise: 2147483647 } });
    await assert.rejects(editCart(id, { dish_id: "D0001" }), {
      code: "PRICE_OUT_OF_RANGE",
    });
    await db.dish.update({ where: dish, data: { price_paise: 34301 } });
    const preview = await previewOrder(id, now);
    const order = await placeOrder(
      id,
      { confirmation_id: preview.confirmation_id },
      now,
    );
    await db.dish.update({
      where: dish,
      data: { name: "Updated", price_paise: 100 },
    });
    assert.deepEqual(await trackOrder(id, order), order);
    assert.equal(order.items[0].name, original.name);
    assert.equal(order.total_paise, 34301);
    await assert.rejects(
      db.orderItem.updateMany({
        where: { order_id: order.order_id },
        data: { name: "Edited" },
      }),
      /immutable/,
    );
  } finally {
    await db.restaurant.update({ where: restaurant, data: { is_open: true } });
    await db.dish.update({
      where: dish,
      data: { name: original.name, price_paise: original.price_paise },
    });
  }
});

test("locks serialize simultaneous edits and one confirmation can yield only one purchase", async () => {
  const { id } = await setup(5000);
  await Promise.all(
    Array.from({ length: 4 }, () => editCart(id, { dish_id: "D0001" })),
  );
  const cart = await viewCart(id);
  assert.equal(cart.items[0].quantity, 5);
  assert.equal(cart.revision, 5);
  const { confirmation_id } = await previewOrder(id, now);
  const attempts = await Promise.allSettled(
    Array.from({ length: 6 }, () => placeOrder(id, { confirmation_id }, now)),
  );
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
  for (const failure of attempts.filter((r) => r.status === "rejected"))
    assert.equal(failure.reason.code, "CONFIRMATION_ALREADY_USED");
  const orders = await db.order.findMany({
    where: { user_id: id },
    include: { events: true, items: true },
  });
  assert.equal(orders.length, 1);
  assert.equal(orders[0].items[0].quantity, 5);
  assert.equal(orders[0].events.length, 1);
  assert.deepEqual((await viewCart(id)).items, []);
});

test("a failed order insert rolls back consumption, events and cart changes", async () => {
  const { id, input } = await setup();
  const beforeCart = await viewCart(id);
  await db.$executeRawUnsafe(
    'ALTER TABLE "OrderEvent" ADD CONSTRAINT test_failure CHECK (false) NOT VALID',
  );
  try {
    await assert.rejects(placeOrder(id, input, now), /test_failure/);
  } finally {
    await db.$executeRawUnsafe(
      'ALTER TABLE "OrderEvent" DROP CONSTRAINT test_failure',
    );
  }
  assert.deepEqual(await viewCart(id), beforeCart);
  assert.equal(
    (await db.orderPreview.findUnique({ where: { id: input.confirmation_id } }))
      .consumed_at,
    null,
  );
  assert.equal(await db.order.count({ where: { user_id: id } }), 0);
  assert.equal((await placeOrder(id, input, now)).status, "PLACED");
});

test("a fresh worker process recovers the schedule and catches up exactly once", async () => {
  const { id, input } = await setup();
  const order = await placeOrder(id, input, now);
  await advanceDue(() => start + step - 1);
  assert.equal((await trackOrder(id, order)).status, "PLACED");
  await advanceDue(() => start + step);
  assert.equal((await trackOrder(id, order)).status, "ACCEPTED");
  await db.$disconnect();
  execFileSync(process.execPath, [
    "--input-type=module",
    "-e",
    `
    import {advanceDue} from "./src/simulator.js";
    import {db} from "./src/db.js";
    await advanceDue(()=>Number(process.argv[1]));
    await db.$disconnect();
  `,
    String(start + 2 * step),
  ]);
  assert.equal((await trackOrder(id, order)).status, "PREPARING");
  await assert.rejects(cancelOrder(id, order), { code: "CANCELLATION_CLOSED" });
  await Promise.all([
    advanceDue(() => start + 9 * step),
    advanceDue(() => start + 9 * step),
  ]);
  const delivered = await trackOrder(id, order);
  assert.deepEqual(
    delivered.events.map((e) => e.status),
    ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"],
  );
  assert.deepEqual(
    delivered.events.map((e) => Date.parse(e.occurred_at)),
    [0, 1, 2, 3, 4].map((i) => start + i * step),
  );
  await assert.rejects(cancelOrder(id, order), { code: "CANCELLATION_CLOSED" });
  assert.equal(await advanceDue(() => start + 20 * step), 0);
});

test("database rejects a duplicate dish, invalid units and a mismatched restaurant", async () => {
  const { id } = await setup();
  const cart = await viewCart(id);
  const insert = (dish_id, restaurant_id, quantity) =>
    db.cartItem.create({
      data: {
        cart_id: cart.cart_id,
        dish_id,
        restaurant_id,
        quantity,
      },
    });
  await assert.rejects(insert("D0001", "R001", 1), { code: "P2002" });
  await assert.rejects(insert("D0003", "R001", 0), /quantity_check/);
  await assert.rejects(insert("D0003", "R001", 100), /quantity_check/);
  await assert.rejects(insert("D0151", "R007", 1), { code: "P2003" });
  await assert.rejects(insert("D0151", "R001", 1), { code: "P2003" });
  assert.deepEqual(await viewCart(id), cart);
});

test("cancellation races progression under the same order lock and cannot be reversed", async () => {
  const { id, input } = await setup();
  const order = await placeOrder(id, input, now);
  const cutoff = () => start + step;
  await Promise.all([
    advanceDue(cutoff),
    cancelOrder(id, order, cutoff),
    advanceDue(cutoff),
  ]);
  const cancelled = await cancelOrder(id, order, cutoff);
  assert.equal(cancelled.status, "CANCELLED");
  assert.equal(
    cancelled.events.filter((e) => e.status === "CANCELLED").length,
    1,
  );
  await advanceDue(() => start + 10 * step);
  assert.deepEqual(await trackOrder(id, order), cancelled);
  await assert.rejects(
    db.order.update({
      where: { id: order.order_id },
      data: { status: "ACCEPTED", next_at: new Date() },
    }),
    /Invalid order update/,
  );
});

test("profile writes racing checkout are observed inside the transaction", async () => {
  const { id, input } = await setup();
  let pending;
  await db.$transaction(async (tx) => {
    await tx.profile.update({
      where: { user_id: id },
      data: { budget_paise: 1 },
    });
    pending = placeOrder(id, input, now);
  });
  await assert.rejects(pending, { code: "CONFIRMATION_STALE" });
  assert.deepEqual((await viewCart(id)).violations, ["BUDGET_EXCEEDED"]);
  await assert.rejects(previewOrder(id, now), { code: "BUDGET_EXCEEDED" });
  assert.equal((await editCart(id, { operation: "clear" })).items.length, 0);
});

test("holdout: a lower budget or closed restaurant permits only withdrawals while invalid", async () => {
  const { id } = await setup(2000);
  const set = (quantity, constraints) =>
    editCart(id, { operation: "set", dish_id: "D0001", quantity, constraints });
  await set(4);
  await db.profile.update({
    where: { user_id: id },
    data: { budget_paise: 50000 },
  });
  const partial = await set(3);
  assert.deepEqual(partial.violations, ["BUDGET_EXCEEDED"]);
  await assert.rejects(set(2, { max_total_paise: 40000 }), {
    code: "BUDGET_EXCEEDED",
  });
  await assert.rejects(set(3), { code: "BUDGET_EXCEEDED" });
  await assert.rejects(previewOrder(id, now), { code: "BUDGET_EXCEEDED" });
  assert.deepEqual(await viewCart(id), partial);
  await set(1);
  await assert.rejects(editCart(id, { dish_id: "D0013" }), {
    code: "BUDGET_EXCEEDED",
  });
  await db.profile.update({
    where: { user_id: id },
    data: { budget_paise: 150000 },
  });
  await set(2);
  await editCart(id, { dish_id: "D0013" });
  const old = await previewOrder(id, now);
  const where = { id: "R001" };
  try {
    await db.restaurant.update({ where, data: { is_open: false } });
    const reduced = await set(1);
    assert.deepEqual(reduced.violations, ["RESTAURANT_CLOSED"]);
    const fewer = await editCart(id, { operation: "remove", dish_id: "D0013" });
    assert.deepEqual(fewer.violations, reduced.violations);
    await assert.rejects(set(2), { code: "RESTAURANT_CLOSED" });
    await assert.rejects(previewOrder(id, now), { code: "RESTAURANT_CLOSED" });
  } finally {
    await db.restaurant.update({ where, data: { is_open: true } });
  }
  await assert.rejects(placeOrder(id, old, now), {
    code: "CONFIRMATION_STALE",
  });
});
