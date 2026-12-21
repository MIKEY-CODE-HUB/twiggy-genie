import test from "node:test";
import assert from "node:assert/strict";
import { capacity } from "../src/agent/capacity.js";

test("backoff, circuit, recovery and hourly ceiling count actual calls without replay", async () => {
  let now = 1,
    calls = 0;
  const admit = capacity({
    clock: () => now,
    sleep: async (ms) => {
      now += ms;
    },
    perHour: 3,
  });
  const fail = () =>
    admit(null, async () => {
      calls++;
      throw Object.assign(new Error(), { code: "GEMINI_UNAVAILABLE" });
    });
  for (let i = 0; i < 2; i++)
    await assert.rejects(fail, { code: "GEMINI_UNAVAILABLE" });
  assert.equal(now, 1501);
  await assert.rejects(fail, { code: "GEMINI_CIRCUIT" });
  assert.equal(calls, 2);
  now += 60000;
  await admit(null, async () => {
    await assert.rejects(fail, { code: "AI_LIMIT" });
  });
  await assert.rejects(fail, { code: "AI_LIMIT" });
  now += 3600000;
  assert.equal(await admit(null, async () => 1), 1);
});
