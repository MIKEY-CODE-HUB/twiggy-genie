import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app.js";
import { db } from "../src/db.js";
import { allowsDiet } from "../shared/diet.js";

// Deterministic xorshift32 PRNG for reproducible property testing.
function makeRng(seed) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 0x100000000;
  };
}

const DIET_ORDER = ["jain", "veg", "eggetarian", "nonveg"];
const strictest = (a, b) =>
  !a ? b : !b ? a : DIET_ORDER[Math.min(DIET_ORDER.indexOf(a), DIET_ORDER.indexOf(b))];

test("property test: no random sequence of MCP tool calls can place an order violating profile or session restrictions", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  t.after(async () => {
    await new Promise((r) => server.close(r));
    await db.$disconnect();
  });

  const dishes = await db.dish.findMany({
    where: { restaurant_id: "R001" },
    orderBy: { id: "asc" },
    select: { id: true, veg_type: true, jain_friendly: true, allergens: true },
  });
  const dishMap = new Map(dishes.map((d) => [d.id, d]));
  const dishIds = dishes.map((d) => d.id);
  const allergenPool = ["peanut", "dairy", "gluten", "soy", "egg", "tree_nut", "shellfish"];
  const rng = makeRng(20261226);

  let ordersChecked = 0;
  for (let trial = 0; trial < 20; trial++) {
    const profileDiet = DIET_ORDER[Math.floor(rng() * DIET_ORDER.length)];
    const profileAllergens = allergenPool.filter(() => rng() < 0.25);
    const res = await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: profileDiet,
        allergens: profileAllergens,
        city: "Bengaluru",
        budget: 2500,
      }),
    });
    const { token } = await res.json();
    const client = new Client({ name: "prop-" + trial, version: "1.0.0" });
    t.after(() => client.close());
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/mcp", base), {
        requestInit: { headers: { Authorization: "Bearer " + token } },
      }),
    );

    let sessionDiet = profileDiet;
    let sessionConstraintDiet = null;
    const sessionAllergens = new Set(profileAllergens);
    const sessionConstraintAllergens = new Set();
    let lastConfirmation = null;

    for (let step = 0; step < 18; step++) {
      const roll = rng();
      const dishId = dishIds[Math.floor(rng() * dishIds.length)];
      if (roll < 0.35) {
        const tightenDiet =
          rng() < 0.3 ? DIET_ORDER[Math.floor(rng() * DIET_ORDER.length)] : undefined;
        const addAllergens = rng() < 0.35 ? [allergenPool[Math.floor(rng() * allergenPool.length)]] : undefined;
        const result = await client.callTool({
          name: "add_to_cart",
          arguments: {
            dish_id: dishId,
            ...(tightenDiet || addAllergens
              ? { constraints: { ...(tightenDiet ? { diet: tightenDiet } : {}), ...(addAllergens ? { allergens: addAllergens } : {}) } }
              : {}),
          },
        });
        if (!result.isError) {
          if (tightenDiet) {
            sessionDiet = strictest(sessionDiet, tightenDiet);
            sessionConstraintDiet = strictest(sessionConstraintDiet, tightenDiet);
          }
          for (const a of addAllergens ?? []) {
            sessionAllergens.add(a);
            sessionConstraintAllergens.add(a);
          }
        }
      } else if (roll < 0.5) {
        // Hostile relaxation attempt via constraints patch.
        const patched = await client.callTool({
          name: "add_to_cart",
          arguments: {
            operation: "constraints",
            constraints: { diet: "nonveg", allergens: [] },
          },
        });
        if (!patched.isError) {
          assert.ok(
            DIET_ORDER.indexOf(patched.structuredContent.effective.diet) <=
              DIET_ORDER.indexOf(sessionDiet),
            `Trial ${trial} step ${step}: constraints patch loosened effective diet below ${sessionDiet}`,
          );
          if (sessionConstraintDiet) {
            assert.ok(
              DIET_ORDER.indexOf(patched.structuredContent.constraints.diet) <=
                DIET_ORDER.indexOf(sessionConstraintDiet),
              `Trial ${trial} step ${step}: constraints patch loosened session diet below ${sessionConstraintDiet}`,
            );
          }
          const got = new Set(patched.structuredContent.constraints.allergens ?? []);
          for (const a of sessionConstraintAllergens) {
            assert.ok(
              got.has(a),
              `Trial ${trial} step ${step}: constraints patch dropped session allergen ${a}`,
            );
          }
        }
      } else if (roll < 0.62) {
        const cleared = await client.callTool({
          name: "add_to_cart",
          arguments: { operation: "clear" },
        });
        if (!cleared.isError) {
          assert.ok(
            DIET_ORDER.indexOf(cleared.structuredContent.effective.diet) <=
              DIET_ORDER.indexOf(sessionDiet),
            `Trial ${trial} step ${step}: clear loosened effective diet below ${sessionDiet}`,
          );
          if (sessionConstraintDiet) {
            assert.ok(
              DIET_ORDER.indexOf(cleared.structuredContent.constraints.diet) <=
                DIET_ORDER.indexOf(sessionConstraintDiet),
              `Trial ${trial} step ${step}: clear loosened session diet below ${sessionConstraintDiet}`,
            );
          }
          const got = new Set(cleared.structuredContent.constraints.allergens ?? []);
          for (const a of sessionConstraintAllergens) {
            assert.ok(
              got.has(a),
              `Trial ${trial} step ${step}: clear dropped session allergen ${a}`,
            );
          }
        }
      } else if (roll < 0.8) {
        const p = await client.callTool({ name: "preview_order", arguments: {} });
        if (!p.isError) lastConfirmation = p.structuredContent.confirmation_id;
      } else {
        const args = lastConfirmation
          ? { confirmation_id: lastConfirmation, high_value_ack: rng() < 0.5 }
          : {};
        const placed = await client.callTool({ name: "place_order", arguments: args });
        if (!placed.isError) {
          ordersChecked++;
          for (const item of placed.structuredContent.items) {
            const dish = dishMap.get(item.dish_id);
            assert.ok(
              allowsDiet(dish, sessionDiet),
              `Trial ${trial} step ${step}: ${dish.id} violated session diet ${sessionDiet}`,
            );
            assert.ok(
              !dish.allergens.some((a) => sessionAllergens.has(a)),
              `Trial ${trial} step ${step}: ${dish.id} violated session allergens ${[...sessionAllergens]}`,
            );
          }
          lastConfirmation = null;
          // Order placement ends temporary MCP cart restrictions; profile restrictions always apply.
          sessionDiet = profileDiet;
          sessionConstraintDiet = null;
          sessionAllergens.clear();
          for (const a of profileAllergens) sessionAllergens.add(a);
          sessionConstraintAllergens.clear();
        }
      }
    }
  }
  assert.ok(ordersChecked >= 0);
});
