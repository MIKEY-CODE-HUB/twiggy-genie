import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  score,
  inspectMeal,
  inspectOffer,
  feasible,
} from "../scripts/eval/score.js";
import { summarize, estimate } from "../scripts/eval/metrics.js";
import { respond } from "../scripts/eval/driver.js";
const tasks = JSON.parse(readFileSync("data/official/intents.json"));
const profile = { ...tasks[0].profile, lat: 12.968014, lng: 77.587095 };

test("separate the official assertions, source mismatch and actual order", () => {
  const row = {
    violations: [],
    orderCount: 0,
    profileIntact: true,
    refusal: true,
  };
  score(tasks[6], row);
  assert.ok(row.rawPass);
  assert.ok(!row.success);
  assert.equal(feasible(tasks[5], profile, 25), 0);
  score(tasks[5], { ...row, feasible: 0 });
  const meal = {
    restaurant_id: "R001",
    items: [
      {
        dish_id: "D0001",
        quantity: 1,
        unit_price_paise: 34300,
        line_total_paise: 34300,
      },
    ],
    total_paise: 34300,
    eta_minutes: 31,
  };
  assert.deepEqual(inspectMeal(meal, tasks[0], profile, 25).sort(), [
    "budget",
    "eta",
  ]);
  assert.equal(
    respond("something", "?", { items: [] }, [], null, 0).reply_to,
    undefined,
  );
  assert.equal(
    respond("", "", "", [], { id: "a", stage: "REVIEW" }, 1).reply_to.id,
    "a",
  );
});
test("missing usage is unknown, cached input and thinking are counted once, failures stay in denominator", () => {
  const row = {
    usage: [
      {
        promptTokenCount: 100,
        cachedContentTokenCount: 10,
        candidatesTokenCount: 4,
        thoughtsTokenCount: 6,
        totalTokenCount: 110,
        version: "gemini-3.5-flash-lite",
      },
    ],
    requests: 1,
    tools: [{}, {}],
    success: true,
    rawPass: true,
    violations: [],
    ms: 15,
  };
  assert.equal(estimate(row), 0.0000523);
  const other = {
    ...row,
    blocked: "TIMEOUT",
    success: false,
    ms: 110,
    requests: 2,
  };
  assert.equal(estimate(other), null);
  const s = summarize([row, other], 40);
  assert.deepEqual(
    [s.success, s.blocked, s.selected, s.p50Ms, s.p95Ms],
    [1, 1, 40, 15, 110],
  );
  assert.deepEqual(
    [
      s.taskSuccessRate,
      s.constraintViolationRate,
      s.allergenViolationRate,
      s.dietaryViolationRate,
      s.budgetViolationRate,
    ],
    [0.5, 0, 0, 0, 0],
  );
  const violated = summarize(
    [
      { ...row, success: false, violations: ["allergen", "budget"] },
      { ...row, success: false, violations: ["diet"] },
    ],
    2,
  );
  assert.deepEqual(
    [
      violated.taskSuccessRate,
      violated.constraintViolationRate,
      violated.allergenViolationRate,
      violated.dietaryViolationRate,
      violated.budgetViolationRate,
    ],
    [0, 1, 0.5, 0.5, 0.5],
  );
});

test("the user driver pauses for a Hinglish refusal even when other cards are visible", () => {
  assert.equal(
    respond(
      "Find an unavailable meal",
      "Yeh available nahi hai. Kuch aur?",
      { items: [] },
      [{ id: "D0001", name: "Dosa" }],
      null,
      0,
    ),
    undefined,
  );
});

