// Explicitly authorized synthetic OAuth/MCP acceptance, not an assistant UI test.
// No provider/model calls. Credentials, state, codes and tokens remain in memory.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.argv[2];
const demo = process.argv.includes("--demo");
const outputPath = process.argv.slice(3).find((value) => value !== "--demo");
assert.equal(new URL(base).origin, base);
assert.equal(new URL(base).protocol, "https:");
const revision = process.env.DEPLOYED_SHA;
assert.match(revision ?? "", /^[0-9a-f]{40}$/);
const report = {
  schema_version: 1,
  started_at: new Date().toISOString(),
  origin: base,
  expected_revision: revision,
  scope: "Official SDK OAuth and MCP over public HTTPS; not ChatGPT/Claude UI",
  provider_generation_attempts: 0,
  account_mode: demo ? "fresh_isolated_demo" : "synthetic_password_account",
  checks: [],
};
const callback = "https://client.example.test/twiggy-acceptance";
let info, tokens, verifier, authorization, legacy, sdk, placed, requestStage;
let operation = "discovery_and_consent";
async function observedFetch(input, init) {
  const url = new URL(input instanceof Request ? input.url : input);
  const known = ["/mcp", "/token", "/register", "/authorize", "/revoke"];
  const stage = {
    path: known.includes(url.pathname) ? url.pathname : "metadata",
    method: init?.method ?? (input instanceof Request ? input.method : "GET"),
  };
  requestStage = stage;
  const response = await fetch(input, init);
  stage.received_status = response.status;
  return response;
}
async function send(path, body, status = 200, headers = {}) {
  const url = new URL(path, base);
  assert.equal(
    url.origin,
    base,
    "Only this application receives test requests",
  );
  requestStage = {
    path: url.pathname.startsWith("/oauth/consent/")
      ? "/oauth/consent/:id"
      : url.pathname,
    expected_status: status,
  };
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: {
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
    redirect: "manual",
    signal: AbortSignal.timeout(90000),
  });
  requestStage.received_status = response.status;
  assert.equal(response.status, status, url.pathname + " HTTP status");
  return response;
}
async function owned(path) {
  return (
    await send("/api/" + path, undefined, 200, {
      Authorization: "Bearer " + legacy,
    })
  ).json();
}
async function tool(name, args = {}) {
  operation = "tool:" + name;
  const result = await sdk.callTool({ name, arguments: args });
  assert.ok(!result.isError, name + " must succeed");
  assert.deepEqual(
    JSON.parse(result.content[0].text),
    result.structuredContent,
  );
  return result.structuredContent;
}
try {
  const health = await send("/health");
  assert.equal(health.headers.get("x-twiggy-revision"), revision);
  assert.equal(health.headers.get("referrer-policy"), "no-referrer");
  const discovery = await send("/mcp", undefined, 401);
  assert.ok(
    discovery.headers
      .get("www-authenticate")
      .includes(base + "/.well-known/oauth-protected-resource/mcp"),
  );
  const prm = await (
    await send("/.well-known/oauth-protected-resource/mcp")
  ).json();
  assert.equal(prm.resource, base + "/mcp");
  const identity = demo
    ? undefined
    : {
        email: randomUUID() + "@example.test",
        password: randomUUID(),
        profile: {
          city: "Bengaluru",
          diet: "veg",
          allergens: ["peanut"],
          budget: 1200,
          address_label: "Synthetic OAuth acceptance point",
          lat: 12.9716,
          lng: 77.5946,
        },
      };
  if (!demo)
    legacy = (await (await send("/api/auth/signup", identity, 201)).json())
      .token;
  const provider = {
    redirectUrl: callback,
    clientMetadata: {
      redirect_uris: [callback],
      client_name: "SDK interoperability acceptance",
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
      fetchFn: observedFetch,
    }),
    "REDIRECT",
  );
  const redirect = await send(authorization.href, undefined, 302);
  const cookie = redirect.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  const session = cookie.split(";")[0];
  const path = redirect.headers.get("location");
  const page = await send(path, undefined, 200, { Cookie: session });
  assert.equal(page.headers.get("referrer-policy"), "same-origin");
  assert.match(await page.text(), /Sign in and allow connection/);
  const consent = await send(
    path,
    new URLSearchParams({
      csrf: session.split("=")[1],
      decision: demo ? "demo" : "allow",
      ...(!demo ? { email: identity.email, password: identity.password } : {}),
    }),
    302,
    { Cookie: session, Origin: base },
  );
  const returned = new URL(consent.headers.get("location"));
  assert.equal(returned.origin + returned.pathname, callback);
  assert.equal(
    returned.searchParams.get("state"),
    authorization.searchParams.get("state"),
  );
  assert.equal(
    await auth(provider, {
      serverUrl: base + "/mcp",
      authorizationCode: returned.searchParams.get("code"),
      fetchFn: observedFetch,
    }),
    "AUTHORIZED",
  );
  report.checks.push(
    "public revision, resource discovery, DCR, S256 PKCE, Secure consent cookie and account consent",
  );
  if (demo) {
    assert.equal(tokens.scope, "mcp");
    assert.equal(tokens.refresh_token, undefined);
    assert.ok(tokens.expires_in > 3500 && tokens.expires_in <= 3600);
    report.checks.push(
      "fresh demo consent without credentials; one-hour MCP scope and no refresh token",
    );
  }
  sdk = new Client({ name: "twiggy-oauth-acceptance", version: "1" });
  operation = "sdk_connect";
  await sdk.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      authProvider: provider,
      fetch: observedFetch,
    }),
  );
  operation = "list_tools";
  const tools = (await sdk.listTools()).tools.map((value) => value.name).sort();
  assert.deepEqual(
    tools,
    [
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
    ].sort(),
  );
  const restaurants = await tool("search_restaurants", {
    restaurant_name: "Chaat Hub 1",
  });
  assert.ok(restaurants.restaurants.length);
  assert.equal(
    (await tool("get_menu", { restaurant_id: "R001" })).dishes.length,
    25,
  );
  await tool("add_to_cart", { dish_id: "D0001" });
  assert.equal((await tool("view_cart")).total_paise, 34300);
  const quote = await tool("preview_order");
  assert.equal(quote.total_paise, 34300);
  if (!demo) assert.equal((await owned("orders")).orders.length, 0);
  placed = await tool("place_order", {
    confirmation_id: quote.confirmation_id,
  });
  assert.equal(placed.total_paise, 34300);
  if (!demo) assert.equal((await owned("orders")).orders.length, 1);
  assert.equal(
    (await tool("track_order", { order_id: placed.order_id })).status,
    "PLACED",
  );
  assert.equal(
    (await tool("cancel_order", { order_id: placed.order_id })).status,
    "CANCELLED",
  );
  placed = undefined;
  assert.equal((await tool("view_cart")).items.length, 0);
  report.checks.push(
    demo
      ? "all eight MCP tools over demo OAuth; no placement call before fixture approval; one INR 343 simulated order cancelled"
      : "all eight MCP tools over OAuth; no purchase before fixture approval; one INR 343 simulated order cancelled",
  );
  await send("/api/me", undefined, 401, {
    Authorization: "Bearer " + tokens.access_token,
  });
  operation = "scope_refresh_revocation";
  const refreshed = demo
    ? tokens
    : await (
        await send(
          "/token",
          new URLSearchParams({
            grant_type: "refresh_token",
            client_id: info.client_id,
            refresh_token: tokens.refresh_token,
            resource: base + "/mcp",
          }),
        )
      ).json();
  if (!demo)
    assert.ok(
      refreshed.refresh_token &&
        refreshed.refresh_token !== tokens.refresh_token,
    );
  await send(
    "/revoke",
    new URLSearchParams({
      client_id: info.client_id,
      token: demo ? refreshed.access_token : refreshed.refresh_token,
    }),
  );
  await send("/mcp", {}, 401, {
    Authorization: "Bearer " + refreshed.access_token,
  });
  report.checks.push(
    demo
      ? "MCP-only demo token rejected by private REST; revocation rejected subsequent MCP access"
      : "MCP-only token rejected by private REST; refresh rotated; revocation rejected subsequent MCP access",
  );
  report.status = "passed";
} catch (error) {
  report.status = "failed";
  // Error messages may contain an OAuth redirect or a token. Keep only the type.
  report.failure = {
    name: error.name,
    operation,
    ...(typeof error.code === "number" ? { code: error.code } : {}),
    timed_out: /timed out|timeout/i.test(error.message ?? ""),
    request: requestStage,
  };
  process.exitCode = 1;
} finally {
  if (sdk && placed) {
    try {
      await sdk.callTool({
        name: "cancel_order",
        arguments: { order_id: placed.order_id },
      });
    } catch {
      /* outcome is already recorded */
    }
  }
  if (sdk) await sdk.close();
  report.finished_at = new Date().toISOString();
  if (outputPath)
    await writeFile(outputPath, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
