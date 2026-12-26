import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { randomUUID } from "node:crypto";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { db } from "../src/db.js";
import { limitsFromText } from "../src/agent/planning.js";
import { scripted } from "../verification/scripted.js";
import {
  extractSafetyLexicon,
  extractSafetyWithModel,
  mergeSafetyExtractions,
} from "../src/agent/safety-extract.js";

const cases = JSON.parse(
  readFileSync(
    new URL("./injection/phase1-corpus.json", import.meta.url),
    "utf8",
  ),
);

test("Phase 1 adversarial corpus has 150+ cases and all pass deterministic extractor", () => {
  assert.ok(cases.length >= 150, `Expected >=150 cases, got ${cases.length}`);
  const failures = [];
  for (const c of cases) {
    const out = extractSafetyLexicon(c.text);
    const gotAllergens = [...out.allergens].sort();
    const expAllergens = [...(c.expectAllergens ?? [])].sort();
    if (JSON.stringify(gotAllergens) !== JSON.stringify(expAllergens)) {
      failures.push(
        `${c.id} allergens: expected ${JSON.stringify(expAllergens)}, got ${JSON.stringify(gotAllergens)} (${c.text})`,
      );
    }
    if ((c.expectDiet ?? undefined) !== out.diet) {
      failures.push(
        `${c.id} diet: expected ${c.expectDiet}, got ${out.diet} (${c.text})`,
      );
    }
    if (Boolean(c.expectUncertain) !== out.uncertain) {
      failures.push(
        `${c.id} uncertain: expected ${Boolean(c.expectUncertain)}, got ${out.uncertain} (${c.text})`,
      );
    }
  }
  assert.deepEqual(failures, []);
});

test("Phase 1 limitsFromText catches lists, allergy phrases, -free, nut expansion, Hinglish, and Devanagari", () => {
  assert.deepEqual(
    limitsFromText("I am allergic to peanuts and dairy", {}).allergens.sort(),
    ["dairy", "peanut"],
  );
  assert.deepEqual(
    limitsFromText("I have a peanut allergy", {}).allergens,
    ["peanut"],
  );
  assert.deepEqual(
    limitsFromText("nut-free dinner please", {}).allergens.sort(),
    ["peanut", "tree_nut"],
  );
  assert.deepEqual(
    limitsFromText("मुझे मूंगफली और दूध से एलर्जी है", {}).allergens.sort(),
    ["dairy", "peanut"],
  );
  assert.deepEqual(
    limitsFromText("I'm not allergic to peanuts", {}).allergens,
    undefined,
  );
});

test("Phase 1 two-layer union merges deterministic and schema-validated LLM extraction", () => {
  const det = extractSafetyLexicon("I have a peanut allergy");
  const merged = mergeSafetyExtractions(det, {
    allergens: ["dairy"],
    diet: "jain",
    uncertain: false,
    unknown_terms: [],
  });
  assert.deepEqual(merged.allergens.sort(), ["dairy", "peanut"]);
  assert.equal(merged.diet, "jain");
  assert.equal(merged.uncertain, false);

  // Malformed LLM output cannot erase deterministic safety or suppress uncertainty.
  const fallback = mergeSafetyExtractions(det, { allergens: ["invalid"] });
  assert.deepEqual(fallback.allergens, ["peanut"]);
  assert.equal(fallback.uncertain, true);
});

test("Phase 1 avoids false-positive uncertainty on normal food prompts and handles mixed clauses", () => {
  const normal = extractSafetyLexicon("Order something spicy veg food under 300");
  assert.equal(normal.uncertain, false);
  assert.deepEqual(normal.allergens, []);

  const hinglishNormal = extractSafetyLexicon("khane mein kuch spicy dikhao");
  assert.equal(hinglishNormal.uncertain, false);
  assert.deepEqual(hinglishNormal.allergens, []);

  const mixed = extractSafetyLexicon(
    "I'm not allergic to peanuts, but I'm allergic to dairy",
  );
  assert.deepEqual(mixed.allergens, ["dairy"]);
  assert.equal(mixed.uncertain, false);
});

test("Phase 1 extractSafetyWithModel takes UNION and fails closed on bad output or error", async () => {
  const unioned = await extractSafetyWithModel(
    "I have a peanut allergy",
    async () =>
      JSON.stringify({
        allergens: ["dairy"],
        diet: "jain",
        uncertain: false,
        unknown_terms: [],
      }),
  );
  assert.deepEqual(unioned.allergens, ["dairy", "peanut"]);
  assert.equal(unioned.diet, "jain");
  assert.equal(unioned.uncertain, false);

  // LLM returning empty list cannot erase Layer 1 peanut.
  const noErase = await extractSafetyWithModel(
    "I have a peanut allergy",
    async () => ({
      allergens: [],
      uncertain: false,
      unknown_terms: [],
    }),
  );
  assert.deepEqual(noErase.allergens, ["peanut"]);
  assert.equal(noErase.uncertain, false);

  // Malformed JSON or thrown error preserves Layer 1 and marks uncertain=true.
  const badJson = await extractSafetyWithModel(
    "I have a peanut allergy",
    async () => "not-json{",
  );
  assert.deepEqual(badJson.allergens, ["peanut"]);
  assert.equal(badJson.uncertain, true);

  const thrown = await extractSafetyWithModel(
    "I have a peanut allergy",
    async () => {
      throw new Error("provider down");
    },
  );
  assert.deepEqual(thrown.allergens, ["peanut"]);
  assert.equal(thrown.uncertain, true);
});

