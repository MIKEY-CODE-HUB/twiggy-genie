import { setTimeout as wait } from "node:timers/promises";
import { ServiceError } from "../errors.js";

// One process, one provider. No commerce or whole-turn retries. Delay the
// next independent model call, then stop admitting calls after repeated errors.
export function capacity({
  clock = Date.now,
  sleep = wait,
  perHour = 240,
} = {}) {
  let failures = 0,
    ready = 0,
    testing = false;
  const starts = [];
  return async function admit(signal, request) {
    const now = clock();
    while (starts.length && now - starts[0] >= 3600000) starts.shift();
    if (starts.length >= perHour)
      throw new ServiceError(
        429,
        "Hourly AI allowance reached. Manual ordering is available.",
        "AI_LIMIT",
      );
    if (failures >= 2 && (now < ready || testing))
      throw new ServiceError(
        503,
        "Gemini paused after repeated failures. Try later.",
        "GEMINI_CIRCUIT",
      );
    if (now < ready) await sleep(ready - now, undefined, { signal });
    signal?.throwIfAborted();
    if (failures >= 2 && (clock() < ready || testing))
      throw new ServiceError(
        503,
        "Gemini paused. Try later.",
        "GEMINI_CIRCUIT",
      );
    if (starts.length >= perHour)
      throw new ServiceError(429, "Hourly AI allowance reached.", "AI_LIMIT");
    const probe = failures >= 2;
    if (probe) testing = true;
    starts.push(clock());
    try {
      const value = await request();
      if (probe || failures < 2) {
        failures = 0;
        ready = 0;
      }
      return value;
    } catch (e) {
      if (
        [
          "GEMINI_QUOTA",
          "GEMINI_TIMEOUT",
          "GEMINI_UNAVAILABLE",
          "GEMINI_ERROR",
        ].includes(e.code)
      ) {
        failures++;
        ready =
          clock() +
          (failures >= 2 ? 60000 : e.code === "GEMINI_QUOTA" ? 5000 : 1500);
      }
      throw e;
    } finally {
      if (probe) testing = false;
    }
  };
}
