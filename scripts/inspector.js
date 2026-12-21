import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const base = new URL(process.argv[2] ?? "http://127.0.0.1:3000");
if (
  !["localhost", "127.0.0.1"].includes(base.hostname) &&
  base.protocol !== "https:"
)
  throw Error("Use HTTPS");
const dir = mkdtempSync(join(tmpdir(), "twiggy-inspector-"));
const file = join(dir, "client.json");
try {
  const issued = await fetch(base.origin + "/api/eval/token", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      city: "Bengaluru",
      allergens: ["peanut"],
      budget: 500,
    }),
  });
  if (!issued.ok) throw Error("Evaluation token unavailable");
  const { token } = await issued.json();
  writeFileSync(
    file,
    JSON.stringify({
      mcpServers: {
        twiggy: {
          type: "http",
          url: base.origin + "/mcp",
          headers: { Authorization: "Bearer " + token },
        },
      },
    }),
    { mode: 0o600 },
  );
  function invoke(method, keys, args = []) {
    const result = spawnSync(
      "mcp-inspector",
      [
        "--cli",
        "--config",
        file,
        "--server",
        "twiggy",
        "--method",
        method,
        ...args,
      ],
      {
        timeout: 30000,
        encoding: "utf8",
        cwd: dir,
        env: {
          PATH: process.env.PATH,
          HOME: dir,
          MCP_CATALOG_PATH: join(dir, "empty.json"),
        },
      },
    );
    if (result.status !== 0 || !keys.every((k) => result.stdout.includes(k)))
      throw Error("Inspector did not verify " + method);
    console.log("Inspector passed", method, keys.join(", "));
  }
  invoke("tools/list", [
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
  ]);
  invoke(
    "tools/call",
    ["D0001", "34300", "Mysore Masala Dosa"],
    [
      "--tool-name",
      "get_menu",
      "--tool-arg",
      "restaurant_id=R001",
      "eligible_only=true",
    ],
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
