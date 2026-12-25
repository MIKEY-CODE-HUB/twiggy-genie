import { randomBytes, randomUUID, createHash } from "node:crypto";
import express from "express";
import { EncryptJWT, jwtDecrypt } from "jose";
import { z } from "zod";
import { mcpAuthRouter } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { OAuthClientMetadataSchema } from "@modelcontextprotocol/sdk/shared/auth.js";
import {
  InvalidClientMetadataError,
  InvalidGrantError,
  InvalidScopeError,
  InvalidTargetError,
  InvalidRequestError,
  InvalidTokenError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { db } from "./db.js";
import { config } from "./config.js";
import { login, authenticate, credentials } from "./auth.js";
import { createAccount, currentUser } from "./profiles.js";
import { requireUser } from "./browser.js";
import { ServiceError } from "./errors.js";

const nonce = () => randomBytes(32).toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const accessPrefix = "tg_oauth_";
const refreshPrefix = "tg_refresh_";
const cookieName = "twiggy_oauth_request";
const allScopes = ["mcp", "offline_access"];
const after = (seconds) => new Date(Date.now() + seconds * 1000);
const key = Buffer.from(config.JWT_SECRET, "hex");
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch],
  );

function scopesFor(scopes) {
  const selected = scopes?.length ? [...new Set(scopes)] : ["mcp"];
  if (
    !selected.includes("mcp") ||
    selected.some((scope) => !allScopes.includes(scope))
  )
    throw new InvalidScopeError(
      "Request only mcp and optionally offline_access",
    );
  return selected;
}
function resourceFor(settings, resource) {
  const expected = settings.OAUTH_ISSUER + "/mcp";
  if (resource && resource.href !== expected)
    throw new InvalidTargetError("Resource must be this server's MCP endpoint");
  return expected;
}
function validRedirect(value) {
  try {
    const url = new URL(value);
    return (
      !url.username &&
      !url.password &&
      !url.hash &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))
    );
  } catch {
    return false;
  }
}

