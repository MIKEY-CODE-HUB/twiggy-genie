import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function voiceCheck(page, base) {
  // Separate page in the same session. The shared review must survive speech.
  const tab = await page.context().newPage();
  await tab.addInitScript(() => {
    globalThis.cancellations = 0;
    globalThis.aborts = 0;
    Object.defineProperty(globalThis, "speechSynthesis", {
      value: {
        getVoices: () => [],
        speak: (utterance) => {
          globalThis.playback = utterance;
          utterance.onstart();
        },
        cancel: () => globalThis.cancellations++,
      },
    });
    globalThis.SpeechRecognition = class {
      start() {
        this.onstart();
        globalThis.capture = this;
        if (globalThis.hold) return;
        if (globalThis.failure) this.onerror({ error: globalThis.failure });
        else this.onresult({ results: [[{ transcript: "haan" }]] });
      }
      abort() {
        globalThis.aborts++;
      }
    };
  });
  let turns = 0;
  tab.on("request", (r) => {
    if (r.url().endsWith("/turns")) turns++;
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
    globalThis.failure = "not-allowed";
  });
  await dictate.click();
  await tab
    .getByText("Microphone permission denied.", { exact: false })
    .waitFor();
  assert.equal(await message.inputValue(), "haan lekin do kar do");
  await tab.getByRole("button", { name: "Confirm simulated order" }).waitFor();
  await tab.evaluate(() => {
    globalThis.failure = "network";
  });
  await dictate.click();
  await tab.getByText("Speech unavailable. Type instead.").waitFor();
  const read = tab.getByRole("button", { name: "Read reply" });
  await tab.getByLabel("Speech language").selectOption("hi-IN");
  await read.click();
  assert.equal(await tab.evaluate(() => globalThis.playback.lang), "hi-IN");
  assert.ok(await dictate.isDisabled());
  await tab.getByRole("button", { name: "Stop audio" }).click();
  assert.equal(await tab.evaluate(() => globalThis.cancellations), 1);
  await tab.evaluate(() => {
    globalThis.hold = true;
  });
  await dictate.click();
  assert.ok(await read.isDisabled());
  assert.ok(
    await tab.getByRole("button", { name: "Send message" }).isDisabled(),
  );
  await tab.getByRole("button", { name: "Stop mic" }).click();
  assert.equal(await tab.evaluate(() => globalThis.aborts), 1);
  await tab.evaluate(() => {
    globalThis.capture.onresult({ results: [[{ transcript: "yes" }]] });
    globalThis.playback.onend();
  });
  assert.equal(await message.inputValue(), "haan lekin do kar do");
  assert.equal(turns, 0);
  await tab.setViewportSize({ width: 360, height: 760 });
  assert.ok(
    await tab.evaluate(
      () => globalThis.document.documentElement.scrollWidth <= 360,
    ),
  );
  await tab.close();
  const fallback = await page.context().newPage();
  await fallback.addInitScript(() => {
    for (const key of [
      "SpeechRecognition",
      "webkitSpeechRecognition",
      "speechSynthesis",
    ])
      Object.defineProperty(globalThis, key, { value: undefined });
  });
  await fallback.goto(base);
  await fallback.getByText("Dictation unavailable").waitFor();
  await fallback.getByText("Audio unavailable").waitFor();
  assert.ok(await fallback.getByLabel("Message Genie").isEditable());
  await fallback.close();
  console.log(
    "PASS synthetic speech, stop and late events, permission and service errors, text fallback, no submission",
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
