import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { db } from "../src/db.js";

let server, base, settings, identity;
const callback = "https://chatgpt.com/connector/oauth/synthetic-test";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const challenge = (s) => createHash("sha256").update(s).digest("base64url");
const freshVerifier = () => randomBytes(32).toString("base64url");
before(async () => {
  const [database] = await db.$queryRaw`SELECT current_database() AS name`;
  assert.equal(database.name, process.env.TWIGGY_TEST_DB);
  assert.match(database.name, /^twiggy_test_[0-9a-f]{32}$/);
  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  base = "http://127.0.0.1:" + port;
  settings = { ...config, OAUTH_ISSUER: base, ALLOWED_ORIGINS: [base] };
  server = createApp(settings).listen(port, "127.0.0.1");
  await once(server, "listening");
  identity = {
    email: randomUUID() + "@example.test",
    password: randomUUID(),
    profile: {
      city: "Bengaluru",
      diet: "veg",
      allergens: ["peanut"],
      budget: 500,
      address_label: "Synthetic OAuth point",
      lat: 12.9716,
      lng: 77.5946,
    },
  };
  await request("/api/auth/signup", identity, 201);
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.$disconnect();
});

async function request(path, body, expected = 200, headers = {}) {
  const response = await fetch(new URL(path, base), {
    method: body === undefined ? "GET" : "POST",
    redirect: "manual",
    headers: {
      Connection: "close",
      ...(body === undefined
        ? {}
        : {
            "Content-Type":
              body instanceof URLSearchParams
                ? "application/x-www-form-urlencoded"
                : "application/json",
          }),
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
  assert.equal(
    response.status,
    expected,
    path.split("?")[0] + " unexpected status",
  );
  return response;
}
async function client(overrides = {}) {
  return (
    await request(
      "/register",
      {
        redirect_uris: [callback],
        client_name: "Synthetic & <external> client",
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        ...overrides,
      },
      201,
    )
  ).json();
}
async function start(c, overrides = {}) {
  const verifier = freshVerifier();
  const params = new URLSearchParams({
    client_id: c.client_id,
    response_type: "code",
    redirect_uri: c.redirect_uris[0],
    scope: "mcp offline_access",
    code_challenge: challenge(verifier),
    code_challenge_method: "S256",
    state: randomUUID(),
    resource: base + "/mcp",
    ...overrides,
  });
  const response = await request("/authorize?" + params, undefined, 302);
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  return {
    c,
    verifier,
    params,
    cookie,
    path: response.headers.get("location"),
  };
}
async function approve(flow, fields = {}, expected = 302, extra = {}) {
  const csrf = flow.cookie?.split("=")[1];
  return request(
    flow.path,
    new URLSearchParams({
      csrf,
      email: identity.email,
      password: identity.password,
      decision: "allow",
      ...fields,
    }),
    expected,
    { Cookie: flow.cookie, Origin: base, ...extra },
  );
}
async function approved(c = undefined, overrides = {}) {
  const flow = await start(c ?? (await client()), overrides);
  const response = await approve(flow);
  const returned = new URL(response.headers.get("location"));
  assert.equal(returned.searchParams.get("state"), flow.params.get("state"));
  return { ...flow, code: returned.searchParams.get("code") };
}
async function token(flow, overrides = {}, expected = 200) {
  return (
    await request(
      "/token",
      new URLSearchParams({
        grant_type: "authorization_code",
        client_id: flow.c.client_id,
        ...(flow.c.client_secret
          ? { client_secret: flow.c.client_secret }
          : {}),
        code: flow.code,
        code_verifier: flow.verifier,
        redirect_uri: flow.c.redirect_uris[0],
        resource: base + "/mcp",
        ...overrides,
      }),
      expected,
    )
  ).json();
}
async function refresh(c, value, overrides = {}, expected = 200) {
  return (
    await request(
      "/token",
      new URLSearchParams({
        grant_type: "refresh_token",
        client_id: c.client_id,
        ...(c.client_secret ? { client_secret: c.client_secret } : {}),
        refresh_token: value,
        resource: base + "/mcp",
        ...overrides,
      }),
      expected,
    )
  ).json();
}
async function mcp(t, access) {
  const sdk = new Client({ name: "oauth-acceptance", version: "1" });
  t.after(() => sdk.close());
  await sdk.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      requestInit: {
        headers: { Authorization: "Bearer " + access, Connection: "close" },
      },
    }),
  );
  return sdk;
}
async function call(sdk, name, args = {}) {
  const result = await sdk.callTool({ name, arguments: args });
  assert.ok(!result.isError, "MCP action must succeed");
  return result.structuredContent;
}