export function auditOAuthRegistration(req, res, next) {
  if (req.method === "POST" && req.path === "/register") {
    res.once("finish", () => {
      const body = req.body;
      const parsed = OAuthClientMetadataSchema.safeParse(body);
      const method = body?.token_endpoint_auth_method;
      const methods = ["none", "client_secret_post", "client_secret_basic"];
      // Operational diagnostics deliberately exclude values, identifiers,
      // callback URLs, names, credentials, tokens and response bodies.
      console.info(
        JSON.stringify({
          event: "oauth_registration",
          status: res.statusCode,
          origin_present: req.get("origin") !== undefined,
          authentication:
            method === undefined
              ? "omitted"
              : methods.includes(method)
                ? method
                : "other",
          redirect_count: Array.isArray(body?.redirect_uris)
            ? body.redirect_uris.length
            : null,
          invalid_redirect_count: Array.isArray(body?.redirect_uris)
            ? body.redirect_uris.filter((uri) => !validRedirect(uri)).length
            : null,
          metadata_valid: parsed.success,
          invalid_fields: parsed.success
            ? []
            : parsed.error.issues
                .map((issue) => issue.path.join("."))
                .slice(0, 12),
          scope_supported:
            typeof body?.scope === "string"
              ? body.scope
                  .split(" ")
                  .every((scope) => allScopes.includes(scope))
              : body?.scope === undefined,
          grants_supported: Array.isArray(body?.grant_types)
            ? body.grant_types.every((v) =>
                ["authorization_code", "refresh_token"].includes(v),
              )
            : null,
          responses_supported: Array.isArray(body?.response_types)
            ? body.response_types.every((v) => v === "code")
            : null,
        }),
      );
    });
  }
  next();
}
async function getClient(id) {
  const row = await db.oAuthClient.findUnique({ where: { id } });
  if (!row) return undefined;
  const secret = row.secret
    ? (await jwtDecrypt(row.secret, key)).payload.secret
    : undefined;
  return { ...row.metadata, ...(secret ? { client_secret: secret } : {}) };
}
async function registerClient(client) {
  // The SDK creates a confidential secret when a method is omitted. Return
  // our actual supported method explicitly, so clients do not infer Basic.
  client = {
    ...client,
    token_endpoint_auth_method:
      client.token_endpoint_auth_method ?? "client_secret_post",
  };
  if (
    client.redirect_uris.length < 1 ||
    client.redirect_uris.length > 5 ||
    client.redirect_uris.some((uri) => !validRedirect(uri)) ||
    !["none", "client_secret_post"].includes(
      client.token_endpoint_auth_method ?? "client_secret_post",
    ) ||
    client.grant_types?.some(
      (type) => !["authorization_code", "refresh_token"].includes(type),
    ) ||
    client.response_types?.some((type) => type !== "code")
  )
    throw new InvalidClientMetadataError(
      "Use HTTPS or loopback redirects and authorization-code authentication",
    );
  if (client.scope) scopesFor(client.scope.split(" "));
  const { client_secret, ...metadata } = client;
  const secret = client_secret
    ? await new EncryptJWT({ secret: client_secret })
        .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
        .encrypt(key)
    : undefined;
  // Only protocol metadata is retained. No remote URLs are fetched here.
  await db.oAuthClient.create({
    data: { id: client.client_id, metadata, secret },
  });
  return client;
}
async function validCode(client, code) {
  if (typeof code !== "string" || code.length > 256)
    throw new InvalidGrantError("Invalid authorization code");
  const row = await db.oAuthCode.findUnique({ where: { hash: digest(code) } });
  if (
    !row ||
    row.client_id !== client.client_id ||
    row.used_at ||
    row.expires_at <= new Date()
  )
    throw new InvalidGrantError("Invalid, expired or used authorization code");
  return row;
}
async function issueTokens(tx, grant, includeRefresh) {
  const access_token = accessPrefix + nonce();
  const refresh_token = includeRefresh ? refreshPrefix + nonce() : undefined;
  const expires_at = new Date(
    Math.min(after(3600).getTime(), grant.expires_at.getTime()),
  );
  await tx.oAuthToken.createMany({
    data: [
      {
        hash: digest(access_token),
        grant_id: grant.id,
        kind: "access",
        expires_at,
      },
      ...(refresh_token
        ? [
            {
              hash: digest(refresh_token),
              grant_id: grant.id,
              kind: "refresh",
              expires_at: grant.expires_at,
            },
          ]
        : []),
    ],
  });
  return {
    access_token,
    token_type: "Bearer",
    expires_in: Math.max(0, Math.floor((expires_at - Date.now()) / 1000)),
    scope: grant.scopes.join(" "),
    ...(refresh_token ? { refresh_token } : {}),
  };
}

async function readAccessToken(settings, token) {
  if (!token.startsWith(accessPrefix) || token.length > 256)
    throw new InvalidTokenError("Invalid OAuth access token");
  const row = await db.oAuthToken.findUnique({
    where: { hash: digest(token) },
    include: { grant: true },
  });
  if (
    !row ||
    row.kind !== "access" ||
    row.expires_at <= new Date() ||
    row.grant.revoked_at ||
    row.grant.expires_at <= new Date() ||
    row.grant.resource !== settings.OAUTH_ISSUER + "/mcp" ||
    !row.grant.scopes.includes("mcp")
  )
    throw new InvalidTokenError("Invalid or expired OAuth access token");
  return row;
}

