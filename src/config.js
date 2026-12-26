import "dotenv/config";
import { isIP } from "node:net";
import { z } from "zod";

const list = z
  .string()
  .transform((s) => s.split(",").map((x) => x.trim()))
  .pipe(z.array(z.string().min(1)));
const hostname =
  /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i;
function validOrigin(s) {
  try {
    const url = new URL(s);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      url.origin === s &&
      !s.includes("*")
    );
  } catch {
    return false;
  }
}
const positive = z.coerce.number().int().positive();
export function readConfig(env) {
  // Only process settings supply a hosted identity. Never derive an origin
  // from Host or X-Forwarded-* on an incoming request.
  if (env.RENDER_EXTERNAL_HOSTNAME) {
    const host = z
      .string()
      .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.onrender\.com$/)
      .parse(env.RENDER_EXTERNAL_HOSTNAME);
    env = {
      ...env,
      ALLOWED_HOSTS: env.ALLOWED_HOSTS ?? host + ",127.0.0.1",
      ALLOWED_ORIGINS: env.ALLOWED_ORIGINS ?? "https://" + host,
      COOKIE_SECURE: "true",
      OAUTH_ISSUER: env.OAUTH_ISSUER ?? "https://" + host,
      // Render's public load balancer is the single trusted ingress hop.
      // Explicit IP allowlists or a zero hop override retain operator control.
      TRUST_PROXY_HOPS:
        env.TRUST_PROXY_HOPS ?? (env.TRUSTED_PROXIES ? "0" : "1"),
    };
  }
  const result = z
    .object({
      PORT: positive.max(65535).default(3000),
      RELEASE_SHA: z
        .string()
        .regex(/^[0-9a-f]{40}$/)
        .optional(),
      AI_HOURLY_LIMIT: positive.max(10000).default(240),
      GEMINI_API_KEY: z.string().optional(),
      GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
      COOKIE_SECURE: z
        .enum(["true", "false"])
        .default("false")
        .transform((v) => v === "true"),
      INTERNAL_MCP_URL: z.string().optional(),
      OAUTH_ISSUER: z
        .string()
        .refine((value) => {
          if (!validOrigin(value)) return false;
          const url = new URL(value);
          return (
            url.protocol === "https:" ||
            ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
          );
        }, "OAuth issuer must be an HTTPS origin or loopback")
        .optional(),
      HOST: z
        .string()
        .refine((h) => !!isIP(h) || h === "localhost")
        .default("127.0.0.1"),
      ALLOWED_HOSTS: list
        .refine((values) =>
          values.every((h) => hostname.test(h) || h === "[::1]"),
        )
        .default(["127.0.0.1", "localhost", "[::1]"]),
      ALLOWED_ORIGINS: list
        .refine((values) => values.every(validOrigin))
        .optional(),
      TRUSTED_PROXIES: z.preprocess(
        (v) => (v === "" ? undefined : v),
        list.refine((values) => values.every((v) => !!isIP(v))).default([]),
      ),
      TRUST_PROXY_HOPS: z.preprocess(
        (v) => (v === "" ? undefined : v),
        z.enum(["0", "1", "2", "3", "4", "5"]).default("0").transform(Number),
      ),
      TRAVEL_KMPH: z.coerce.number().min(1).max(200).default(25),
      PREVIEW_TTL_SECONDS: positive.max(86400).default(300),
      CART_CONSTRAINTS_TTL_SECONDS: positive.max(86400).default(3600),
      ORDER_STEP_MS: positive.max(86400000).default(30000),
      WORKER_INTERVAL_MS: positive.max(3600000).default(1000),
      JWT_SECRET: z
        .string()
        .regex(
          /^[0-9a-f]{64}$/i,
          "Generate a secret with openssl rand -hex 32",
        ),
    })
    .parse({
      ...env,
      RELEASE_SHA:
        env.RENDER_GIT_COMMIT || env.RAILWAY_GIT_COMMIT_SHA || env.RELEASE_SHA,
    });
  result.ALLOWED_HOSTS = result.ALLOWED_HOSTS.map((host) => host.toLowerCase());
  if (result.TRUSTED_PROXIES.length && result.TRUST_PROXY_HOPS > 0)
    throw new Error(
      "Choose trusted proxy IPs or a bounded hop count, not both",
    );
  result.INTERNAL_MCP_URL ||= "http://127.0.0.1:" + result.PORT + "/mcp";
  result.ALLOWED_ORIGINS ??= ["127.0.0.1", "localhost", "[::1]"].map(
    (h) => "http://" + h + ":" + result.PORT,
  );
  if (env.TWIGGY_DEV === "1")
    result.ALLOWED_ORIGINS.push(
      "http://127.0.0.1:5173",
      "http://localhost:5173",
    );
  if (
    result.OAUTH_ISSUER &&
    !result.ALLOWED_ORIGINS.includes(result.OAUTH_ISSUER)
  )
    throw new Error("OAuth issuer must be an allowed application origin");
  return result;
}
export const config = readConfig(process.env);
