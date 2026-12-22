import { checkGroups } from "./groups.js";
import { voiceCheck } from "./voice.js";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { db } from "../src/db.js";
import { advanceDue } from "../src/simulator.js";
import { scripted, fn } from "./scripted.js";

const [row] = await db.$queryRaw`SELECT current_database() AS name`;
assert.equal(row.name, process.env.TWIGGY_TEST_DB);
assert.match(row.name, /^twiggy_test_/);
const email = "tara@example.org",
  password = randomUUID();
const model = scripted(
  fn("get_menu", {
    restaurant_id: "R001",
    dish_name: "Mysore Masala Dosa",
    eligible_only: true,
  }),
  "Mysore Masala Dosa mil raha hai at Chaat Hub 1. Want to add one?",
  fn("add_to_cart", { dish_id: "D0001" }),
  "Check the cart.",
  fn("get_menu", { restaurant_id: "R001", dish_name: "Mysore Masala Dosa" }),
  fn("add_to_cart", { dish_id: "D0001", quantity: 2 }),
  fn("preview_order"),
  fn("get_menu", {
    restaurant_id: "R001",
    min_spice: 3,
  }),
  "Idli chalegi?",
);
const servers = [];
async function serve(provider) {
  const settings = { ...config, ALLOWED_ORIGINS: [], GEMINI_API_KEY: "" };
  const server = createApp(settings, { model: provider }).listen(
    0,
    "127.0.0.1",
  );
  servers.push(server);
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  settings.ALLOWED_ORIGINS.push(base);
  settings.INTERNAL_MCP_URL = base + "/mcp";
  return base;
}
const directory = "verification/screenshots";
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL ?? "chrome",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "reduce",
});
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const button = (name, parent = page) =>
  parent.getByRole("button", { name, exact: true });
const click = (name, parent) => button(name, parent).click();
const visible = (text) =>
  page.getByText(text, { exact: false }).first().waitFor({ state: "visible" });
const fill = (label, value) =>
  page.getByLabel(label, { exact: true }).fill(value);
