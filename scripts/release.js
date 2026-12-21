// One release process. Refuse partial or drifted catalogues rather than
// replacing data on every container start.
import { spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { validateDataset } from "./dataset.js";
import { db } from "../src/db.js";
import { config } from "../src/config.js";

function run(...args) {
  const child = spawnSync(process.execPath, args, {
    stdio: "pipe",
    timeout: 180000,
  });
  if (child.status !== 0) throw new Error("Release step failed");
}
let phase = "configuration";
try {
  if (!config.ALLOWED_HOSTS.includes("127.0.0.1")) throw new Error();
  if (
    process.env.NODE_ENV === "production" &&
    config.ALLOWED_ORIGINS.some(
      (s) => !s.startsWith("https://") || !config.COOKIE_SECURE,
    ) &&
    config.ALLOWED_HOSTS.some(
      (s) => !["localhost", "127.0.0.1", "[::1]"].includes(s),
    )
  )
    throw new Error();
  phase = "official data validation";
  const { restaurants, dishes } = validateDataset();
  phase = "Prisma migrate deploy";
  run("node_modules/.bin/prisma", "migrate", "deploy");
  phase = "initial PostgreSQL seed";
  if (!(await db.restaurant.count()) && !(await db.dish.count()))
    run("scripts/seed.js");
  phase = "catalogue equality";
  const orderBy = { id: "asc" };
  const actual = await db.restaurant.findMany({ orderBy });
  const lines = await db.dish.findMany({ orderBy });
  if (
    !isDeepStrictEqual(actual, restaurants) ||
    !isDeepStrictEqual(
      lines,
      dishes.map(({ price, ...d }) => ({ ...d, price_paise: price * 100 })),
    )
  )
    throw new Error();
  console.log(
    "Release verified all migrations, 120 restaurants and 3000 dishes.",
  );
} catch {
  console.error("Release stopped at", phase);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
