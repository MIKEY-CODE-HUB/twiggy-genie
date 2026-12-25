import { before, after, test } from "node:test";
import { once } from "node:events";
import { createServer } from "node:net";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { db } from "../src/db.js";

let server, base;
const callback = "https://chatgpt.com/connector/oauth/demo-test";
before(async () => {
  const [database] = await db.$queryRaw`SELECT current_database() AS name`;
  assert.equal(database.name, process.env.TWIGGY_TEST_DB);
  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  base = "http://127.0.0.1:" + port;
  server = createApp({
    ...config,
    OAUTH_ISSUER: base,
    ALLOWED_ORIGINS: [base],
  }).listen(port, "127.0.0.1");
  await once(server, "listening");
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.$disconnect();
});
async function send(path, body, expected = 200, headers = {}) {
  const response = await fetch(new URL(path, base), {
    method: body === undefined ? "GET" : "POST",
    redirect: "manual",
    headers: {
      Connection: "close",
      ...(body
        ? {
            "Content-Type":
              body instanceof URLSearchParams
                ? "application/x-www-form-urlencoded"
                : "application/json",
          }
        : {}),
      ...headers,
    },
    body:
      body === undefined
        ? undefined
        : body instanceof URLSearchParams
          ? body.toString()
          : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, expected);
  return response;
}
async function flow() {
  const client = await (
    await send(
      "/register",
      {
        client_name: "Isolated demo acceptance",
        redirect_uris: [callback],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
      201,
    )
  ).json();
  const verifier = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    client_id: client.client_id,
    response_type: "code",
    redirect_uri: callback,
    scope: "mcp offline_access",
    resource: base + "/mcp",
    state: randomUUID(),
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  const redirect = await send("/authorize?" + params, undefined, 302);
  return {
    client,
    verifier,
    state: params.get("state"),
    path: redirect.headers.get("location"),
    cookie: redirect.headers.get("set-cookie").split(";")[0],
  };
}
function body(f, extra = {}) {
  return new URLSearchParams({
    csrf: f.cookie.split("=")[1],
    decision: "demo",
    ...extra,
  });
}
function consent(f, expected = 302, extra = {}, headers = {}) {
  return send(f.path, body(f, extra), expected, {
    Cookie: f.cookie,
    Origin: base,
    ...headers,
  });
}
async function connectDemo(t) {
  const f = await flow();
  const response = await consent(f);
  const destination = new URL(response.headers.get("location"));
  assert.equal(destination.origin + destination.pathname, callback);
  assert.equal(destination.searchParams.get("state"), f.state);
  const token = await (
    await send(
      "/token",
      new URLSearchParams({
        grant_type: "authorization_code",
        client_id: f.client.client_id,
        code: destination.searchParams.get("code"),
        code_verifier: f.verifier,
        redirect_uri: callback,
        resource: base + "/mcp",
      }),
    )
  ).json();
  assert.equal(token.scope, "mcp");
  assert.equal(token.refresh_token, undefined);
  assert.ok(token.expires_in > 3500 && token.expires_in <= 3600);
  const stored = await db.oAuthToken.findUnique({
    where: {
      hash: createHash("sha256").update(token.access_token).digest("hex"),
    },
    include: { grant: true },
  });
  const user = await db.user.findUnique({
    where: { id: stored.grant.user_id },
    include: { profile: true },
  });
  assert.equal(user.email, null);
  assert.equal(user.password_hash, null);
  assert.equal(user.profile.is_demo, true);
  assert.equal(user.profile.city, "Bengaluru");
  assert.equal(user.profile.diet, "veg");
  assert.deepEqual(user.profile.allergens, ["peanut"]);
  assert.equal(user.profile.budget_paise, 120000);
  await send("/api/me", undefined, 401, {
    Authorization: "Bearer " + token.access_token,
  });
  const sdk = new Client({ name: "demo-oauth", version: "1" });
  t.after(() => sdk.close());
  await sdk.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      requestInit: {
        headers: {
          Authorization: "Bearer " + token.access_token,
          Connection: "close",
        },
      },
    }),
  );
  return { sdk, id: user.id };
}
async function tool(sdk, name, args = {}) {
  const result = await sdk.callTool({ name, arguments: args });
  assert.ok(!result.isError);
  return result.structuredContent;
}

test("explicit demo consent creates separate identities with one-hour MCP-only access and isolated carts", async (t) => {
  const first = await connectDemo(t);
  assert.equal((await tool(first.sdk, "view_cart")).items.length, 0);
  await tool(first.sdk, "add_to_cart", { dish_id: "D0001" });
  const quote = await tool(first.sdk, "preview_order");
  const second = await connectDemo(t);
  assert.notEqual(first.id, second.id);
  assert.equal((await tool(second.sdk, "view_cart")).items.length, 0);
  const foreign = await second.sdk.callTool({
    name: "place_order",
    arguments: { confirmation_id: quote.confirmation_id },
  });
  assert.equal(foreign.isError, true);
  assert.equal(
    await db.order.count({ where: { user_id: { in: [first.id, second.id] } } }),
    0,
  );
  assert.equal((await tool(first.sdk, "view_cart")).total_paise, 34300);
});

test("demo choice retains browser, Origin, CSRF and expiry guards and cannot select an existing account", async () => {
  const f = await flow();
  const count = await db.user.count();
  const page = await send(f.path, undefined, 200, { Cookie: f.cookie });
  assert.match(await page.text(), /Use a fresh demo account/);
  await consent(f, 403, { csrf: "wrong" });
  await consent(f, 403, {}, { Origin: "null" });
  await consent(f, 403, {}, { Origin: "https://evil.example" });
  await send(f.path, body(f), 400, { Origin: base });
  await consent(f, 403, { user_id: randomUUID() });
  await db.oAuthRequest.update({
    where: { id: f.path.split("/").at(-1) },
    data: { expires_at: new Date(0) },
  });
  await consent(f, 400);
  assert.equal(await db.user.count(), count);
});

test("simultaneous demo consent consumes one request and creates exactly one new account", async () => {
  const f = await flow();
  const count = await db.user.count();
  const responses = await Promise.all(
    [1, 2].map(() =>
      fetch(base + f.path, {
        method: "POST",
        body: body(f),
        redirect: "manual",
        headers: { Cookie: f.cookie, Origin: base, Connection: "close" },
      }),
    ),
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [302, 400]);
  assert.equal(await db.user.count(), count + 1);
  assert.equal(
    await db.oAuthCode.count({ where: { client_id: f.client.client_id } }),
    1,
  );
  await consent(f, 400);
  assert.equal(await db.user.count(), count + 1);
});