test("OAuth discovery advertises the exact trusted resource and preserves unauthenticated denial", async () => {
  const res = await request("/mcp", undefined, 401);
  assert.equal(
    res.headers.get("www-authenticate"),
    `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp", scope="mcp"`,
  );
  const resource = await (
    await request("/.well-known/oauth-protected-resource/mcp")
  ).json();
  assert.equal(resource.resource, base + "/mcp");
  assert.deepEqual(resource.authorization_servers, [base + "/"]);
  const metadata = await (
    await request("/.well-known/oauth-authorization-server")
  ).json();
  assert.deepEqual(metadata.code_challenge_methods_supported, ["S256"]);
  assert.equal(metadata.registration_endpoint, base + "/register");
  assert.ok(!metadata.client_id_metadata_document_supported);
  const forwarded = await (
    await request("/.well-known/oauth-authorization-server", undefined, 200, {
      "X-Forwarded-Host": "wrong.example",
      "X-Forwarded-Proto": "https",
    })
  ).json();
  assert.equal(forwarded.issuer, base + "/");
});

test("official SDK performs discovery, dynamic registration, PKCE and authenticated MCP checkout", async (t) => {
  let info, tokens, verifier, authorization;
  const provider = {
    redirectUrl: callback,
    clientMetadata: {
      redirect_uris: [callback],
      client_name: "SDK OAuth acceptance",
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: "mcp offline_access",
    },
    clientInformation: () => info,
    saveClientInformation: (value) => {
      info = value;
    },
    tokens: () => tokens,
    saveTokens: (value) => {
      tokens = value;
    },
    codeVerifier: () => verifier,
    saveCodeVerifier: (value) => {
      verifier = value;
    },
    redirectToAuthorization: (value) => {
      authorization = value;
    },
  };
  assert.equal(
    await auth(provider, {
      serverUrl: base + "/mcp",
      scope: "mcp offline_access",
    }),
    "REDIRECT",
  );
  const redirect = await request(authorization.href, undefined, 302);
  const cookie = redirect.headers.get("set-cookie").split(";")[0];
  const consent = await request(
    redirect.headers.get("location"),
    undefined,
    200,
    { Cookie: cookie },
  );
  assert.match(await consent.text(), /Sign in and allow connection/);
  const approval = await approve({
    cookie,
    path: redirect.headers.get("location"),
  });
  const code = new URL(approval.headers.get("location")).searchParams.get(
    "code",
  );
  assert.equal(
    await auth(provider, { serverUrl: base + "/mcp", authorizationCode: code }),
    "AUTHORIZED",
  );
  const sdk = await mcp(t, tokens.access_token);
  assert.equal((await sdk.listTools()).tools.length, 8);
  assert.ok(
    (await call(sdk, "search_restaurants", { restaurant_name: "Chaat Hub 1" }))
      .restaurants.length,
  );
  assert.equal(
    (await call(sdk, "get_menu", { restaurant_id: "R001" })).dishes.length,
    25,
  );
  await call(sdk, "add_to_cart", { dish_id: "D0001" });
  const quote = await call(sdk, "preview_order");
  assert.equal(quote.total_paise, 34300);
  assert.equal(
    await db.order.count({ where: { confirmation_id: quote.confirmation_id } }),
    0,
  );
  const order = await call(sdk, "place_order", {
    confirmation_id: quote.confirmation_id,
  });
  assert.equal(order.total_paise, 34300);
  assert.equal((await call(sdk, "view_cart")).total_paise, 0);
  assert.equal(
    (await call(sdk, "track_order", { order_id: order.order_id })).status,
    "PLACED",
  );
  assert.equal(
    (await call(sdk, "cancel_order", { order_id: order.order_id })).status,
    "CANCELLED",
  );
  await request("/api/me", undefined, 401, {
    Authorization: "Bearer " + tokens.access_token,
  });
});

test("OAuth rejects unsafe registrations, unregistered callbacks, missing PKCE and invalid scope/resource", async () => {
  await request(
    "/register",
    {
      redirect_uris: ["https://evil.example/#fragment"],
      token_endpoint_auth_method: "none",
    },
    400,
  );
  await request(
    "/register",
    {
      redirect_uris: ["http://evil.example/callback"],
      token_endpoint_auth_method: "none",
    },
    400,
  );
  const c = await client();
  await request(
    "/authorize?" +
      new URLSearchParams({
        client_id: c.client_id,
        redirect_uri: "https://wrong.example/callback",
      }),
    undefined,
    400,
  );
  for (const [override, code] of [
    [{ code_challenge_method: "plain" }, "invalid_request"],
    [{ code_challenge: "" }, "invalid_request"],
    [{ scope: "admin" }, "invalid_scope"],
    [{ resource: "https://wrong.example/mcp" }, "invalid_target"],
  ]) {
    const flow = await start(c, override);
    assert.equal(flow.cookie, undefined);
    assert.equal(new URL(flow.path).searchParams.get("error"), code);
  }
});

