CREATE TABLE "auth_login_attempts" (
    "identifierHash" TEXT NOT NULL,
    "failedAttempts" INTEGER NOT NULL DEFAULT 0,
    "windowStartedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blockedUntil" TIMESTAMPTZ(6),
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "auth_login_attempts_pkey" PRIMARY KEY ("identifierHash")
);

CREATE INDEX "auth_login_attempts_blockedUntil_idx"
ON "auth_login_attempts"("blockedUntil");
