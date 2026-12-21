// External acceptance. No model calls, no database access and no fixtures.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium, webkit } from "playwright";
const origin = process.argv[2] ?? "http://127.0.0.1:3000";
const url = new URL(origin);
assert.ok(
  origin === url.origin &&
    (url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname))),
);
const engine = process.argv.includes("--webkit") ? webkit : chromium;
const browser = await engine.launch(
  engine === webkit ? {} : { channel: "chrome" },
);
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 860 },
  });
  page.setDefaultTimeout(18000);
  const email = randomUUID() + "@example.org",
    pass = randomUUID();
  const fill = (s, v) => page.getByLabel(s, { exact: true }).fill(v);
  const credentials = async () => {
    await fill("Email", email);
    await fill("Password", pass);
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const press = async (name) => {
    await button(name).focus();
    await page.keyboard.press("Enter");
  };
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  const dialog = page.getByRole("dialog");
  const fit = async () => {
    assert.ok(
      await page.evaluate(() =>
        [
          globalThis.document.documentElement,
          ...globalThis.document.querySelectorAll(".feed,.dish,.bubble,.voice"),
        ].every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
    );
  };
  const response = await page.goto(origin, { timeout: 90000 });
  assert.equal(response.status(), 200);
  assert.equal(new URL(page.url()).origin, origin);
  await press("Create account");
  await credentials();
  await page.locator('input[value="peanut"]').check();
  await page.locator(".account button.primary").click();
  await press("Log out");
  await credentials();
  await press("Log in");
  await press("Edit profile");
  await dialog.waitFor();
  await page.keyboard.press("Tab");
  assert.ok(
    await dialog.evaluate((d) => d.contains(globalThis.document.activeElement)),
  );
  await fill("Budget (₹)", "1200");
  await press("Save profile");
  await dialog.waitFor({ state: "hidden" });
  await page.reload();
  await page.getByText("Explore cuisines").waitFor();
  const session = (await page.context().cookies(origin + "/api/me")).find(
    (c) => c.name === "twiggy_session",
  );
  assert.ok(
    session?.httpOnly &&
      session.sameSite === "Strict" &&
      session.path === "/api",
  );
  if (url.protocol === "https:") assert.equal(session.secure, true);
  const me = await page.request.get(origin + "/api/me").then((r) => r.json());
  assert.equal(me.profile.budget_paise, 120000);
  await page.setViewportSize({ width: 360, height: 780 });
  await press("Navigation");
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: /picks · India time/ }).click();
  await page.locator(".exchange .dish").first().waitFor();
  await fit();
  const search = page.getByLabel("Search by dish name");
  if (await search.count()) {
    const name = "Paneer Butter Masala (Special)";
    await search.fill(name);
    await search.press("Enter");
    await page.getByRole("heading", { name, exact: true }).first().waitFor();
    await fit();
    await page.waitForFunction(
      () => !globalThis.document.querySelector(".spin"),
    );
    const long = "query".repeat(39);
    await search.fill(long);
    await search.press("Enter");
    await page.getByText(long, { exact: true }).first().waitFor();
    await page.waitForFunction(
      () => !globalThis.document.querySelector(".spin"),
    );
    await fit();
    console.log(
      "PASS mobile long menu card and 195-character unbroken message",
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    engine.name(),
    browser.version(),
    "keyboard, signup, logout, login, profile edit, cookie, refresh, mobile picks",
  );
} finally {
  await browser.close();
}
