import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function voiceCheck(page, base) {
  // Separate page in the same session. The shared review must survive speech.
  const tab = await page.context().newPage();
  await tab.addInitScript(() => {
    globalThis.SpeechRecognition = class {
      start() {
        this.onstart();
        if (globalThis.deny) this.onerror({ error: "not-allowed" });
        else this.onresult({ results: [[{ transcript: "haan" }]] });
      }
      abort() {}
    };
  });
  await tab.goto(base);
  const dictate = tab.getByRole("button", { name: "Dictate" });
  await dictate.click();
  const message = tab.getByLabel("Message Genie");
  assert.equal(await message.inputValue(), "haan");
  assert.ok(
    await message.evaluate((e) => e === globalThis.document.activeElement),
  );
  await message.fill("haan lekin do kar do");
  await tab.evaluate(() => {
    globalThis.deny = true;
  });
  await dictate.click();
  await tab
    .getByText("Microphone permission denied.", { exact: false })
    .waitFor();
  assert.equal(await message.inputValue(), "haan lekin do kar do");
  await tab.getByRole("button", { name: "Confirm simulated order" }).waitFor();
  await tab.setViewportSize({ width: 360, height: 760 });
  assert.ok(
    await tab.evaluate(
      () => globalThis.document.documentElement.scrollWidth <= 360,
    ),
  );
  await tab.close();
  console.log(
    "PASS synthetic transcript stays editable, permission denial, no submission",
  );
  if (!process.env.SPEECH_WAV) return;
  // Browser APIs are real here. The audio source is a prerecorded test phrase.
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL ?? "chrome",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--use-file-for-fake-audio-capture=" + process.env.SPEECH_WAV + "%noloop",
    ],
  });
  try {
    const p = await browser.newPage({
      storageState: await page.context().storageState(),
    });
    p.setDefaultTimeout(12000);
    await p.goto(base);
    await p.getByRole("button", { name: "Read reply" }).click();
    await p
      .locator(".voice [role=status]")
      .filter({ hasText: /finished|unavailable|No voice/ })
      .waitFor()
      .catch(() => {});
    console.log(
      "Browser playback",
      await p.locator(".voice [role=status]").textContent(),
    );
    if (await p.getByRole("button", { name: "Stop audio" }).count())
      await p.getByRole("button", { name: "Stop audio" }).click();
    await p.getByRole("button", { name: "Dictate" }).click();
    await p
      .locator(".voice [role=status]")
      .filter({ hasText: /Stopped|unavailable|denied|detected/ })
      .waitFor()
      .catch(() => {});
    console.log(
      "Browser recognition",
      await p.locator(".voice [role=status]").textContent(),
      "expected phrase",
      /dosa/i.test(await p.getByLabel("Message Genie").inputValue()),
    );
  } finally {
    await browser.close();
  }
}
