import {
  authenticate,
  login,
  signup,
  credentials,
  registration,
} from "./auth.js";
import { ServiceError } from "./errors.js";

const cookie = "twiggy_session";
function requireOrigin(req) {
  // configureHttp has already checked the exact host and origin allowlists.
  if (!req.get("origin"))
    throw new ServiceError(403, "Browser origin required", "ORIGIN_REQUIRED");
}

export function browserRoutes(app, settings, limit) {
  const options = {
    httpOnly: true,
    sameSite: "strict",
    secure: settings.COOKIE_SECURE,
    path: "/api",
  };
  for (const [path, schema, service] of [
    ["login", credentials, login],
    ["signup", registration, signup],
  ]) {
    app.post("/api/browser/" + path, limit, async (req, res) => {
      requireOrigin(req);
      const parsed = schema.safeParse(req.body);
      if (!parsed.success)
        throw new ServiceError(
          400,
          "Check your email, password and profile details.",
        );
      const { token } = await service(parsed.data);
      res
        .cookie(cookie, token, { ...options, maxAge: 86400000 })
        .json({ ok: true });
    });
  }
  app.post("/api/browser/logout", (req, res) => {
    requireOrigin(req);
    res.clearCookie(cookie, options).json({ ok: true });
  });
}

export async function requireUser(req, _res, next) {
  let header = req.get("authorization");
  if (!header && req.baseUrl === "/api") {
    const value = req
      .get("cookie")
      ?.split(/;\s*/)
      .find((v) => v.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    if (value) {
      if (!["GET", "HEAD"].includes(req.method)) {
        requireOrigin(req);
        if (
          !/^\/conversations(?:\/|$)/.test(req.path) &&
          req.path !== "/restaurants/search" &&
          req.path !== "/groups" &&
          req.path !== "/me/profile"
        )
          throw new ServiceError(
            403,
            "Use the conversation controls for browser checkout",
            "BROWSER_ACTION_REQUIRED",
          );
      }
      header = "Bearer " + value;
    }
  }
  req.user = await authenticate(header);
  req.bearer = header;
  next();
}