test("OAuth consent binds browser and Origin, escapes client text and never reflects a bad password", async () => {
  const flow = await start(await client());
  await request(flow.path, undefined, 400);
  const page = await request(flow.path, undefined, 200, {
    Cookie: flow.cookie,
  });
  assert.match(
    page.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.match(
    page.headers.get("content-security-policy"),
    /form-action 'self' https:\/\/chatgpt.com;/,
  );
  assert.equal(page.headers.get("referrer-policy"), "same-origin");
  const ordinary = await request("/health");
  assert.equal(ordinary.headers.get("referrer-policy"), "no-referrer");
  assert.match(await page.text(), /Synthetic &amp; &lt;external&gt;/);
  await approve(flow, { csrf: "wrong" }, 403);
  await approve(flow, {}, 403, { Origin: "https://evil.example" });
  await approve(flow, {}, 403, { Origin: "null" });
  await request(
    flow.path,
    new URLSearchParams({ csrf: flow.cookie.split("=")[1], decision: "deny" }),
    403,
    { Cookie: flow.cookie },
  );
  const secret = randomUUID();
  const denied = await approve(flow, { password: secret }, 401);
  assert.equal(denied.headers.get("referrer-policy"), "same-origin");
  assert.ok(!(await denied.text()).includes(secret));
  const response = await approve(flow, { decision: "deny" });
  assert.equal(
    new URL(response.headers.get("location")).searchParams.get("error"),
    "access_denied",
  );
  assert.equal(
    await db.oAuthCode.count({ where: { client_id: flow.c.client_id } }),
    0,
  );
  await approve(flow, {}, 400);
});

test("OAuth codes bind PKCE, client, callback and resource and only one concurrent exchange succeeds", async () => {
  const flow = await approved();
  assert.equal(
    (await token(flow, { code_verifier: freshVerifier() }, 400)).error,
    "invalid_grant",
  );
  assert.equal(
    (await token(flow, { redirect_uri: "https://wrong.example/" }, 400)).error,
    "invalid_grant",
  );
  assert.equal(
    (await token(flow, { resource: "https://wrong.example/mcp" }, 400)).error,
    "invalid_target",
  );
  const other = await client();
  assert.equal(
    (await token({ ...flow, c: other }, {}, 400)).error,
    "invalid_grant",
  );
  const body = new URLSearchParams({
    client_id: flow.c.client_id,
    grant_type: "authorization_code",
    code: flow.code,
    code_verifier: flow.verifier,
    redirect_uri: callback,
    resource: base + "/mcp",
  });
  const results = await Promise.all(
    [1, 2].map(() => fetch(base + "/token", { method: "POST", body })),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await token(flow, {}, 400)).error, "invalid_grant");
});

test("OAuth refresh rotation persists, rejects scope escalation and revokes on reuse", async (t) => {
  const flow = await approved();
  const first = await token(flow);
  const saved = await db.oAuthToken.findUnique({
    where: { hash: hash(first.access_token) },
  });
  assert.equal(saved.hash.includes(first.access_token), false);
  await refresh(flow.c, first.refresh_token, { scope: "mcp admin" }, 400);
  await refresh(
    flow.c,
    first.refresh_token,
    { resource: "https://wrong.example/mcp" },
    400,
  );
  const rotated = await refresh(flow.c, first.refresh_token);
  assert.notEqual(rotated.refresh_token, first.refresh_token);
  const sdk = await mcp(t, rotated.access_token);
  assert.equal((await call(sdk, "view_cart")).items.length, 0);
  assert.equal(
    (await refresh(flow.c, first.refresh_token, {}, 400)).error,
    "invalid_grant",
  );
  const result = await request(
    "/mcp",
    { jsonrpc: "2.0", method: "tools/list", id: 1 },
    401,
    {
      Authorization: "Bearer " + rotated.access_token,
      Accept: "application/json, text/event-stream",
    },
  );
  assert.match(result.headers.get("www-authenticate"), /resource_metadata/);
  await refresh(flow.c, rotated.refresh_token, {}, 400);
});

