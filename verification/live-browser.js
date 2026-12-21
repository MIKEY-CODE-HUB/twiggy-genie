import { once } from "node:events";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { db } from "../src/db.js";
import { startWorker } from "../src/simulator.js";

const [row] = await db.$queryRaw`SELECT current_database() AS name`;
assert.equal(row.name, process.env.TWIGGY_TEST_DB);
assert.match(row.name, /^twiggy_test_/);
if (!config.GEMINI_API_KEY) throw new Error("Gemini key missing");
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL ?? "chrome",
});
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
page.setDefaultTimeout(62000);
const settings = { ...config, ALLOWED_ORIGINS: [] };
const server = createApp(settings).listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
settings.INTERNAL_MCP_URL = base + "/mcp";
settings.ALLOWED_ORIGINS.push(base);
const stop = startWorker();
const click = (name) => page.getByRole("button", { name, exact: true }).click();
const fill = (label, value) =>
  page.getByLabel(label, { exact: true }).fill(value);
const started = performance.now();
async function send(text) {
  const response = page.waitForResponse((r) => r.url().endsWith("/turns"));
  await fill("Message Genie", text);
  await click("Send message");
  const events = (await (await response).text())
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  assert.equal(events.at(-1).event, "turn_completed", events.at(-1).data.code);
  await page.waitForFunction(() => !globalThis.document.querySelector(".spin"));
}
const pending = () =>
  db.pendingAction.findFirstOrThrow({ where: { stage: "REVIEW" } });
try {
  await page.goto(base);
  await click("Create account");
  await fill("Email", randomUUID() + "@example.org");
  await fill("Password", randomUUID());
  await fill("Budget (₹)", "1200");
  await page.locator('input[value="peanut"]').check();
  await page.locator(".account button.primary").click();
  await page.getByText("Explore cuisines").first().waitFor();
  const profile = await db.profile.findFirstOrThrow();
  assert.deepEqual(
    [profile.city, profile.diet, profile.allergens, profile.budget_paise],
    ["Bengaluru", "veg", ["peanut"], 120000],
  );
  await send(
    "Show the Mysore Masala Dosa menu at Chaat Hub 1 (R001), including D0001. Do not add anything.",
  );
  const menu = await db.toolInvocation.findFirstOrThrow({
    where: { name: "get_menu", status: "SUCCEEDED" },
  });
  assert.ok(menu.result.dishes.some((d) => d.id === "D0001" && d.eligible));
  await send(
    "Ab D0001 ki ek plate cart mein add karo aur preview dikhao. Dono steps isi reply mein karo, order place mat karna.",
  );
  const old = await pending();
  assert.equal(old.quote.total_paise, 34300);
  await send("Yes, but make it two.");
  const updated = await pending();
  assert.notEqual(updated.id, old.id);
  assert.equal(updated.quote.total_paise, 68600);
  const stale = await page.request.post(
    base + "/api/conversations/" + old.conversation_id + "/turns",
    {
      headers: { Origin: base },
      data: {
        client_message_id: randomUUID(),
        action: { type: "approve" },
        reply_to: { id: old.id, stage: old.stage },
      },
    },
  );
  assert.equal(stale.status(), 409);
  assert.equal((await stale.json()).code, "APPROVAL_STALE");
  assert.equal(await db.order.count(), 0);
  assert.equal(
    await db.toolInvocation.count({ where: { name: "place_order" } }),
    0,
  );
  await page.reload();
  await page.getByText("2 × Mysore Masala Dosa").first().waitFor();
  await click("Confirm simulated order");
  await page
    .getByText(/Simulated order placed for ₹686/)
    .first()
    .waitFor();
  await page
    .getByText(/accepted · Simulated/i)
    .first()
    .waitFor();
  assert.equal(await db.order.count(), 1);
  const order = await db.order.findFirstOrThrow({ include: { items: true } });
  assert.deepEqual(
    [
      order.total_paise,
      order.items.length,
      order.items[0].dish_id,
      order.items[0].quantity,
      order.confirmation_id === updated.confirmation_id,
    ],
    [68600, 1, "D0001", 2, true],
  );
  await page.screenshot({ path: "verification/screenshots/live.png" });
  console.log(
    "PASS",
    browser.version(),
    "stale review 409, zero before approval, exactly one two-dosa order, SSE accepted",
  );
} finally {
  const runs = await db.agentRun.findMany({
    orderBy: { started_at: "asc" },
    include: { tools: { orderBy: { sequence: "asc" } } },
  });
  console.log(
    JSON.stringify({
      elapsed: Math.round(performance.now() - started),
      model: config.GEMINI_MODEL,
      runs: runs.map((r) => ({
        status: r.status,
        code: r.error_code,
        usage: r.usage.map((u) => [
          u.version,
          u.promptTokenCount,
          u.candidatesTokenCount,
          u.totalTokenCount,
        ]),
        tools: r.tools.map((t) => [t.name, t.status]),
      })),
    }),
  );
  await browser.close();
  stop();
  server.closeAllConnections();
  server.close();
  await db.$disconnect();
}