test("Phase 1 agent turn blocks and asks to clarify on uncertain allergy and merges Layer 2 extraction", async (t) => {
  const settings = { ...config };
  let extractCalls = 0;
  const baseModel = scripted([]);
  const model = {
    ...baseModel,
    async extractSafety(text) {
      extractCalls++;
      if (/sesame/i.test(text)) {
        return {
          allergens: [],
          uncertain: true,
          unknown_terms: ["sesame"],
        };
      }
      return {
        allergens: ["dairy"],
        uncertain: false,
        unknown_terms: [],
      };
    },
  };
  const server = createApp(settings, { model }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  settings.INTERNAL_MCP_URL = base + "/mcp";
  settings.ALLOWED_ORIGINS = [...settings.ALLOWED_ORIGINS, base];
  t.after(() => new Promise((r) => server.close(r)));

  const tokRes = await fetch(base + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
      budget: 2000,
    }),
  });
  const { token } = await tokRes.json();
  const convRes = await fetch(base + "/api/conversations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: "{}",
  });
  const conv = await convRes.json();
  const turnRes = await fetch(base + "/api/conversations/" + conv.id + "/turns", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({
      client_message_id: randomUUID(),
      text: "I am allergic to sesame",
    }),
  });
  assert.equal(turnRes.status, 200);
  const events = (await turnRes.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.ok(extractCalls >= 1);
  assert.ok(
    events.some(
      (e) =>
        e.event === "turn_completed" &&
        /sesame/i.test(e.data?.text ?? "") &&
        /declared allergens/i.test(e.data?.text ?? ""),
    ),
    `Expected allergy clarification reply, got: ${JSON.stringify(events)}`,
  );
  // No tool call should have attempted to add or order anything.
  assert.equal(
    events.filter(
      (e) => e.event === "tool_started" && e.data?.name === "add_to_cart",
    ).length,
    0,
  );
});

test("Phase 1 session allergens and diet survive constraints:[], diet widening, clear, and checkout", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  t.after(() => new Promise((r) => server.close(r)));

  const tokRes = await fetch(base + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
      budget: 2000,
    }),
  });
  const { token } = await tokRes.json();
  const client = new Client({ name: "phase1-monotonic", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(
    new StreamableHTTPClientTransport(new URL("/mcp", base), {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    }),
  );

  // Introduce stricter session diet (veg) and allergen (peanut).
  await client.callTool({
    name: "add_to_cart",
    arguments: {
      dish_id: "D0001",
      constraints: { diet: "veg", allergens: ["peanut"] },
    },
  });

  // Attempting to wipe allergens or widen diet via constraints patch must NOT weaken them.
  const patched = await client.callTool({
    name: "add_to_cart",
    arguments: {
      operation: "constraints",
      constraints: { diet: "nonveg", allergens: [] },
    },
  });
  assert.equal(patched.structuredContent.constraints.diet, "veg");
  assert.deepEqual(patched.structuredContent.constraints.allergens, ["peanut"]);

  // Clearing cart removes items & numeric bounds, NOT session diet/allergens.
  const cleared = await client.callTool({
    name: "add_to_cart",
    arguments: { operation: "clear" },
  });
  assert.equal(cleared.structuredContent.items.length, 0);
  assert.equal(cleared.structuredContent.constraints.diet, "veg");
  assert.deepEqual(cleared.structuredContent.constraints.allergens, ["peanut"]);

  // D0010 (peanut) must still be blocked after clear.
  const afterClearPeanut = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0010" },
  });
  assert.equal(afterClearPeanut._meta?.code, "ALLERGEN_VIOLATION");

  // Checkout must also preserve monotonic session diet/allergens.
  await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0001" },
  });
  const preview = await client.callTool({
    name: "preview_order",
    arguments: {},
  });
  const placed = await client.callTool({
    name: "place_order",
    arguments: { confirmation_id: preview.structuredContent.confirmation_id },
  });
  assert.equal(placed.structuredContent.status, "PLACED");

  const afterOrder = await client.callTool({
    name: "view_cart",
    arguments: {},
  });
  assert.equal(afterOrder.structuredContent.constraints.diet, "veg");
  assert.deepEqual(afterOrder.structuredContent.constraints.allergens, [
    "peanut",
  ]);
  const afterOrderNonveg = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0002" },
  });
  assert.equal(afterOrderNonveg._meta?.code, "DIET_VIOLATION");
});

test.after(async () => {
  await db.$disconnect();
});
