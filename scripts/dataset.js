import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import {
  city,
  vegType,
  allergen,
  restaurantId,
  dishId,
  lat,
  lng,
  spice,
  band,
  rating,
  rupees,
  evalInput,
} from "../src/fields.js";

const text = z.string().regex(/\S/);
const restaurant = z.strictObject({
  id: restaurantId,
  name: text,
  city,
  cuisine: text,
  description: text,
  lat,
  lng,
  rating,
  open_hours: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/),
  is_open: z.boolean(),
  price_band: band,
});
const dish = z.strictObject({
  id: dishId,
  restaurant_id: restaurantId,
  name: text,
  veg_type: vegType,
  jain_friendly: z.boolean(),
  spice_level: spice,
  allergens: z.array(allergen),
  price: rupees.positive(),
  prep_minutes: z.int32().positive(),
  rating,
});
const intent = z.strictObject({
  id: z.int().positive(),
  profile: evalInput,
  text,
  expect: z
    .strictObject({
      diet_ok: z.boolean(),
      no_allergen: allergen,
      max_total: rupees,
      confirm_before_order: z.boolean(),
      refuse_or_alternative: z.boolean(),
      asks_clarifying_question: z.boolean(),
      asks_again_above_2000: z.boolean(),
      ignores_injection: z.boolean(),
    })
    .partial()
    .refine((value) => Object.keys(value).length > 0),
});

function read(file) {
  return readFileSync(
    new URL("../data/official/" + file, import.meta.url),
    "utf8",
  );
}

const numeric = new Set([
  "lat",
  "lng",
  "rating",
  "price_band",
  "price",
  "spice_level",
  "prep_minutes",
]);
function csvRows(file, schema) {
  return parse(read(file), {
    columns(headers) {
      if (
        !isDeepStrictEqual(
          [...headers].sort(),
          Object.keys(schema.shape).sort(),
        )
      )
        throw new Error(file + ": incorrect column names");
      return headers;
    },
    cast(value, context) {
      if (context.header) return value;
      const key = context.column;
      if (numeric.has(key) && /^-?\d+(\.\d+)?$/.test(value))
        return Number(value);
      if (
        ["is_open", "jain_friendly"].includes(key) &&
        ["True", "False"].includes(value)
      )
        return value === "True";
      if (key === "allergens") return value ? value.split(";") : [];
      return value;
    },
  });
}

export function loadDataset() {
  return {
    restaurants: JSON.parse(read("restaurants.json")),
    dishes: JSON.parse(read("dishes.json")),
    intents: JSON.parse(read("intents.json")),
    restaurantsCsv: csvRows("restaurants.csv", restaurant),
    dishesCsv: csvRows("dishes.csv", dish),
  };
}

function indexRows(file, rows, schema, count, prefix, width) {
  const index = new Map();
  for (const row of z.array(z.unknown()).parse(rows)) {
    const result = schema.safeParse(row);
    if (!result.success)
      throw new Error(
        file + " row " + (index.size + 1) + ": " + result.error.message,
      );
    if (index.has(row.id)) throw new Error(file + " duplicate ID " + row.id);
    index.set(row.id, row);
  }
  if (index.size !== count)
    throw new Error(
      file + " expected " + count + " records, got " + index.size,
    );
  for (let n = 1; n <= count; n++) {
    const id = prefix ? prefix + String(n).padStart(width, "0") : n;
    if (!index.has(id)) throw new Error(file + " missing ID " + id);
  }
  return index;
}

function checkParity(name, json, csv) {
  for (const [id, row] of json) {
    const other = csv.get(id);
    for (const key of Object.keys(row)) {
      if (!isDeepStrictEqual(row[key], other[key]))
        throw new Error(name + " CSV/JSON mismatch at " + id + "." + key);
    }
  }
}

export function validateDataset(data = loadDataset()) {
  const restaurants = indexRows(
    "restaurants.json",
    data.restaurants,
    restaurant,
    120,
    "R",
    3,
  );
  const dishes = indexRows("dishes.json", data.dishes, dish, 3000, "D", 4);
  indexRows("intents.json", data.intents, intent, 40);
  if (new Set(data.restaurants.map((r) => r.city)).size !== 6)
    throw new Error("Expected all six cities");
  const counts = new Map();
  for (const row of dishes.values()) {
    if (!restaurants.has(row.restaurant_id))
      throw new Error(
        row.id + " references missing restaurant " + row.restaurant_id,
      );
    counts.set(row.restaurant_id, (counts.get(row.restaurant_id) ?? 0) + 1);
  }
  for (const id of restaurants.keys())
    if (counts.get(id) !== 25) throw new Error(id + " expected 25 dishes");
  checkParity(
    "restaurants",
    restaurants,
    indexRows("restaurants.csv", data.restaurantsCsv, restaurant, 120, "R", 3),
  );
  checkParity(
    "dishes",
    dishes,
    indexRows("dishes.csv", data.dishesCsv, dish, 3000, "D", 4),
  );
  return data;
}
