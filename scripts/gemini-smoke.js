import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { config } from "../src/config.js";
import { db } from "../src/db.js";
import { gemini } from "../src/agent/gemini.js";
import { createApp } from "../src/app.js";

const provider = gemini(config);
let server;
try {
  if (!provider) {
    console.error(
      "LIVE GEMINI BLOCKED. Set GEMINI_API_KEY in the server .env. Model:",
      config.GEMINI_MODEL,
    );
    process.exitCode = 2;
  } else {
    console.log("Verified model", await provider.check());
    let rounds = 0;
    const model = {
      name: provider.name,
      generate: (input) => {
        if (++rounds > 6) throw new Error("Smoke limit reached");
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
    for (const text of [
      "Show the eligible menu at R001. Do not add anything.",
      "Ab D0001 cart mein add karo aur preview dikhao.",
    ]) {
      const response = await post("conversations/" + chat.id + "/turns", {
        text,
        client_message_id: randomUUID(),
      });
      const events = (await response.text())
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
      const run = await db.agentRun.findUniqueOrThrow({
        where: { id: events[0].data.run_id },
      });
      const tools = events
        .filter((e) => e.event === "tool_completed")
        .map((e) => e.data.name);
      console.log({
        status: run.status,
        code: run.error_code,
        model: run.model,
        usage: run.usage,
        tools,
      });
      if (
        run.status !== "DONE" ||
        tools.includes("place_order") ||
        !(text.startsWith("Show")
          ? tools.includes("get_menu")
          : tools.includes("add_to_cart") && tools.includes("preview_order"))
      )
        throw new Error("Unexpected outcome");
    }
  }
} catch (error) {
  console.error(
    "Live smoke did not pass.",
    error.status ?? "Check model access and configuration.",
  );
  process.exitCode = 1;
} finally {
  server?.close();
  await db.$disconnect();
}
