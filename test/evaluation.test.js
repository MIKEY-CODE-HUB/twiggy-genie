import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { score, inspectMeal, feasible } from "../scripts/eval/score.js";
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
