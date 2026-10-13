import { createHmac } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { loginFailureLimit, loginWindowMinutes } from "@/modules/auth/policy";

export function getLoginIdentifierHash(email: string): string {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("AUTH_RATE_LIMIT_SECRET must be configured with at least 32 bytes.");
  }

  return createHmac("sha256", secret).update(email.trim().toLowerCase()).digest("hex");
}

export async function isLoginRateLimited(identifierHash: string): Promise<boolean> {
  const attempt = await prisma.authLoginAttempt.findUnique({
    where: { identifierHash },
    select: { blockedUntil: true },
  });

  return attempt?.blockedUntil !== null && attempt?.blockedUntil !== undefined && attempt.blockedUntil > new Date();
}

export async function reserveLoginAttempt(identifierHash: string): Promise<boolean> {
  const [attempt] = await prisma.$queryRaw<Array<{ failedAttempts: number; blockedUntil: Date | null }>>`
    INSERT INTO "auth_login_attempts"
      ("identifierHash", "failedAttempts", "windowStartedAt", "blockedUntil", "updatedAt")
    VALUES (${identifierHash}, 1, CURRENT_TIMESTAMP, NULL, CURRENT_TIMESTAMP)
    ON CONFLICT ("identifierHash") DO UPDATE SET
      "failedAttempts" = CASE
        WHEN "auth_login_attempts"."blockedUntil" > CURRENT_TIMESTAMP
          THEN "auth_login_attempts"."failedAttempts"
        WHEN "auth_login_attempts"."windowStartedAt" <= CURRENT_TIMESTAMP - (INTERVAL '1 minute' * ${loginWindowMinutes})
          THEN 1
        ELSE "auth_login_attempts"."failedAttempts" + 1
      END,
      "windowStartedAt" = CASE
        WHEN "auth_login_attempts"."blockedUntil" > CURRENT_TIMESTAMP
          THEN "auth_login_attempts"."windowStartedAt"
        WHEN "auth_login_attempts"."windowStartedAt" <= CURRENT_TIMESTAMP - (INTERVAL '1 minute' * ${loginWindowMinutes})
          THEN CURRENT_TIMESTAMP
        ELSE "auth_login_attempts"."windowStartedAt"
      END,
      "blockedUntil" = CASE
        WHEN "auth_login_attempts"."blockedUntil" > CURRENT_TIMESTAMP
          THEN "auth_login_attempts"."blockedUntil"
        WHEN "auth_login_attempts"."windowStartedAt" <= CURRENT_TIMESTAMP - (INTERVAL '1 minute' * ${loginWindowMinutes})
          THEN NULL
        WHEN "auth_login_attempts"."failedAttempts" + 1 > ${loginFailureLimit}
          THEN CURRENT_TIMESTAMP + (INTERVAL '1 minute' * ${loginWindowMinutes})
        ELSE NULL
      END,
      "updatedAt" = CURRENT_TIMESTAMP
    RETURNING "failedAttempts", "blockedUntil"
  `;

  return (
    attempt !== undefined &&
    attempt.failedAttempts <= loginFailureLimit &&
    (attempt.blockedUntil === null || attempt.blockedUntil <= new Date())
  );
}

export async function recordLoginFailure(identifierHash: string): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "auth_login_attempts"
    SET
      "blockedUntil" = CASE
        WHEN "failedAttempts" >= ${loginFailureLimit}
          THEN COALESCE(
            "blockedUntil",
            CURRENT_TIMESTAMP + (INTERVAL '1 minute' * ${loginWindowMinutes})
          )
        ELSE "blockedUntil"
      END,
      "updatedAt" = CURRENT_TIMESTAMP
    WHERE "identifierHash" = ${identifierHash}
  `;
}

export async function clearLoginFailures(identifierHash: string): Promise<void> {
  await prisma.authLoginAttempt.deleteMany({ where: { identifierHash } });
}
