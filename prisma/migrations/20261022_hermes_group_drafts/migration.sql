CREATE TABLE "hermes_group_mutation_drafts" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "telegramUserId" TEXT NOT NULL,
    "telegramChatId" TEXT NOT NULL,
    "originUpdateId" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "targetId" TEXT,
    "targetVersion" INTEGER,
    "payload" JSONB NOT NULL,
    "nonceHash" TEXT NOT NULL,
    "previewMessageId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "confirmedAt" TIMESTAMPTZ(6),
    "resultEntityId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hermes_group_mutation_drafts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "hgmd_origin_update_unique"
  ON "hermes_group_mutation_drafts"("clientId", "telegramChatId", "telegramUserId", "originUpdateId");
CREATE INDEX "hgmd_actor_status_exp_idx"
  ON "hermes_group_mutation_drafts"("clientId", "telegramUserId", "status", "expiresAt");
CREATE INDEX "hgmd_chat_created_idx"
  ON "hermes_group_mutation_drafts"("clientId", "telegramChatId", "createdAt");