const shot = async (name) => {
  await page.evaluate(() => globalThis.document.fonts.ready);
  assert.ok(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.innerWidth,
    ),
  );
  await page.screenshot({
    path: directory + "/" + name + ".png",
    animations: "disabled",
  });
};
const send = async (text) => {
  await fill("Message Genie", text);
  await click("Send message");
  await page
    .locator(".exchange .bubble")
    .filter({ hasText: text })
    .last()
    .waitFor();
  await page.waitForFunction(() => !globalThis.document.querySelector(".spin"));
};
const credentials = async (pass) => {
  await fill("Email", email);
  await fill("Password", pass);
};
try {
  const base = await serve(model);
  await page.goto(base);
  await visible("Welcome back");
  await shot("login");
  await click("Create account");
  await credentials(password);
  await page.locator('input[value="peanut"]').check();
  await page.locator(".account button.primary").click();
  await visible("Explore cuisines");
  const cookie = (await page.context().cookies(base + "/api/me")).find(
    (c) => c.name === "twiggy_session",
  );
  assert.ok(cookie?.httpOnly && cookie.sameSite === "Strict");
  assert.equal(await page.evaluate(() => globalThis.localStorage.length), 0);
  assert.equal(
    (
      await fetch(base + "/mcp", {
        method: "POST",
        headers: { Cookie: cookie.name + "=" + cookie.value },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await fetch(base + "/api/conversations", {
        method: "POST",
        headers: { Cookie: cookie.name + "=" + cookie.value },
      })
    ).status,
    403,
  );
  await click("Log out");
  await visible("Welcome back");
  await credentials(randomUUID());
  await click("Log in");
  await page.getByRole("alert").waitFor();
  await credentials(password);
  await click("Log in");
  await visible("Explore cuisines");
  await click("Edit profile");
  await fill("Budget (₹)", "1200");
  await fill("Address label", "Indiranagar");
  await shot("profile");
  await click("Save profile");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await visible("Indiranagar, Bengaluru");
  await shot("home");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile-home");
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log(
    "PASS browser signup, cookie isolation, CSRF, logout, bad password, login, profile",
  );
  await send("Mysore Masala Dosa dikhao at Chaat Hub 1");
  await visible("Mysore Masala Dosa mil raha hai");
  const dish = page.locator(".dish").first();
  await dish.locator("summary").click();
  await visible("No declared peanut conflict");
  await shot("menu");
  await send("Add one to my cart");
  await visible("Cart updated");
  await click("Review order");
  await button("Confirm simulated order").waitFor();
  assert.equal(await db.order.count(), 0);
  await send("Yes, but make it two.");
  await visible("2 × Mysore Masala Dosa");
  assert.equal(await db.order.count(), 0);
  await page.reload();
  await button("Confirm simulated order").waitFor();
  await visible("2 × Mysore Masala Dosa");
  await shot("review");
  await voiceCheck(page, base);
  assert.equal(await db.order.count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  await click("Cart, 2 items");
  await page.getByRole("dialog").waitFor();
  await shot("cart");
  await click("Decrease Mysore Masala Dosa", page.getByRole("dialog"));
  await visible("Your total is ₹343");
  await page.waitForFunction(() => !globalThis.document.querySelector(".spin"));
  assert.equal(await button("Confirm simulated order").count(), 0);
  await click("Cart, 1 items");
  await click("Increase Mysore Masala Dosa", page.getByRole("dialog"));
  await visible("Your total is ₹686");
  await page.waitForFunction(() => !globalThis.document.querySelector(".spin"));
  await click("Cart, 2 items");
  await click("Review order", page.getByRole("dialog"));
  await click("Confirm simulated order");
  await visible("Simulated order placed for ₹686");
  const order = await db.order.findFirstOrThrow();
  assert.equal(order.total_paise, 68600);
  assert.equal(await db.order.count(), 1);
  console.log(
    "PASS scripted provider + real MCP, review, quantity edit, reload, mobile cart, approval and placement",
    order.id,
  );
  await advanceDue(() => order.next_at.getTime());
  await visible("accepted · Simulated");
  await shot("tracking");
  await page.reload();
  await visible("accepted · Simulated");
  await advanceDue(() => order.next_at.getTime() + 4 * order.step_ms);
  await visible("delivered · Simulated");
  await click("Navigation");
  await click("My orders", page.getByRole("dialog"));
  await page
    .getByRole("dialog")
    .getByText(/delivered · Simulated/i)
    .waitFor();
  await page.keyboard.press("Escape");
  console.log(
    "PASS SSE progress, refresh recovery and delivered order history",
  );
  const manual = await serve(null);
  await page.goto(manual);
  await visible("AI chat needs a Gemini key");
  await click("Navigation");
  await click("New chat", page.getByRole("dialog"));
  await visible("Explore cuisines");
  await fill("Search by dish name", "Mysore Masala Dosa");
  await click("Search dishes");
  await page.locator(".dish").first().waitFor();
  await shot("manual");
  await button("Add Mysore Masala Dosa").first().click();
  await visible("Cart updated");
  assert.equal(await db.cartItem.count(), 1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("Edit profile");
  await fill("Budget (₹)", "3000");
  await click("Save profile");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const cartLine = await db.cartItem.findFirstOrThrow();
  const { name, price_paise } = await db.dish.findUniqueOrThrow({
    where: { id: cartLine.dish_id },
  });
  const units = Math.floor(200000 / price_paise) + 1;
  for (let i = 1; i < units; i++) {
    await click("Increase " + name);
    await page.waitForFunction(
      (n) =>
        globalThis.document.querySelector(".right .badge")?.textContent ===
          String(n) && !globalThis.document.querySelector(".spin"),
      i + 1,
    );
  }
  await click("Review order");
  await click("Approve review");
  await visible("Extra approval");
  assert.equal(await db.order.count(), 1);
  await shot("high-value");
  await page
    .getByRole("button", { name: /Approve ₹.* and place order/ })
    .click();
  await page.locator(".exchange .timeline").last().waitFor();
  assert.equal(await db.order.count(), 2);
  page.once("dialog", (d) => d.accept());
  await click("Cancel order", page.locator(".exchange").last());
  await visible("cancelled · Simulated");
  assert.equal(await db.order.count({ where: { status: "CANCELLED" } }), 1);
  console.log(
    "PASS separate high-value review and approval, explicit cancellation",
  );
  await page
    .locator(".history button")
    .filter({ hasText: "Mysore Masala Dosa dikhao" })
    .click();
  await visible("delivered · Simulated");
  await page.reload();
  await visible("delivered · Simulated");
  console.log("PASS older conversation selected and restored on reload");
  await click("New chat");
  await page.getByRole("button", { name: /picks · India time/ }).click();
  await page.locator(".exchange .dish").first().waitFor();
  await shot("moment");
  await page.goto(base);
  await visible("Suggestions for now");
  await click("New chat");
  await visible("Explore cuisines");
  await send("Add two spicy dosas under ₹800 and preview.");
  await button("Confirm simulated order").waitFor();
  await send("Kam teekha chahiye. Show D0013.");
  await page.reload();
  const matches = page.locator(".exchange").last().locator(".matches");
  assert.equal(
    await matches.locator(".dish-code").first().innerText(),
    "D0013",
  );
  await matches.getByRole("button", { name: /Show more/ }).click();
  assert.ok((await matches.locator(".dish").count()) > 2);
  const swap = button("Swap for 2 × Idli Sambar (Regular)").first();
  await swap.waitFor();
  assert.equal(await button("Confirm simulated order").count(), 0);
  assert.ok(await button("Review order").isDisabled());
  await visible("Choose a replacement in chat before reviewing.");
  await send("Show my cart.");
  await swap.waitFor();
  assert.ok(await button("Review order").isDisabled());
  await page.setViewportSize({ width: 390, height: 844 });
  await swap.scrollIntoViewIfNeeded();
  assert.equal(await page.getByText(/3–2 requested/).count(), 0);
  await page.locator(".matches .dish summary").first().click();
  await visible("₹572 of ₹800 budget");
  await shot("mild-swap");
  await swap.click();
  await button("Confirm simulated order").waitFor();
  await visible("2 × Idli Sambar (Regular)");
  const { quote } = await db.pendingAction.findFirstOrThrow({
    where: { stage: "REVIEW" },
  });
  const { cart } = quote;
  assert.equal(cart.items[0].dish_id, "D0013");
  const prep = cart.items[0].details.prep_minutes;
  assert.equal(quote.eta_minutes, prep + cart.travel_minutes);
  await visible(prep + " min prep + " + cart.travel_minutes + " min travel");
  assert.match(await page.locator(".review").innerText(), /R001[\s\S]*D0013/);
  assert.ok(
    await page.locator(".review-line b").evaluate((amount) => {
      const range = amount.ownerDocument.createRange();
      range.selectNodeContents(amount);
      return (
        range.getClientRects().length === 1 &&
        amount.getBoundingClientRect().right <= globalThis.innerWidth
      );
    }),
  );
  assert.equal(await page.locator(".review .total strong").innerText(), "₹572");
  await shot("mild-review");
  assert.equal(await db.order.count(), 2);
  console.log(
    "PASS mobile spice replacement after reload, revised ₹572 review and no purchase",
  );
  await checkGroups(browser, manual);
  assert.deepEqual(errors, []);
  console.log(
    "PASS manual keyless ordering, screenshots, no browser exceptions",
  );
} catch (e) {
  await page.screenshot({ path: directory + "/failure.png" }).catch(() => {});
  console.error("Page errors", errors);
  throw e;
} finally {
  await browser.close();
  for (const server of servers) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await db.$disconnect();
}
