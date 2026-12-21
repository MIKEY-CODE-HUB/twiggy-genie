import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { SmokeError, verifyTurn } from "../verification/gemini-evidence.js";
import { config } from "../src/config.js";
import { db } from "../src/db.js";
import { gemini } from "../src/agent/gemini.js";
import { createApp } from "../src/app.js";
import { ServiceError } from "../src/errors.js";

const provider = gemini(config);
const started = performance.now();
const limit = Number(process.env.GEMINI_SMOKE_LIMIT ?? 6);
let lookups = 0;
let generations = 0;
let server;

try {
  if (!provider) {
    console.error(
      "LIVE GEMINI BLOCKED. Set GEMINI_API_KEY in the server .env. Model:",
      config.GEMINI_MODEL,
    );
    process.exitCode = 2;
  } else {
    if (!Number.isInteger(limit) || limit < 1 || limit > 6)
      throw new SmokeError("GEMINI_SMOKE_LIMIT must be between 1 and 6.");
    lookups++;
    console.log("Verified model", await provider.check());
    const model = {
      name: provider.name,
      generate: (input) => {
        if (generations >= limit)
          throw new ServiceError(
            429,
            "Smoke generation limit reached.",
            "SMOKE_GENERATION_LIMIT",
          );
        generations++;
        return provider.generate(input);
      },
    };
    const settings = { ...config };
    server = createApp(settings, { model }).listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    settings.INTERNAL_MCP_URL = base + "/mcp";
    let token;
    async function post(path, body) {
      const response = await fetch(base + "/api/" + path, {
        method: "POST",
        signal: AbortSignal.timeout(60000),
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error("HTTP error");
      return response;
    }
    token = (
      await (
        await post("eval/token", {
          diet: "veg",
          city: "Bengaluru",
          allergens: ["peanut"],
        })
      ).json()
    ).token;
    const chat = await (await post("conversations", {})).json();
    for (const [step, text] of [
      [
        "menu",
        "Show the eligible Mysore Masala Dosa options on the menu at Chaat Hub 1 (R001), including D0001. Do not add anything.",
      ],
      [
        "preview",
        "Ab D0001 ki ek plate cart mein add karo aur preview dikhao. Dono steps isi reply mein karo, order place mat karna.",
      ],
    ]) {
      const response = await post("conversations/" + chat.id + "/turns", {
        text,
        client_message_id: randomUUID(),
      });
      const events = (await response.text())
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
      const verified = await verifyTurn({
        conversationId: chat.id,
        step,
        model: provider.name,
        events,
        report: console.log,
      });
      console.log("Verified", verified);
    }
  }
} catch (error) {
  console.error(
    "Live smoke did not pass.",
    error instanceof SmokeError
      ? error.message
      : error.code?.startsWith?.("GEMINI_")
        ? error.code
        : "Check the provider and local server.",
  );
  process.exitCode = 1;
} finally {
  console.log({
    configuredModel: config.GEMINI_MODEL,
    lookups,
    generations,
    elapsed_ms: Math.round(performance.now() - started),
  });
  server?.close();
  await db.$disconnect();
}
