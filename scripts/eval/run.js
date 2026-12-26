import { parseArgs } from "node:util";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
  existsSync,
  renameSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { evaluate } from "./driver.js";
import { summarize } from "./metrics.js";
import { once } from "node:events";

const { values: args } = parseArgs({
  options: {
    ...Object.fromEntries(
      [
        "cases",
        "cap",
        "rounds",
        "timeout",
        "base",
        "out",
        "speed",
        "revision",
        "debug-log",
      ].map((k) => [k, { type: "string" }]),
    ),
    resume: { type: "boolean" },
  },
});
function integer(key, fallback, max) {
  const v = Number(args[key] ?? fallback);
  if (!Number.isInteger(v) || v < 1 || v > max) throw Error("Invalid " + key);
  return v;
}
const source = readFileSync("data/official/intents.json");
const tasks = JSON.parse(source);
const ids = args.cases
  ? Array.from(new Set(args.cases.split(",").map(Number)))
  : tasks.map((t) => t.id);
if (!ids.length || ids.some((x) => !tasks.some((t) => t.id === x)))
  throw Error("Select real case numbers");
const revision = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const base = args.base ? new URL(args.base) : null;
if (
  base &&
  (base.origin !== args.base ||
    !(
      base.protocol === "https:" ||
      (base.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(base.hostname))
    ))
)
  throw Error("Use an HTTPS origin or loopback");
const config = {
  dataset: "twiggy_genie_v1/intents.json",
  sha256: createHash("sha256").update(source).digest("hex"),
  revision: args.revision ?? (base ? "external-unknown" : revision),
  runner: revision,
  base: base?.origin ?? "isolated loopback",
  speed: integer("speed", 25, 200),
  cap: integer("cap", 240, 240),
  timeout: integer("timeout", 130000, 300000),
  rounds: integer("rounds", 5, 8),
  ids,
};
const out = args.out ?? "verification/runs/" + randomUUID();
const path = out + "/checkpoint.json";
if (existsSync(path) !== !!args.resume)
  throw Error("Use --resume with an existing checkpoint or choose a new --out");
mkdirSync(out, { recursive: true });
const data = args.resume
  ? JSON.parse(readFileSync(path))
  : {
      run: randomUUID(),
      at: new Date().toISOString(),
      config,
      rows: [],
      spent: 0,
    };
if (JSON.stringify(data.config) !== JSON.stringify(config))
  throw Error("Resume with the same revision, target and settings.");
if (data.reserve) {
  data.spent += data.reserve;
  data.reserve = 0;
}
function save(reserve = 0) {
  data.reserve = reserve;
  writeFileSync(path + ".tmp", JSON.stringify(data, null, 2) + "\n");
  renameSync(path + ".tmp", path);
}
let server, db;
const live = { ...config };
if (!base) {
  const { config: settings } = await import("../../src/config.js");
  ({ db } = await import("../../src/db.js"));
  const [record] = await db.$queryRawUnsafe(
    "SELECT current_database() AS name",
  );
  if (
    !settings.GEMINI_API_KEY ||
    !record.name.startsWith("twiggy_test_") ||
    record.name !== process.env.TWIGGY_TEST_DB ||
    settings.TRAVEL_KMPH !== config.speed
  )
    throw Error("Use npm run eval with Gemini configured and matching speed");
  const { createApp } = await import("../../src/app.js");
  server = createApp(settings).listen(0, "127.0.0.1");
  await once(server, "listening");
  live.base = "http://127.0.0.1:" + server.address().port;
  settings.INTERNAL_MCP_URL = live.base + "/mcp";
}
console.log("Report", out);
const current = () => [...new Map(data.rows.map((r) => [r.id, r])).values()];
try {
  save();
  let consecutive = 0;
  for (const id of ids) {
    if (current().some((r) => r.id === id && !r.blocked)) continue;
    if (data.spent >= config.cap) break;
    const row = await evaluate(
      tasks.find((t) => t.id === id),
      live,
      config.cap - data.spent,
      save,
    );
    row.base = live.base;
    data.rows.push(row);
    data.spent += row.requests + (row.unknownRequests ?? 0);
    save();
    if (args["debug-log"]) {
      const redacted = JSON.stringify({
        id: row.id,
        attempt: row.attempt,
        revision: config.revision,
        feasible: row.feasible,
        outcome: row.outcome,
        success: row.success,
        blocked: row.blocked ?? null,
        violations: row.violations,
        sourceNote: row.sourceNote ?? null,
        tools: row.tools,
        ms: row.ms,
        requests: row.requests,
        estimatedUSD: row.estimatedUSD ?? null,
        turns: row.turns,
      }).replace(/Bearer [^\s"']+/gi, "Bearer <REDACTED>");
      appendFileSync(args["debug-log"], redacted + "\n");
    }
    console.log(
      id,
      row.outcome,
      row.error ?? "",
      row.violations,
      "used",
      data.spent,
    );
    consecutive = row.blocked ? consecutive + 1 : 0;
    if (
      consecutive >= 2 ||
      row.unknownRequests ||
      /CIRCUIT|CONFIG|GENERATION_LIMIT|AI_LIMIT|MODEL_NOT_FOUND|HTTP_429|GEMINI_QUOTA|HTTP_401|HTTP_403/.test(
        row.error,
      )
    )
      break;
  }
} finally {
  const rows = current();
  const stats = summarize(rows, ids.length);
  const report = { stats, allAttempts: summarize(data.rows, ids.length) };
  writeFileSync(out + "/summary.json", JSON.stringify(report, null, 2) + "\n");
  writeFileSync(
    out + "/summary.md",
    [
      "# Official intent run",
      data.at + " · " + config.base + " · " + config.revision,
      "Metrics over the latest attempt per case, with all attempts below. Blocked cases remain in the denominator. Known cost is estimated at standard paid list prices.",
      "~~~json",
      JSON.stringify(report, null, 2),
      "~~~",
      "| Case | Outcome | Tools | ms | Est. USD | Issues |",
      "|---|---|---:|---:|---:|---|",
      ...rows.map(
        (r) =>
          "| " +
          [
            r.id,
            r.outcome,
            r.tools.length,
            r.ms,
            r.estimatedUSD ?? "n/a",
            r.error || r.violations.join(", ") || r.sourceNote || "—",
          ].join(" | ") +
          " |",
      ),
      "",
    ].join("\n"),
  );
  console.log(stats);
  if (stats.blocked || stats.attempted !== ids.length) process.exitCode = 2;
  server?.closeAllConnections();
  server?.close();
  await db?.$disconnect();
}
