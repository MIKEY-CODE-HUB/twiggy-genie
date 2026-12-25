// Read-only hosted release check. No account creation or provider/model calls.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const base = process.argv[2];
assert.equal(new URL(base).origin, base);
assert.equal(new URL(base).protocol, "https:");
const expected = process.env.DEPLOYED_SHA;
assert.match(expected || "", /^[a-f0-9]{40}$/);
const report = {
  schema_version: 1,
  started_at: new Date().toISOString(),
  origin: base,
  expected_revision: expected,
  scope:
    "Read-only public HTTP, static assets, OAuth metadata and unauthenticated MCP challenge",
  provider_generation_attempts: 0,
  checks: [],
};
async function request(path, status = 200) {
  const response = await fetch(base + path, {
    signal: AbortSignal.timeout(90000),
  });
  assert.equal(response.status, status, path);
  return response;
}
try {
  const healthResponse = await request("/health");
  assert.equal(healthResponse.headers.get("x-twiggy-revision"), expected);
  assert.equal((await healthResponse.json()).ok, true);
  report.checks.push(
    "HTTPS health identifies exact deployed application revision",
  );
  const page = await (await request("/")).text();
  assert.match(page, /<title>Twiggy Genie[^<]*<\/title>/);
  const script = page.match(/src="([^"]+\.js)"/)[1];
  const code = await (await request(script)).text();
  assert.ok(code.includes("Try a fresh demo"));
  assert.ok(code.includes("twiggy_demo_session"));
  assert.ok(code.includes("text/event-stream"));
  report.checks.push(
    "Public built web asset includes fresh demo entry, tab-scoped sessions and authenticated order streaming",
  );
  const resource = await (
    await request("/.well-known/oauth-protected-resource/mcp")
  ).json();
  assert.equal(resource.resource, base + "/mcp");
  const authorization = await (
    await request("/.well-known/oauth-authorization-server")
  ).json();
  assert.ok(authorization.code_challenge_methods_supported.includes("S256"));
  assert.equal(new URL(authorization.token_endpoint).origin, base);
  report.checks.push(
    "OAuth resource and authorization discovery retain HTTPS issuer and S256 PKCE",
  );
  const mcp = await request("/mcp", 401);
  assert.match(mcp.headers.get("www-authenticate") || "", /Bearer/);
  report.checks.push(
    "Public MCP requires user authentication and supplies challenge",
  );
  report.status = "passed";
} catch (error) {
  report.status = "failed";
  report.failure = { name: error.name, message: error.message };
  process.exitCode = 1;
} finally {
  report.finished_at = new Date().toISOString();
  await writeFile(process.argv[3], JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