test("OAuth confidential clients store encrypted secrets and enforce them at exchange/revocation", async () => {
  const c = await client({ token_endpoint_auth_method: "client_secret_post" });
  assert.equal(typeof c.client_secret, "string");
  const row = await db.oAuthClient.findUnique({ where: { id: c.client_id } });
  assert.ok(!JSON.stringify(row).includes(c.client_secret));
  const flow = await approved(c);
  assert.equal(
    (await token(flow, { client_secret: "wrong" }, 400)).error,
    "invalid_client",
  );
  const issued = await token(flow);
  await request(
    "/revoke",
    new URLSearchParams({
      client_id: c.client_id,
      client_secret: c.client_secret,
      token: issued.refresh_token,
    }),
  );
  await refresh(c, issued.refresh_token, {}, 400);
});

test("OAuth registration explicitly resolves an omitted authentication method to secret POST", async () => {
  const c = await client({ token_endpoint_auth_method: undefined });
  assert.equal(c.token_endpoint_auth_method, "client_secret_post");
  assert.equal(typeof c.client_secret, "string");
  const flow = await approved(c);
  assert.equal(
    (await token(flow, { client_secret: "wrong" }, 400)).error,
    "invalid_client",
  );
  const issued = await token(flow);
  assert.ok(issued.access_token);
});

test("OAuth tokens, consent and codes expire; access reloads current profile restrictions", async (t) => {
  const flow = await approved();
  await db.oAuthCode.update({
    where: { hash: hash(flow.code) },
    data: { expires_at: new Date(0) },
  });
  await token(flow, {}, 400);
  const pending = await start(flow.c);
  await db.oAuthRequest.update({
    where: { id: pending.path.split("/").at(-1) },
    data: { expires_at: new Date(0) },
  });
  await approve(pending, {}, 400);
  const next = await approved(flow.c);
  const issued = await token(next);
  const sdk = await mcp(t, issued.access_token);
  const row = await db.oAuthToken.findUnique({
    where: { hash: hash(issued.access_token) },
    include: { grant: true },
  });
  await db.profile.update({
    where: { user_id: row.grant.user_id },
    data: { budget_paise: 20000 },
  });
  const denied = await sdk.callTool({
    name: "add_to_cart",
    arguments: { dish_id: "D0001" },
  });
  assert.equal(denied.isError, true);
  await db.oAuthToken.update({
    where: { hash: row.hash },
    data: { expires_at: new Date(0) },
  });
  await request("/mcp", {}, 401, {
    Authorization: "Bearer " + issued.access_token,
  });
});

test("OAuth registration and grants survive a new application instance at the same issuer", async (t) => {
  const flow = await approved();
  const issued = await token(flow);
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  server = createApp(settings).listen(port, "127.0.0.1");
  await once(server, "listening");
  const sdk = await mcp(t, issued.access_token);
  assert.equal((await call(sdk, "view_cart")).total_paise, 0);
  const renewed = await refresh(flow.c, issued.refresh_token);
  const next = await mcp(t, renewed.access_token);
  assert.equal((await next.listTools()).tools.length, 8);
  await request(
    "/revoke",
    new URLSearchParams({
      client_id: flow.c.client_id,
      token: renewed.access_token,
    }),
  );
  await request("/mcp", {}, 401, {
    Authorization: "Bearer " + renewed.access_token,
  });
});

test("OAuth connections stay scoped to the consenting account and other clients cannot revoke them", async (t) => {
  const c = await client();
  const other = {
    ...identity,
    email: randomUUID() + "@example.test",
    password: randomUUID(),
  };
  await request("/api/auth/signup", other, 201);
  const firstFlow = await approved(c);
  const first = await token(firstFlow);
  const secondFlow = await start(c);
  const response = await approve(secondFlow, {
    email: other.email,
    password: other.password,
  });
  const second = await token({
    ...secondFlow,
    code: new URL(response.headers.get("location")).searchParams.get("code"),
  });
  const a = await mcp(t, first.access_token),
    b = await mcp(t, second.access_token);
  await call(b, "add_to_cart", { dish_id: "D0001" });
  assert.equal((await call(a, "view_cart")).items.length, 0);
  assert.equal((await call(b, "view_cart")).items.length, 1);
  const foreign = await client();
  await request(
    "/revoke",
    new URLSearchParams({
      client_id: foreign.client_id,
      token: second.access_token,
    }),
  );
  assert.equal((await call(b, "view_cart")).items.length, 1);
  const narrowed = await refresh(c, second.refresh_token, { scope: "mcp" });
  assert.equal(narrowed.refresh_token, undefined);
  assert.equal(narrowed.scope, "mcp");
});
