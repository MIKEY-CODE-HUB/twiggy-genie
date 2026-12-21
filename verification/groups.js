import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";

// Works against any explicitly supplied deployed origin as well as loopback.
// Creates two synthetic browser accounts. No interception, seed IDs only.
export async function checkGroups(browser, base) {
  async function open(url, width) {
    const context = await browser.newContext({
      viewport: { width, height: 880 },
    });
    const p = await context.newPage();
    p.setDefaultTimeout(13000);
    await p.goto(url);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await click("Create account");
    await p.getByLabel("Email").fill(randomUUID() + "@example.org");
    await p.getByLabel("Password", { exact: true }).fill(randomUUID());
    await p.getByLabel("Budget (₹)").fill("1200");
    await p
      .locator('input[value="' + (width < 500 ? "gluten" : "peanut") + '"]')
      .check();
    await p.locator(".account button.primary").click();
    await p.getByText("Explore cuisines").first().waitFor();
    return { context, p, click, dialog: p.getByRole("dialog") };
  }
  const a = await open(base, 1400);
  await a.click("Shared meals");
  await a.p.locator('select[name="restaurant"]').selectOption("R001");
  await a.click("Start shared meal");
  const share = a.p.getByLabel("Join link");
  const url = await share.inputValue();
  assert.ok(url.startsWith(base + "/#join="));
  if (browser.browserType().name() === "chromium") {
    await a.context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: base,
    });
    await a.click("Copy link");
    assert.ok(
      await a.p.evaluate(
        async (address) =>
          (await globalThis.navigator.clipboard.readText()) === address,
        url,
      ),
    );
  }
  await a.click("Contribute Mysore Masala Dosa");
  await a.click("Review shared meal");
  await a.dialog.getByText("Review group order").waitFor();
  const b = await open(url, 390);
  await b.click("Join shared meal");
  await b.dialog.getByText(/2 of 8 seats/).waitFor();
  await b.click("Contribute Mysore Masala Dosa");
  await b.dialog.getByText(/₹686 of/).waitFor();
  assert.equal(await b.dialog.getByText("Review shared meal").count(), 0);
  assert.equal(await b.dialog.getByLabel("Join link").count(), 0);
  assert.ok(await b.dialog.evaluate((d) => d.scrollWidth <= d.clientWidth));
  assert.equal(
    (await b.p.request.get(base + "/api/cart").then((r) => r.json())).items
      .length,
    0,
  );
  await b.p.screenshot({ path: "verification/screenshots/group-member.png" });
  await a.p.bringToFront();
  await a.click("Refresh meal");
  await a.dialog.getByText(/₹686 of/).waitFor();
  assert.equal(await a.dialog.getByText("Review group order").count(), 0);
  await a.click("Revoke link");
  await a.dialog.getByText("Create fresh link").waitFor();
  await a.click("Review shared meal");
  await a.dialog.getByText("Review group order").waitFor();
  await a.p.screenshot({ path: "verification/screenshots/group-host.png" });
  await a.click("Confirm simulated group order");
  await a.click("Track or cancel in My orders");
  await a.dialog.getByText("2 × Mysore Masala Dosa").waitFor();
  assert.equal(
    (await a.p.request.get(base + "/api/cart").then((r) => r.json())).items
      .length,
    0,
  );
  assert.equal(
    (await b.p.request.get(base + "/api/orders").then((r) => r.json())).orders
      .length,
    0,
  );
  a.p.once("dialog", (d) => d.accept());
  await a.click("Cancel order");
  await a.p
    .locator(".exchange")
    .last()
    .getByText(/cancelled · Simulated/i)
    .waitFor();
  await b.click("Refresh meal");
  await b.dialog.getByText(/CANCELLED · Simulated group order/).waitFor();
  console.log(
    "PASS independent sessions, shared link, guest privacy, host review, two contributions, isolated carts and organizer cancellation",
  );
  await b.context.close();
  await a.context.close();
}
if (process.argv[1]?.endsWith("/verification/groups.js")) {
  const origin = new URL(process.argv[2]);
  if (origin.protocol !== "https:" && origin.hostname !== "127.0.0.1")
    throw Error("Use HTTPS");
  const chrome = await chromium.launch({ channel: "chrome" });
  try {
    await checkGroups(chrome, origin.origin);
  } finally {
    await chrome.close();
  }
}
