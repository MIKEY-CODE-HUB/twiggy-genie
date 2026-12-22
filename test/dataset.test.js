import test from "node:test";
import assert from "node:assert/strict";
import { loadDataset, validateDataset } from "../scripts/dataset.js";
import { cuisines } from "../src/catalogue-schemas.js";
import { db } from "../src/db.js";

test("official snapshot matches PostgreSQL field for field after seeding", async (t) => {
  t.after(() => db.$disconnect());
  const { restaurants, dishes, intents } = validateDataset();
  assert.equal(intents.length, 40);
  assert.deepEqual(
    new Set(restaurants.map((r) => r.cuisine)),
    new Set(cuisines),
  );
  assert.equal(dishes.filter((d) => d.spice_level === 0).length, 430);
  assert.equal(restaurants.filter((r) => !r.is_open).length, 9);
  assert.equal(
    restaurants.filter((r) => r.open_hours === "18:00-02:00").length,
    12,
  );
  assert.deepEqual(
    await db.restaurant.findMany({ orderBy: { id: "asc" } }),
    restaurants,
  );
  assert.deepEqual(
    await db.dish.findMany({ orderBy: { id: "asc" } }),
    dishes.map(({ price, ...row }) => ({ ...row, price_paise: price * 100 })),
  );
});

test("reject duplicate IDs, broken links, missing dishes, invalid types and CSV drift", () => {
  const data = loadDataset();
  for (const [key, patch, error] of [
    ["restaurants", { id: "R002" }, /duplicate ID/],
    ["dishes", { restaurant_id: "R999" }, /missing restaurant/],
    ["dishes", { restaurant_id: "R002" }, /expected 25/],
    ["dishes", { spice_level: 6 }, /spice_level/],
    ["restaurantsCsv", { is_open: "True" }, /is_open/],
    ["dishesCsv", { price: 1 }, /mismatch at D0001.price/],
  ]) {
    const rows = [...data[key]];
    rows[0] = { ...rows[0], ...patch };
    assert.throws(() => validateDataset({ ...data, [key]: rows }), error);
  }
  data.restaurants[0].price_band = data.restaurantsCsv[0].price_band = 4;
  validateDataset(data);
});
