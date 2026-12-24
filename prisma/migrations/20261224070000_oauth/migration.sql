-- Additive OAuth persistence. No catalogue, profile or purchase data is changed.
CREATE TABLE "OAuthClient" (
  "id" TEXT PRIMARY KEY,
  "metadata" JSONB NOT NULL,
  "secret" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "OAuthRequest" (
  "id" UUID PRIMARY KEY,
  "client_id" TEXT NOT NULL REFERENCES "OAuthClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "parameters" JSONB NOT NULL,
  "browser_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at" TIMESTAMPTZ
);
CREATE INDEX "OAuthRequest_expires_at_idx" ON "OAuthRequest"("expires_at");
CREATE TABLE "OAuthCode" (
  "hash" TEXT PRIMARY KEY,
  "client_id" TEXT NOT NULL REFERENCES "OAuthClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "redirect_uri" TEXT NOT NULL,
  "challenge" TEXT NOT NULL,
  "resource" TEXT NOT NULL,
  "scopes" TEXT[] NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at" TIMESTAMPTZ
);
CREATE TABLE "OAuthGrant" (
  "id" UUID PRIMARY KEY,
  "client_id" TEXT NOT NULL REFERENCES "OAuthClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "resource" TEXT NOT NULL,
  "scopes" TEXT[] NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "revoked_at" TIMESTAMPTZ
);
CREATE TABLE "OAuthToken" (
  "hash" TEXT PRIMARY KEY,
  "grant_id" UUID NOT NULL REFERENCES "OAuthGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('access', 'refresh')),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at" TIMESTAMPTZ
);
CREATE INDEX "OAuthToken_grant_id_idx" ON "OAuthToken"("grant_id");
