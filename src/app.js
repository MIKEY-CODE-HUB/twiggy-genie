import { z } from "zod";
import { groupAction, listGroups, groupInput } from "./groups.js";
import express from "express";
import { fileURLToPath } from "node:url";
import { browserRoutes, requireUser } from "./browser.js";
import { agentRoutes } from "./agent/routes.js";
import { rateLimit } from "express-rate-limit";
import { config } from "./config.js";
import { configureHttp } from "./http-policy.js";
import {
  editInput,
  empty,
  placeInput,
  orderInput,
} from "./commerce-schemas.js";
import { editCart, removeCartRestriction, viewCart } from "./cart.js";
import { previewOrder, placeOrder } from "./checkout.js";
import { trackOrder, cancelOrder, orderHistory } from "./orders.js";
import { streamOrder } from "./order-stream.js";
import { db } from "./db.js";
import {
  registration,
  credentials,
  signup,
  login,
  evaluationToken,
} from "./auth.js";
import { evaluation, profilePatch, updateProfile } from "./profiles.js";
import { getMenu, searchRestaurants } from "./catalogue.js";
import { menuInput, searchInput } from "./catalogue-schemas.js";
import { handleMcp } from "./mcp.js";
import {
  installOAuth,
  requireMcpUser,
  auditOAuthRegistration,
} from "./oauth.js";
import { ServiceError } from "./errors.js";

function jsonRoute(schema, handler, status = 200) {
  return async (req, res) => {
    const parsed = schema.safeParse(
      schema === empty && req.body === undefined ? {} : req.body,
    );
    if (!parsed.success)
      return res.status(400).json({
        code: "INVALID_INPUT",
        error: "Invalid input",
        issues: parsed.error.issues.map(({ path, message }) => ({
          path,
          message,
        })),
      });
    const result = await handler(parsed.data, req.user);
    res.status(status).json(result);
  };
}

function limiter(limit) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      code: "RATE_LIMITED",
      error: "Too many requests. Retry in a minute.",
    },
  });
}

