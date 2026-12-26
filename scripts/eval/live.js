import "dotenv/config";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const confirmed = args.includes("--confirm-quota");
const positional = args.filter((a) => !a.startsWith("--"));
const base = positional[0] ?? "https://twiggy-genie-6ibw.onrender.com";
const cases = positional[1] ?? "1,2,3,4,13";

if (!process.env.GEMINI_API_KEY?.trim()) {
  console.log(
    `SKIP eval:live — GEMINI_API_KEY is not set in environment. Historical local checkpoints remain in docs/evidence/ (34/40 raw, 34/34 solvable). Target: ${base}`,
  );
  process.exit(0);
}
if (!confirmed) {
  console.log(
    `SKIP eval:live — pass --confirm-quota after checking remaining provider allowance in DAILY_RUNBOOK.md. No Gemini requests were made. Target: ${base}`,
  );
  process.exit(0);
}

console.log(
  `Running live-hosted eval against ${base} for representative intents [${cases}] (capped at 30 Gemini requests)...`,
);
const child = spawnSync(
  process.execPath,
  [
    "scripts/eval/run.js",
    "--base",
    base,
    "--cases",
    cases,
    "--cap",
    "30",
    "--out",
    "verification/runs/live-hosted",
  ],
  { stdio: "inherit" },
);
process.exit(child.status ?? 1);
