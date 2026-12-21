import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
for (const folder of [
  "src",
  "shared",
  "scripts",
  "test",
  "verification",
  "frontend/src",
]) {
  for (const name of readdirSync(folder, { recursive: true })) {
    if (name.endsWith(".js"))
      execFileSync(process.execPath, ["--check", folder + "/" + name], {
        stdio: "inherit",
      });
  }
}
