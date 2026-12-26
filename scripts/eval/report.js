// Offline comparison. Preserve attempts, including requests stopped by the
// provider. Never pool hosted and loopback targets or rerun a model.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { summarize } from "./metrics.js";

export function compare(runs, source) {
  const tasks = new Map(JSON.parse(source).map((t) => [t.id, t]));
  const digest = createHash("sha256").update(source).digest("hex");
  const seen = new Set(),
    latest = new Map(),
    all = [];
  const [first] = runs;
  if (!first)
    throw Error(
      "Provide one or more checkpoint directories in chronological order",
    );
  let at = "";
  const inputs = runs.map((run) => {
    if (
      run.at < at ||
      run.config.sha256 !== digest ||
      run.config.base !== first.config.base ||
      run.config.speed !== first.config.speed ||
      run.reserve
    )
      throw Error(
        "Check order, dataset, base, speed and outstanding reservations",
      );
    at = run.at;
    for (const row of run.rows) {
      if (!tasks.has(row.id) || seen.has(row.attempt))
        throw Error("Unknown case or duplicate attempt");
      seen.add(row.attempt);
      all.push(row);
      const task = tasks.get(row.id);
      // Early reports called a safe refusal ending with a question "clarified".
      // Preserve that label alongside the more specific interpretation.
      const outcome =
        row.success &&
        row.refusal &&
        task.expect.refuse_or_alternative &&
        row.outcome === "clarified"
          ? "refused"
          : row.outcome;
      latest.set(row.id, { row, revision: run.config.revision, outcome });
    }
    return {
      revision: run.config.revision,
      at,
      run: run.run,
      spent: run.spent,
      stats: summarize(run.rows, run.config.ids.length),
    };
  });
  const cases = [...latest.values()].sort((a, b) => a.row.id - b.row.id);
  return {
    target: first.config.base,
    sha256: digest,
    inputs,
    latest: summarize(
      cases.map((c) => c.row),
      tasks.size,
    ),
    allAttempts: summarize(all, tasks.size),
    missing: [...tasks.keys()].filter((id) => !latest.has(id)),
    cases: cases.map(({ row, revision, outcome }) => ({
      id: row.id,
      revision,
      attempt: row.attempt,
      rawOutcome: row.outcome,
      outcome,
      success: row.success,
      blocked: row.blocked ?? null,
      violations: row.violations,
    })),
  };
}
export function formatSummary(result) {
  const pct = (value) =>
    value == null ? "n/a" : (value * 100).toFixed(2) + "%";
  const fmt = (stats, title) => [
    title,
    `  Cases:                 ${stats.attempted} attempted / ${stats.selected} selected (${stats.blocked} blocked)`,
    `  Task success rate:     ${pct(stats.taskSuccessRate)} (${stats.success}/${stats.attempted})`,
    `  Constraint violations: ${pct(stats.constraintViolationRate)}`,
    `  Allergen violations:   ${pct(stats.allergenViolationRate)}`,
    `  Dietary violations:    ${pct(stats.dietaryViolationRate)}`,
    `  Budget violations:     ${pct(stats.budgetViolationRate)}`,
    `  Avg tool calls:        ${stats.meanCalls == null ? "n/a" : stats.meanCalls.toFixed(3)}`,
    `  Avg latency:           ${stats.meanMs == null ? "n/a" : (stats.meanMs / 1000).toFixed(3) + " s"} (p50 ${stats.p50Ms ?? "n/a"} ms, p95 ${stats.p95Ms ?? "n/a"} ms)`,
    `  Estimated LLM cost:    ${stats.knownEstimatedUSD == null ? "n/a" : "$" + stats.knownEstimatedUSD.toFixed(8)} (${stats.priced} metered)`,
  ];
  return [
    `Twiggy Genie evaluation summary · target: ${result.target}`,
    ...fmt(result.latest, "Latest attempt per case:"),
    ...fmt(result.allAttempts, "All recorded attempts:"),
    `Missing case IDs: ${result.missing.length ? result.missing.join(", ") : "none"}`,
  ].join("\n");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const cliArgs = process.argv.slice(2);
  const summaryMode = cliArgs.includes("--summary");
  const dirs = cliArgs.filter((arg) => arg !== "--summary");
  const runs = dirs.map((dir) =>
    JSON.parse(readFileSync(join(dir, "checkpoint.json"))),
  );
  const result = compare(runs, readFileSync("data/official/intents.json"));
  console.log(
    summaryMode ? formatSummary(result) : JSON.stringify(result, null, 2),
  );
}
