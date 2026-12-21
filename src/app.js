import express from "express";
import { rateLimit } from "express-rate-limit";
import { localhostHostValidation } from "@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js";
import { db } from "./db.js";
import {
  authenticate,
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
import { ServiceError } from "./errors.js";

function jsonRoute(schema, handler, status = 200) {
  return async (req, res) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({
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

async function requireUser(req, _res, next) {
  req.user = await authenticate(req.get("authorization"));
  next();
}

function limiter(limit) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many requests. Retry in a minute." },
  });
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(localhostHostValidation());
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("origin");
    if (origin !== undefined && origin !== "http://" + req.get("host"))
      return res.status(403).json({ error: "Untrusted origin" });
    next();
  });
  app.use(express.json({ limit: "64kb", inflate: false }));
  app.get("/health", async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  });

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

  app.use("/api", requireUser);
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

  app.post("/mcp", requireUser, handleMcp);
  app.all("/mcp", requireUser, (_req, res) =>
    res.set("Allow", "POST").sendStatus(405),
  );
  app.use((_req, res) => res.status(404).json({ error: "Route not found" }));

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ServiceError) {
      if (error.status === 401) res.set("WWW-Authenticate", "Bearer");
      return res.status(error.status).json({ error: error.message });
    }
    if (error.type === "entity.parse.failed")
      return res.status(400).json({ error: "Invalid JSON" });
    if (error.status === 413 || error.status === 415)
      return res.sendStatus(error.status);
    console.error("Request failed", error.name);
    res.status(500).json({ error: "Internal server error" });
  });
  return app;
}