export function createOAuthProvider(settings) {
  return {
    clientsStore: { getClient, registerClient },
    async verifyAccessToken(token) {
      const row = await readAccessToken(settings, token);
      return {
        token,
        clientId: row.grant.client_id,
        scopes: row.grant.scopes,
        expiresAt: Math.floor(row.expires_at.getTime() / 1000),
        resource: new URL(row.grant.resource),
      };
    },
    async authorize(client, parameters, res) {
      const scopes = scopesFor(parameters.scopes);
      if (
        client.scope &&
        scopes.some((scope) => !client.scope.split(" ").includes(scope))
      )
        throw new InvalidScopeError("Scope exceeds client registration");
      const resource = resourceFor(settings, parameters.resource);
      if (!/^[A-Za-z0-9_-]{43}$/.test(parameters.codeChallenge))
        throw new InvalidRequestError(
          "A valid S256 PKCE challenge is required",
        );
      const browserNonce = nonce();
      const request = await db.oAuthRequest.create({
        data: {
          id: randomUUID(),
          client_id: client.client_id,
          browser_hash: digest(browserNonce),
          parameters: { ...parameters, resource, scopes },
          expires_at: after(600),
        },
      });
      res.cookie(cookieName, browserNonce, {
        httpOnly: true,
        secure: settings.OAUTH_ISSUER.startsWith("https:"),
        sameSite: "lax",
        path: "/oauth/consent",
        maxAge: 600000,
      });
      res.redirect(302, "/oauth/consent/" + request.id);
    },
    async challengeForAuthorizationCode(client, code) {
      return (await validCode(client, code)).challenge;
    },
    async exchangeAuthorizationCode(
      client,
      code,
      _verifier,
      redirectUri,
      resource,
    ) {
      const row = await validCode(client, code);
      if (
        redirectUri !== row.redirect_uri ||
        resourceFor(settings, resource) !== row.resource
      )
        throw new InvalidGrantError("Authorization binding mismatch");
      return db.$transaction(async (tx) => {
        const claimed = await tx.oAuthCode.updateMany({
          where: {
            hash: row.hash,
            used_at: null,
            expires_at: { gt: new Date() },
          },
          data: { used_at: new Date() },
        });
        if (claimed.count !== 1)
          throw new InvalidGrantError("Authorization code already used");
        const grant = await tx.oAuthGrant.create({
          data: {
            id: randomUUID(),
            client_id: row.client_id,
            user_id: row.user_id,
            resource: row.resource,
            scopes: row.scopes,
            expires_at: after(30 * 86400),
          },
        });
        return issueTokens(tx, grant, row.scopes.includes("offline_access"));
      });
    },
    async exchangeRefreshToken(client, token, scopes, resource) {
      if (!token.startsWith(refreshPrefix) || token.length > 256)
        throw new InvalidGrantError("Invalid refresh token");
      const result = await db.$transaction(async (tx) => {
        const hash = digest(token);
        // Serialize rotation and revocation by grant. Replayed refresh tokens
        // revoke the entire grant, including access tokens already issued.
        const found = await tx.oAuthToken.findUnique({ where: { hash } });
        if (!found) return null;
        await tx.$queryRaw`SELECT id FROM "OAuthGrant" WHERE id = ${found.grant_id}::uuid FOR UPDATE`;
        const row = await tx.oAuthToken.findUnique({
          where: { hash },
          include: { grant: true },
        });
        const grant = row.grant;
        if (
          row.kind !== "refresh" ||
          grant.client_id !== client.client_id ||
          grant.revoked_at ||
          grant.expires_at <= new Date() ||
          row.expires_at <= new Date()
        )
          return null;
        if (row.used_at) {
          await tx.oAuthGrant.update({
            where: { id: grant.id },
            data: { revoked_at: new Date() },
          });
          return null;
        }
        if (resourceFor(settings, resource) !== grant.resource)
          throw new InvalidTargetError("Resource mismatch");
        const selected =
          scopes === undefined ? grant.scopes : scopesFor(scopes);
        if (selected.some((scope) => !grant.scopes.includes(scope)))
          throw new InvalidScopeError("Scopes cannot be expanded");
        // Narrowing is permanent for this grant and its replacement tokens.
        await tx.oAuthToken.update({
          where: { hash },
          data: { used_at: new Date() },
        });
        await tx.oAuthGrant.update({
          where: { id: grant.id },
          data: { scopes: selected },
        });
        return issueTokens(
          tx,
          { ...grant, scopes: selected },
          selected.includes("offline_access"),
        );
      });
      if (!result)
        throw new InvalidGrantError(
          "Invalid, expired, revoked or reused refresh token",
        );
      return result;
    },
    async revokeToken(client, request) {
      if (request.token.length > 256) return;
      const token = await db.oAuthToken.findUnique({
        where: { hash: digest(request.token) },
        include: { grant: true },
      });
      if (token?.grant.client_id === client.client_id)
        await db.oAuthGrant.update({
          where: { id: token.grant_id },
          data: { revoked_at: new Date() },
        });
    },
  };
}