export function createApp(settings = config, options = {}) {
  const app = express();
  const started_at = new Date().toISOString();
  app.disable("x-powered-by");
  if (settings.OAUTH_ISSUER) app.use(auditOAuthRegistration);
  configureHttp(app, settings);
  app.use(express.json({ limit: "64kb", inflate: false }));
  async function checkHealthDetails(_req, res) {
    const start = Date.now();
    if (settings.RELEASE_SHA)
      res.set("X-Twiggy-Revision", settings.RELEASE_SHA);
    try {
      await db.$queryRaw`SELECT 1`;
      res.json({
        status: "ok",
        ok: true,
        revision: settings.RELEASE_SHA ?? null,
        started_at,
        db: { ok: true, latency_ms: Date.now() - start },
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: "degraded",
        ok: false,
        revision: settings.RELEASE_SHA ?? null,
        db: { ok: false, latency_ms: Date.now() - start },
        timestamp: new Date().toISOString(),
      });
    }
  }
  app.get("/health", async (req, res) => {
    if (req.query.verbose === "1" || req.query.verbose === "true")
      return checkHealthDetails(req, res);
    await db.$queryRaw`SELECT 1`;
    if (settings.RELEASE_SHA)
      res.set("X-Twiggy-Revision", settings.RELEASE_SHA);
    res.json({ ok: true });
  });
  app.get("/health/details", checkHealthDetails);

  const accountLimit = limiter(30);
  app.post(
    "/api/auth/signup",
    accountLimit,
    jsonRoute(registration, signup, 201),
  );
  app.post("/api/auth/login", accountLimit, jsonRoute(credentials, login));
  app.post(
    "/api/eval/token",
    limiter(300),
    jsonRoute(evaluation, evaluationToken),
  );

  browserRoutes(app, settings, accountLimit);
  installOAuth(app, settings, accountLimit);
  app.use("/api", requireUser);
  app.post("/api/conversations/:id/turns", limiter(90));
  agentRoutes(app, settings, options);
  app.get("/api/groups", async (req, res) =>
    res.json(await listGroups(req.user.id)),
  );
  app.get("/api/groups/:id", async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success)
      throw new ServiceError(404, "Resource not found");
    res.json(
      await groupAction(req.user.id, { type: "read", id: req.params.id }),
    );
  });
  app.post(
    "/api/groups",
    limiter(100),
    jsonRoute(groupInput, (input, user) => groupAction(user.id, input)),
  );
  app.get("/api/me", (req, res) => res.json(req.user));
  app.patch(
    "/api/me/profile",
    jsonRoute(profilePatch, (input, user) => updateProfile(user, input)),
  );
  app.post(
    "/api/restaurants/search",
    jsonRoute(searchInput, (input, user) =>
      searchRestaurants(user.profile, input),
    ),
  );
  app.post(
    "/api/menu",
    jsonRoute(menuInput, (input, user) => getMenu(user.profile, input)),
  );

  app.get("/api/cart", async (req, res) =>
    res.json(await viewCart(req.user.id)),
  );
  app.post(
    "/api/cart",
    jsonRoute(editInput, (input, user) => editCart(user.id, input)),
  );
  // Explicit UI-only endpoint to remove a single temporary cart restriction.
  // Never exposed as an MCP tool; saved profile restrictions always apply.
  const removeRestrictionInput = z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("allergen"), value: z.string().min(1).max(32) }),
    z.strictObject({ kind: z.literal("diet"), value: z.enum(["jain", "veg", "eggetarian", "nonveg"]) }),
  ]);
  app.post(
    "/api/cart/restrictions/remove",
    jsonRoute(removeRestrictionInput, (input, user) =>
      removeCartRestriction(user.id, input),
    ),
  );
  app.post(
    "/api/orders/preview",
    jsonRoute(empty, (_, user) => previewOrder(user.id)),
  );
  app.post(
    "/api/orders",
    jsonRoute(placeInput, (input, user) => placeOrder(user.id, input), 201),
  );
  app.get("/api/orders", async (req, res) =>
    res.json(await orderHistory(req.user.id)),
  );
  app.param("order_id", (req, _res, next) => {
    if (!orderInput.safeParse(req.params).success)
      throw new ServiceError(400, "Invalid order ID");
    next();
  });
  app.get("/api/orders/:order_id", async (req, res) =>
    res.json(await trackOrder(req.user.id, req.params)),
  );
  app.post("/api/orders/:order_id/cancel", async (req, res) => {
    if (!empty.safeParse(req.body ?? {}).success)
      throw new ServiceError(400, "Expected an empty request");
    res.json(await cancelOrder(req.user.id, req.params));
  });
  app.get("/api/orders/:order_id/events", streamOrder);

  app.post("/mcp", requireMcpUser(settings), handleMcp);
  app.all("/mcp", requireMcpUser(settings), (_req, res) =>
    res.set("Allow", "POST").sendStatus(405),
  );
  app.use(
    express.static(
      fileURLToPath(new URL("../frontend/dist/", import.meta.url)),
    ),
  );
  app.use((_req, res) =>
    res.status(404).json({ code: "NOT_FOUND", error: "Route not found" }),
  );

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ServiceError) {
      if (error.status === 401)
        res.set(
          "WWW-Authenticate",
          req.path === "/mcp" && settings.OAUTH_ISSUER
            ? 'Bearer resource_metadata="' +
                settings.OAUTH_ISSUER +
                '/.well-known/oauth-protected-resource/mcp", scope="mcp"'
            : "Bearer",
        );
      return res
        .status(error.status)
        .json({ code: error.code, error: error.message });
    }
    if (error.type === "entity.parse.failed")
      return res
        .status(400)
        .json({ code: "INVALID_INPUT", error: "Invalid JSON" });
    if (error.status === 413 || error.status === 415)
      return res.status(error.status).json({
        code: "INVALID_BODY",
        error: "Unsupported or oversized request body",
      });
    console.error("Request failed", error.name);
    res
      .status(500)
      .json({ code: "INTERNAL_ERROR", error: "Internal server error" });
  });
  return app;
}
