import { z } from "zod";
import argon2 from "argon2";
import { jwtVerify, SignJWT } from "jose";
import { db } from "./db.js";
import { config } from "./config.js";
import { createAccount, currentUser, realProfile } from "./profiles.js";
import { ServiceError } from "./errors.js";

const key = Buffer.from(config.JWT_SECRET, "hex");
const issuer = "twiggy-genie";
const audience = "twiggy-api";
export const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(10).max(128),
});
export const registration = credentials.extend({ profile: realProfile });

async function issueToken(id) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(id)
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(key);
  return { token };
}

export async function signup({ email, password, profile }) {
  const password_hash = await argon2.hash(password, { type: argon2.argon2id });
  try {
    const user = await createAccount(profile, { email, password_hash });
    return issueToken(user.id);
  } catch (error) {
    if (error.code === "P2002")
      throw new ServiceError(409, "Email already registered");
    throw error;
  }
}

export async function login({ email, password }) {
  const user = await db.user.findUnique({ where: { email } });
  if (
    !user?.password_hash ||
    !(await argon2.verify(user.password_hash, password))
  )
    throw new ServiceError(401, "Invalid credentials");
  return issueToken(user.id);
}

export async function evaluationToken(profile) {
  const user = await createAccount(profile);
  return issueToken(user.id);
}

export async function authenticate(header) {
  const token = /^Bearer ([^\s]+)$/i.exec(header ?? "")?.[1];
  if (!token) throw new ServiceError(401, "Bearer token required");
  let id;
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer,
      audience,
      requiredClaims: ["sub", "exp"],
    });
    id = z.uuid().parse(payload.sub);
  } catch {
    throw new ServiceError(401, "Invalid or expired token");
  }
  return currentUser(id);
}
