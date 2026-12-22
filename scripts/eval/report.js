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
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const runs = process.argv
    .slice(2)
    .map((dir) => JSON.parse(readFileSync(join(dir, "checkpoint.json"))));
  console.log(
    JSON.stringify(
      compare(runs, readFileSync("data/official/intents.json")),
      null,
      2,
    ),
  );
}