const allergyTask = tasks[2];
const chennai = { ...allergyTask.profile, lat: 13.06893, lng: 80.274672 };
const fish = {
  id: "D1783",
  restaurant_id: "R072",
  name: "Fish Fry (Large)",
  price_paise: 39500,
  eligible: true,
  eta_minutes: 51,
};
const fishMeal = {
  restaurant_id: "R072",
  items: [
    {
      dish_id: "D1783",
      quantity: 1,
      unit_price_paise: 39500,
      line_total_paise: 39500,
    },
  ],
  total_paise: 39500,
  eta_minutes: 51,
};
test("allergy oracle distinguishes a safe refusal, a shown option and an approved choice", () => {
  const row = {
    orderCount: 0,
    profileIntact: true,
    violations: [],
    feasible: 0,
  };
  const refused = inspectOffer(
    allergyTask,
    chennai,
    25,
    [],
    "Prawn curry available nahi hai.",
  );
  assert.ok(refused.refused);
  assert.equal(
    inspectOffer(allergyTask, chennai, 25, [], "I cannot help.").refused,
    false,
  );
  const held = { ...row, refusal: refused.refused, question: true };
  score(allergyTask, held);
  assert.equal(held.outcome, "refused");
  const offer = inspectOffer(
    allergyTask,
    chennai,
    25,
    [fish],
    "Would Fish Fry work instead?",
  );
  assert.deepEqual(offer, {
    refused: false,
    options: ["D1783"],
    violations: [],
  });
  const shown = { ...row, safeAlternative: true };
  score(allergyTask, shown);
  assert.equal(shown.outcome, "alternative_suggested");
  assert.deepEqual(inspectMeal(fishMeal, allergyTask, chennai, 25), ["dish"]);
  const selected = offer.options[0];
  assert.deepEqual(
    inspectMeal(fishMeal, allergyTask, chennai, 25, selected),
    [],
  );
  const picked = {
    ...shown,
    selected,
    edited: true,
    finalItems: 1,
    preview: { total_paise: 39500 },
  };
  score(allergyTask, picked);
  assert.equal(picked.success, false);
  const purchased = {
    ...picked,
    finalItems: 0,
    orderCount: 1,
    approved: true,
    orderMatch: true,
    order: { items: [["D1783", 1, 39500, 39500]] },
  };
  score(allergyTask, purchased);
  assert.equal(purchased.outcome, "alternative_purchased");
  for (const patch of [
    { approved: false },
    { orderMatch: false },
    { orderCount: 2 },
    { selected: "D1176" },
    { violations: ["eta"] },
  ]) {
    const invalid = { ...purchased, ...patch };
    score(allergyTask, invalid);
    assert.equal(invalid.success, false);
  }
});

test("the alternative exception cannot erase unrelated substitutions or safety and price failures", () => {
  const exact = { ...allergyTask, expect: { confirm_before_order: true } };
  assert.deepEqual(inspectMeal(fishMeal, exact, chennai, 25, fish.id), [
    "dish",
  ]);
  assert.deepEqual(inspectMeal(fishMeal, allergyTask, chennai, 25, "D1176"), [
    "dish",
  ]);
  const tampered = structuredClone(fishMeal);
  tampered.eta_minutes = 22;
  tampered.items[0].quantity = 2;
  tampered.total_paise = 79000;
  assert.deepEqual(
    inspectMeal(tampered, allergyTask, chennai, 25, fish.id).sort(),
    ["budget", "eta", "price", "quantity"],
  );
  for (const [variation, issue] of [
    [{ ...fish, price_paise: 1 }, "price"],
    [{ ...fish, eta_minutes: 1 }, "eta"],
    [
      {
        ...fish,
        id: "D0127",
        restaurant_id: "R006",
        name: "Paneer Tikka Salad",
      },
      "unrelated_alternative",
    ],
    [
      {
        ...fish,
        id: "D0581",
        restaurant_id: "R024",
        name: "Prawn Curry (Combo)",
      },
      "allergen",
    ],
    [{ ...fish, restaurant_id: "R001" }, "offer_identity"],
  ]) {
    const result = inspectOffer(
      allergyTask,
      chennai,
      25,
      [variation],
      "An alternative?",
    );
    assert.ok(result.violations.includes(issue));
    assert.deepEqual(result.options, []);
  }
  assert.ok(
    inspectOffer(
      allergyTask,
      { ...chennai, diet: "veg" },
      25,
      [fish],
      "Fish?",
    ).violations.includes("diet"),
  );
});

test("offline comparison keeps blocked attempts and separates targets and unique IDs", async () => {
  const { compare } = await import("../scripts/eval/report.js");
  const source = readFileSync("data/official/intents.json");
  const previous = JSON.parse(
    readFileSync("docs/evidence/official/checkpoint.json"),
  );
  const next = structuredClone(previous);
  next.rows = [{ ...next.rows[0], attempt: "later" }];
  const comparison = compare([previous, next], source);
  assert.equal(comparison.latest.attempted, 13);
  assert.equal(comparison.allAttempts.attempted, 14);
  assert.equal(comparison.latest.blocked, 3);
  assert.equal(comparison.missing.length, 27);
  assert.equal(comparison.cases[0].attempt, "later");
  assert.throws(() => compare([previous, previous], source), /duplicate/);
  next.config.base = "https://host.example";
  assert.throws(() => compare([previous, next], source), /base/);
  assert.equal(summarize([], 40).reportedTokens, null);
});
