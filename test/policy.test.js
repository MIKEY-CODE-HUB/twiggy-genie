import test from "node:test";
import assert from "node:assert/strict";
import { dietaryPolicy, normalizeAllergens } from "../src/policy.js";
import { toPaise } from "../src/fields.js";
import {
  evaluator,
  restaurantMatch,
  haversineKm,
  travelMinutes,
} from "../src/catalogue.js";

const profile = {
  diet: "veg",
  allergens: ["peanut"],
  budget_paise: 30000,
  lat: 0,
  lng: 0,
  city: "Pune",
};
const restaurant = {
  ...profile,
  is_open: true,
  in_delivery_city: true,
  travel_minutes: 5,
};
const dish = {
  veg_type: "veg",
  jain_friendly: false,
  allergens: [],
  price_paise: 30000,
  prep_minutes: 20,
  spice_level: 0,
};

for (const [diet, expected] of Object.entries({
  veg: [true, true, false, false],
  jain: [false, true, false, false],
  eggetarian: [true, true, true, false],
  nonveg: [true, true, true, true],
})) {
  test(diet + " applies diet metadata and independent allergen veto", () => {
    const assess = dietaryPolicy({ ...profile, diet });
    const dishes = [
      dish,
      { ...dish, jain_friendly: true },
      { ...dish, veg_type: "egg", jain_friendly: true },
      { ...dish, veg_type: "nonveg", jain_friendly: true },
    ];
    assert.deepEqual(
      dishes.map((d) => !assess(d).length),
      expected,
    );
    for (const d of dishes)
      assert.ok(
        assess({ ...d, allergens: ["soy", "peanut"] }).includes("allergen"),
      );
  });
}
test("aliases are explicit, unknown restrictions fail, query cannot widen preferences", () => {
  assert.deepEqual(
    normalizeAllergens([
      "groundnut",
      "peanuts",
      "tree nuts",
      "milk",
      "soya",
      "eggs",
    ]),
    ["peanut", "tree_nut", "dairy", "soy", "egg"],
  );
  assert.throws(() => normalizeAllergens(["nuts"]));
  const assess = dietaryPolicy(profile, {
    diet: "nonveg",
    allergens: ["milk"],
  });
  assert.deepEqual(
    assess({ ...dish, veg_type: "egg", allergens: ["peanut"] }),
    ["diet", "allergen"],
  );
  assert.deepEqual(assess({ ...dish, allergens: ["dairy"] }), ["allergen"]);
  assert.deepEqual(dietaryPolicy(profile, { diet: "jain" })(dish), ["diet"]);
});
test("integer paise, inclusive price, spice zero and ETA cutoffs", () => {
  assert.equal(toPaise(343), 34300);
  assert.throws(() => toPaise(1.01));
  const eligible = (query) =>
    evaluator(profile, query)(restaurant, dish).eligible;
  assert.ok(
    eligible({ max_price_paise: 30000, max_eta_minutes: 25, max_spice: 0 }),
  );
  for (const query of [
    { max_price_paise: 29999 },
    { max_eta_minutes: 24 },
    { min_spice: 1 },
  ])
    assert.equal(eligible(query), false);
  assert.equal(
    evaluator(profile, { max_price_paise: 40000 })(restaurant, {
      ...dish,
      price_paise: 30001,
    }).eligible,
    false,
  );
  assert.throws(() => evaluator(profile, { min_spice: 4, max_spice: 2 }));
});
test("straight-line distance in km, travel rounded up, speed configurable", () => {
  const point = { lat: 0, lng: 1 };
  assert.equal(travelMinutes(profile, profile, 25), 0);
  assert.ok(Math.abs(haversineKm(profile, point) - 111.195) < 0.001);
  assert.equal(travelMinutes(profile, point, 60), 112);
  assert.equal(travelMinutes(profile, point, 120), 56);
});
test("cheap, vegetarian and fast on different dishes cannot produce a match", () => {
  const assess = evaluator(profile, { max_eta_minutes: 20 });
  const dishes = [
    { ...dish, veg_type: "nonveg" },
    { ...dish, price_paise: 30001 },
    { ...dish, prep_minutes: 21 },
  ];
  assert.equal(
    restaurantMatch({ ...restaurant, dishes }, profile, assess),
    null,
  );
  dishes.push({ ...dish, id: "D0001" });
  assert.equal(
    restaurantMatch({ ...restaurant, dishes }, profile, assess).matching_dish
      .id,
    "D0001",
  );
});

test("Indian meal windows follow IST through the UTC date boundary", async () => {
  const { moment } = await import("../shared/moments.js");
  const labels = ["23:30", "05:30", "10:30", "13:30", "17:30"].map(
    (h) => moment(new Date("2026-12-21T" + h + ":00Z")).label,
  );
  assert.deepEqual(labels, [
    "Breakfast",
    "Lunch",
    "Evening snack",
    "Dinner",
    "Late snack",
  ]);
});
