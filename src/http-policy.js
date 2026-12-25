import { ServiceError } from "./errors.js";

const methods = ["GET", "POST", "PATCH"];
const allowedHeaders = [
  "authorization",
  "content-type",
  "mcp-protocol-version",
  "mcp-session-id",
  "last-event-id",
  "accept",
];

export function configureHttp(app, settings) {
  app.set(
    "trust proxy",
    settings.TRUSTED_PROXIES.length
      ? settings.TRUSTED_PROXIES
      : settings.TRUST_PROXY_HOPS || false,
  );
  app.use((req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "microphone=(self), camera=(), geolocation=()",
      "Content-Security-Policy":
        "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
    });
    res.vary("Origin");
    // Read Host directly. Forwarded host and protocol never determine browser permissions.
    const host = /^(\[::1\]|[a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(
      req.get("host") ?? "",
    );
    if (
      !host ||
      Number(host[2]) > 65535 ||
      !settings.ALLOWED_HOSTS.includes(host[1].toLowerCase())
    )
      throw new ServiceError(403, "Untrusted host", "HOST_DENIED");
    const origin = req.get("origin");
    if (origin !== undefined) {
      if (!settings.ALLOWED_ORIGINS.includes(origin))
        throw new ServiceError(403, "Untrusted origin", "ORIGIN_DENIED");
      res.set("Access-Control-Allow-Origin", origin);
      if (
        req.method === "OPTIONS" &&
        req.get("access-control-request-method")
      ) {
        const requested = (req.get("access-control-request-headers") ?? "")
          .toLowerCase()
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (
          !methods.includes(req.get("access-control-request-method")) ||
          !requested.every((h) => allowedHeaders.includes(h))
        )
          throw new ServiceError(403, "Preflight denied", "PREFLIGHT_DENIED");
        return res
          .set({
            "Access-Control-Allow-Methods": methods.join(", "),
            "Access-Control-Allow-Headers": allowedHeaders.join(", "),
          })
          .sendStatus(204);
      }
    }
    next();
  });
}
