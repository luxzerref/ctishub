-- Additive, inactive-by-default Hermes integration foundation.
ALTER TABLE "stakeholders" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ctis_activities" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "vm_assets" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "audit_logs"
  ADD COLUMN "integrationClientId" TEXT,
  ADD COLUMN "integrationRequestId" TEXT,
  ADD COLUMN "source" TEXT;

CREATE TABLE "integration_clients" (
  "id" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "secretHash" TEXT NOT NULL,
  "assertionIssuer" TEXT NOT NULL,
  "scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "isActive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  "lastUsedAt" TIMESTAMPTZ(6),
  CONSTRAINT "integration_clients_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "telegram_identity_links" (
  "id" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "telegramUserId" TEXT NOT NULL,
  "linkedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "telegram_identity_links_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "integration_link_challenges" (
  "id" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "challengeHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "telegramUserId" TEXT,
  "telegramChatId" TEXT,
  "assertedAt" TIMESTAMPTZ(6),
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  "approvedAt" TIMESTAMPTZ(6),
  "consumedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "integration_link_challenges_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "integration_mutation_drafts" (
  "id" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "identityLinkId" TEXT NOT NULL,
  "resource" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "targetId" TEXT,
  "targetVersion" INTEGER,
  "normalizedPayload" JSONB NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "nonceHash" TEXT NOT NULL,
  "telegramUserId" TEXT NOT NULL,
  "telegramChatId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  "confirmedAt" TIMESTAMPTZ(6),
  "cancelledAt" TIMESTAMPTZ(6),
  "resultEntityId" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "integration_mutation_drafts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "integration_idempotency" (
  "id" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "userId" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  "response" JSONB,
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "integration_idempotency_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "integration_assertion_replays" (
  "id" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "jti" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "integration_assertion_replays_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "integration_clients_clientId_key" ON "integration_clients"("clientId");
CREATE UNIQUE INDEX "telegram_identity_links_active_client_telegramUserId_key" ON "telegram_identity_links"("clientId", "telegramUserId") WHERE "revokedAt" IS NULL;
CREATE INDEX "telegram_identity_links_clientId_telegramUserId_revokedAt_idx" ON "telegram_identity_links"("clientId", "telegramUserId", "revokedAt");
CREATE INDEX "telegram_identity_links_userId_revokedAt_idx" ON "telegram_identity_links"("userId", "revokedAt");
CREATE UNIQUE INDEX "integration_link_challenges_challengeHash_key" ON "integration_link_challenges"("challengeHash");
CREATE INDEX "integration_link_challenges_userId_status_expiresAt_idx" ON "integration_link_challenges"("userId", "status", "expiresAt");
CREATE INDEX "integration_link_challenges_clientId_telegramUserId_status_idx" ON "integration_link_challenges"("clientId", "telegramUserId", "status");
CREATE INDEX "integration_mutation_drafts_userId_status_expiresAt_idx" ON "integration_mutation_drafts"("userId", "status", "expiresAt");
CREATE INDEX "integration_mutation_drafts_clientId_createdAt_idx" ON "integration_mutation_drafts"("clientId", "createdAt");
CREATE UNIQUE INDEX "integration_idempotency_clientId_idempotencyKey_key" ON "integration_idempotency"("clientId", "idempotencyKey");
CREATE INDEX "integration_idempotency_expiresAt_idx" ON "integration_idempotency"("expiresAt");
CREATE UNIQUE INDEX "integration_assertion_replays_clientId_jti_key" ON "integration_assertion_replays"("clientId", "jti");
CREATE INDEX "integration_assertion_replays_expiresAt_idx" ON "integration_assertion_replays"("expiresAt");
CREATE INDEX "audit_logs_integrationClientId_createdAt_idx" ON "audit_logs"("integrationClientId", "createdAt");

ALTER TABLE "telegram_identity_links"
  ADD CONSTRAINT "telegram_identity_links_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "integration_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "telegram_identity_links_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "integration_link_challenges"
  ADD CONSTRAINT "integration_link_challenges_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "integration_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "integration_link_challenges_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "integration_mutation_drafts"
  ADD CONSTRAINT "integration_mutation_drafts_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "integration_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "integration_mutation_drafts_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "integration_mutation_drafts_identityLinkId_fkey"
  FOREIGN KEY ("identityLinkId") REFERENCES "telegram_identity_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "integration_idempotency"
  ADD CONSTRAINT "integration_idempotency_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "integration_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "integration_idempotency_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "integration_assertion_replays"
  ADD CONSTRAINT "integration_assertion_replays_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "integration_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_integrationClientId_fkey"
  FOREIGN KEY ("integrationClientId") REFERENCES "integration_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
