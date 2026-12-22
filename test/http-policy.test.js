import { test, after } from "node:test";
import { once } from "node:events";
import { request } from "node:http";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { db } from "../src/db.js";

const env = {
  JWT_SECRET: process.env.JWT_SECRET,
  HOST: "0.0.0.0",
  ALLOWED_HOSTS: "api.example.org",
  ALLOWED_ORIGINS: "https://app.example.org",
  TRUSTED_PROXIES: "192.0.2.1",
};
after(() => db.$disconnect());

test("Render configuration pins the service origin and only publishes a validated revision", async (t) => {
  const hosted = {
    JWT_SECRET: env.JWT_SECRET,
    RENDER_EXTERNAL_HOSTNAME: "twiggy-test.onrender.com",
    RENDER_GIT_COMMIT: "a".repeat(40),
    PORT: "10000",
  };
  for (const host of [
    "*.onrender.com",
    "foo.onrender.com.example",
    "a.onrender.com,b.org",
  ])
    assert.throws(() =>
      readConfig({ ...hosted, RENDER_EXTERNAL_HOSTNAME: host }),
    );
  assert.throws(() => readConfig({ ...hosted, RENDER_GIT_COMMIT: "invalid" }));
  const settings = readConfig(hosted);
  assert.deepEqual(settings.ALLOWED_HOSTS, [
    hosted.RENDER_EXTERNAL_HOSTNAME,
    "127.0.0.1",
  ]);
  assert.deepEqual(settings.ALLOWED_ORIGINS, [
    "https://twiggy-test.onrender.com",
  ]);
  assert.equal(settings.COOKIE_SECURE, true);
  assert.equal(settings.INTERNAL_MCP_URL, "http://127.0.0.1:10000/mcp");
  assert.equal(
    readConfig({ ...env, RAILWAY_GIT_COMMIT_SHA: hosted.RENDER_GIT_COMMIT })
      .RELEASE_SHA,
    hosted.RENDER_GIT_COMMIT,
  );
  const server = createApp(settings).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const health = await fetch(
    "http://127.0.0.1:" + server.address().port + "/health",
  );
  assert.equal(
    health.headers.get("x-twiggy-revision"),
    hosted.RENDER_GIT_COMMIT,
  );
  assert.deepEqual(await health.json(), { ok: true });
});

test("hosted allowlists reject wildcards and proxy trust is limited to named IPs", () => {
  for (const extra of [
    { ALLOWED_HOSTS: "*" },
    { ALLOWED_ORIGINS: "https://*.example.org" },
    { ALLOWED_ORIGINS: "https://app.example.org/path" },
    { TRUSTED_PROXIES: "true" },
    { TRUSTED_PROXIES: "0.0.0.0/0" },
  ]) {
    assert.throws(() => readConfig({ ...env, ...extra }));
  }
  const app = createApp(readConfig(env));
  assert.equal(app.get("trust proxy fn")("192.0.2.1"), true);
  assert.equal(app.get("trust proxy fn")("192.0.2.2"), false);
  assert.equal(createApp().get("trust proxy"), false);
});

test("hosted API checks actual Host, HTTPS origins, preflight, and bearer on originless calls", async (t) => {
  const settings = readConfig(env);
  assert.equal(settings.HOST, "0.0.0.0");
  const server = createApp(settings).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const send = (headers = {}, path = "/health", method = "GET") =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: "127.0.0.1",
          port: server.address().port,
          path,
          method,
          headers: { Host: "api.example.org", ...headers },
        },
        (res) => {
          res.resume();
          res.on("end", () => resolve(res));
        },
      );
      req.on("error", reject);
      req.end();
    });
  const Origin = "https://app.example.org";
  const accepted = await send({ Origin });
  assert.equal(accepted.statusCode, 200);
  assert.equal(accepted.headers["access-control-allow-origin"], Origin);
  assert.equal((await send()).statusCode, 200);
  for (const headers of [
    { Host: "other.example.org", "X-Forwarded-Host": "api.example.org" },
    { Host: "evil@api.example.org" },
    { Origin: "http://app.example.org" },
    { Origin: "https://app.example.org.evil" },
    { Origin: "null" },
  ]) {
    const response = await send(headers);
    assert.equal(response.statusCode, 403);
    assert.equal(response.headers["access-control-allow-origin"], undefined);
  }
  for (const headers of [{}, { Authorization: "Bearer invalid" }, { Origin }]) {
    assert.equal((await send(headers, "/mcp", "POST")).statusCode, 401);
  }
  const preflight = {
    Origin,
    "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers":
      "Authorization, Content-Type, MCP-Protocol-Version",
  };
  const ok = await send(preflight, "/mcp", "OPTIONS");
  assert.equal(ok.statusCode, 204);
  assert.match(ok.headers["access-control-allow-headers"], /authorization/);
  for (const invalid of [
    { "Access-Control-Request-Method": "DELETE" },
    { "Access-Control-Request-Headers": "X-Forwarded-For" },
    { Origin: "https://other.example.org" },
  ]) {
    assert.equal(
      (await send({ ...preflight, ...invalid }, "/mcp", "OPTIONS")).statusCode,
      403,
    );
  }
});