async function consentRequest(req) {
  if (!z.uuid().safeParse(req.params.id).success)
    throw new ServiceError(400, "Invalid authorization request");
  const row = await db.oAuthRequest.findUnique({
    where: { id: req.params.id },
    include: { client: true },
  });
  const cookie = req
    .get("cookie")
    ?.split(/;\s*/)
    .find((part) => part.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  if (
    !row ||
    row.used_at ||
    row.expires_at <= new Date() ||
    !cookie ||
    cookie.length > 256 ||
    digest(cookie) !== row.browser_hash
  )
    throw new ServiceError(
      400,
      "Authorization expired or belongs to another browser. Restart the connection.",
    );
  return { row, cookie };
}
function consentHtml(row, csrf, error = "") {
  const data = row.parameters;
  const destinations = [
    ...new Set(
      row.client.metadata.redirect_uris.map((uri) => new URL(uri).origin),
    ),
  ];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Connect Twiggy Genie</title>
<style>body{font:17px system-ui;max-width:580px;margin:6vh auto;padding:24px;background:#142c25;color:#f3f5ee}label,input,button{display:block;margin:14px 0}input{box-sizing:border-box;padding:12px;width:100%}button{padding:12px 20px;cursor:pointer}small{overflow-wrap:anywhere}.error{color:#ffb7a5}</style>
<h1>Connect Twiggy Genie</h1><p>Requested by <strong>${escape(row.client.metadata.client_name || "Unverified MCP client")}</strong>.</p>
<p>Check the destination before allowing access:</p><small>${destinations.map(escape).join("<br>")}</small>
<p>This client can search menus, read and edit your cart, preview, place, track and cancel simulated orders using your saved restrictions. It may see delivery details in quotes and orders.</p>
<p>All orders are simulations. Approve the exact order in your assistant before placement. ${data.scopes.includes("offline_access") ? "This connection can renew access for up to 30 days unless revoked." : "Access expires after one hour."}</p>
${error ? `<p class="error" role="alert">${escape(error)}</p>` : ""}
<form method="post" action="/oauth/consent/${row.id}"><input type="hidden" name="csrf" value="${escape(csrf)}">
<label>Email<input type="email" name="email" autocomplete="username" required maxlength="254"></label>
<label>Password<input type="password" name="password" autocomplete="current-password" required maxlength="128"></label>
<button name="decision" value="allow" type="submit">Sign in and allow connection</button>
<button name="decision" value="deny" type="submit" formnovalidate>Deny connection</button></form>
<p>Use your existing Twiggy account. <a href="/">Open Twiggy Genie</a> to create one first. Your password is submitted only to this Twiggy origin.</p>
<hr><h2>Try with a fresh demo</h2>
<p>No personal account needed. Create an isolated vegetarian Bengaluru test profile: peanut excluded, ₹1,200 budget and a demo delivery point. It starts with an empty cart and no orders. This connects only the new demo profile for one hour, without refresh access or access to an existing account.</p>
<form method="post" action="/oauth/consent/${row.id}"><input type="hidden" name="csrf" value="${escape(csrf)}"><button name="decision" value="demo" type="submit">Use a fresh demo account</button></form>
</html>`;
}

function consentPolicy(res, row) {
  // A no-referrer policy also turns native form POST Origin into null.
  // Preserve the origin on this same-origin form, while sending no Referer
  // to the external callback. Exact Origin, browser nonce and CSRF stay required.
  res.set("Referrer-Policy", "same-origin");
  // Browsers may apply form-action to redirects after the consent POST.
  // Permit only this validated, selected callback origin for that response.
  const destination = new URL(row.parameters.redirectUri).origin;
  res.set(
    "Content-Security-Policy",
    res
      .get("Content-Security-Policy")
      .replace(
        "form-action 'self';",
        "form-action 'self' " + destination + ";",
      ),
  );
}

export function installOAuth(app, settings, accountLimit) {
  if (!settings.OAUTH_ISSUER) return;
  const provider = createOAuthProvider(settings);
  app.get("/oauth/consent/:id", async (req, res) => {
    const { row, cookie } = await consentRequest(req);
    consentPolicy(res, row);
    res.type("html").send(consentHtml(row, cookie));
  });
  app.post(
    "/oauth/consent/:id",
    accountLimit,
    express.urlencoded({ extended: false, limit: "4kb", inflate: false }),
    async (req, res) => {
      if (req.get("origin") !== settings.OAUTH_ISSUER)
        throw new ServiceError(403, "Browser origin required");
      const { row, cookie } = await consentRequest(req);
      consentPolicy(res, row);
      const parsed = z
        .strictObject({
          csrf: z.string().max(256),
          decision: z.enum(["allow", "deny", "demo"]),
          email: z.string().optional(),
          password: z.string().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success || parsed.data.csrf !== cookie)
        throw new ServiceError(403, "Invalid consent submission");
      let user;
      if (parsed.data.decision === "allow") {
        // Only credential fields reach the existing login service.
        const credentialInput = credentials.safeParse({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (!credentialInput.success)
          return res
            .status(400)
            .type("html")
            .send(
              consentHtml(row, cookie, "Enter your Twiggy email and password."),
            );
        try {
          user = await authenticate(
            "Bearer " + (await login(credentialInput.data)).token,
          );
        } catch (error) {
          if (error instanceof ServiceError && error.status === 401)
            return res
              .status(401)
              .type("html")
              .send(
                consentHtml(row, cookie, "Email or password was not accepted."),
              );
          throw error;
        }
      }
      const code = nonce();
      await db.$transaction(async (tx) => {
        const claimed = await tx.oAuthRequest.updateMany({
          where: { id: row.id, used_at: null, expires_at: { gt: new Date() } },
          data: { used_at: new Date() },
        });
        if (claimed.count !== 1)
          throw new ServiceError(400, "Authorization request already used");
        if (parsed.data.decision === "demo")
          user = await createAccount(
            {
              city: "Bengaluru",
              diet: "veg",
              allergens: ["peanut"],
              budget: 1200,
            },
            undefined,
            tx,
          );
        if (user)
          await tx.oAuthCode.create({
            data: {
              hash: digest(code),
              client_id: row.client_id,
              user_id: user.id,
              redirect_uri: row.parameters.redirectUri,
              challenge: row.parameters.codeChallenge,
              scopes:
                parsed.data.decision === "demo"
                  ? ["mcp"]
                  : row.parameters.scopes,
              resource: row.parameters.resource,
              expires_at: after(120),
            },
          });
      });
      const destination = new URL(row.parameters.redirectUri);
      if (row.parameters.state !== undefined)
        destination.searchParams.set("state", row.parameters.state);
      destination.searchParams.set(
        user ? "code" : "error",
        user ? code : "access_denied",
      );
      res.clearCookie(cookieName, { path: "/oauth/consent" });
      res.redirect(302, destination.href);
    },
  );
  app.use(
    mcpAuthRouter({
      provider,
      issuerUrl: new URL(settings.OAUTH_ISSUER),
      resourceServerUrl: new URL(settings.OAUTH_ISSUER + "/mcp"),
      scopesSupported: allScopes,
      resourceName: "Twiggy Genie",
      clientRegistrationOptions: { clientSecretExpirySeconds: 60 * 86400 },
    }),
  );
}

export function requireMcpUser(settings) {
  return async (req, res, next) => {
    const token = /^Bearer ([^\s]+)$/i.exec(
      req.get("authorization") ?? "",
    )?.[1];
    if (!settings.OAUTH_ISSUER || !token?.startsWith(accessPrefix))
      return requireUser(req, res, next);
    let row;
    try {
      row = await readAccessToken(settings, token);
    } catch (error) {
      if (error instanceof InvalidTokenError)
        throw new ServiceError(401, error.message);
      throw error;
    }
    req.user = await currentUser(row.grant.user_id);
    req.bearer = "Bearer " + token;
    next();
  };
}
