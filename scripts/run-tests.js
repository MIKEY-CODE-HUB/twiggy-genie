import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import pg from "pg";

// Only the generated database receives migrations, fixtures and test mutations.
const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
const admin = new pg.Client({ connectionString: url.href });
const name = "twiggy_test_" + randomUUID().replaceAll("-", "");
// Reuse selected adversarial tests without running official sample ingestion
// or counting files in which no test matches.
const holdouts = [
  "holdout",
  "adversarial",
  "unrelated yes",
  "foreign conversations",
  "expired approval",
  "dropped MCP",
  "injected descriptions",
  "REST cart",
  "REST confirmation",
  "locks serialize",
  "expiry is inclusive",
  "₹2,000",
  "all eight real",
  "parallel turns",
  "denial of model",
  "per-unit ceiling",
  "durable dedup",
  "group adds",
];
const run = (command, args, live = false) => {
  const child = spawnSync(command, args, {
    stdio: "inherit",
    env: {
      ...process.env,
      GEMINI_API_KEY: live ? process.env.GEMINI_API_KEY : "",
      COOKIE_SECURE: "false",
      DATABASE_URL: url.href,
      TWIGGY_TEST_DB: name,
      JWT_SECRET: randomBytes(32).toString("hex"),
      HOST: "127.0.0.1",
      PORT: "3000",
      ALLOWED_HOSTS: "127.0.0.1,localhost",
      ALLOWED_ORIGINS: "http://127.0.0.1:3000,http://localhost:3000",
      TRUSTED_PROXIES: "",
      TRAVEL_KMPH: "25",
      PREVIEW_TTL_SECONDS: "300",
      ORDER_STEP_MS: live ? "4000" : "30000",
    },
  });
  if (child.status !== 0)
    throw new Error(command + " " + args.join(" ") + " failed");
};
if (
  process.argv[2] === "eval" &&
  process.argv
    .slice(3)
    .some((arg) => arg === "--base" || arg.startsWith("--base="))
) {
  const child = spawnSync(
    process.execPath,
    ["scripts/eval/run.js", ...process.argv.slice(3)],
    { stdio: "inherit" },
  );
  process.exit(child.status ?? 1);
}
await admin.connect();
try {
  await admin.query('CREATE DATABASE "' + name + '"');
  try {
    url.pathname = "/" + name;
    run(process.execPath, ["node_modules/.bin/prisma", "migrate", "deploy"]);
    run(process.execPath, ["scripts/seed.js"]);
    run(process.execPath, ["scripts/seed.js"]);
    if (process.argv[2] === "eval")
      run(
        process.execPath,
        ["scripts/eval/run.js", ...process.argv.slice(3)],
        true,
      );
    else if (process.argv[2] === "live-browser")
      run(
        process.execPath,
        ["verification/live-browser.js", ...process.argv.slice(3)],
        true,
      );
    else if (process.argv[2] === "browser")
      run(process.execPath, ["verification/browser.js"]);
    else
      run(process.execPath, [
        "--test",
        "--test-concurrency=1",
        ...(process.argv[2] === "holdout"
          ? [
              "--test-name-pattern=" + holdouts.join("|"),
              "--test-reporter=spec",
              "test/agent.test.js",
              "test/checkout.test.js",
              "test/integration.test.js",
              "test/groups.test.js",
            ]
          : process.argv.slice(2)),
      ]);
  } finally {
    await admin.query('DROP DATABASE "' + name + '" WITH (FORCE)');
  }
} finally {
  await admin.end();
}
