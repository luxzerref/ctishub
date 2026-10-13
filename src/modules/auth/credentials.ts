import { randomBytes } from "node:crypto";

import argon2 from "argon2";

import { prisma } from "@/lib/prisma";
import { writeAuthenticationAudit } from "@/modules/auth/audit";
import {
  clearLoginFailures,
  getLoginIdentifierHash,
  recordLoginFailure,
  reserveLoginAttempt,
} from "@/modules/auth/rate-limit";
import { passwordHashOptions, verifyPassword } from "@/modules/auth/password";

export type AuthenticatedCredentialUser = {
  id: string;
  email: string;
  name: string;
  sessionVersion: number;
};

let dummyPasswordHash: Promise<string> | undefined;

async function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHash ??= argon2.hash(randomBytes(32), passwordHashOptions);
  return dummyPasswordHash;
}

export async function authenticateCredentials(
  emailInput: unknown,
  passwordInput: unknown,
): Promise<AuthenticatedCredentialUser | null> {
  if (
    typeof emailInput !== "string" ||
    typeof passwordInput !== "string" ||
    emailInput.length > 320 ||
    passwordInput.length > 1024
  ) {
    return null;
  }

  const email = emailInput.trim().toLowerCase();
  if (!email || !passwordInput) {
    return null;
  }

  const identifierHash = getLoginIdentifierHash(email);
  if (!(await reserveLoginAttempt(identifierHash))) {
    await writeAuthenticationAudit("auth.login.denied", identifierHash, null, "rate_limited");
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      fullName: true,
      isActive: true,
      passwordHash: true,
      sessionVersion: true,
    },
  });

  const encodedHash = user?.passwordHash ?? (await getDummyPasswordHash());
  let passwordMatches = false;
  try {
    passwordMatches = await verifyPassword(encodedHash, passwordInput);
  } catch (error) {
    console.error("Authentication password-hash verification failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }
  if (!user || !user.isActive || !user.passwordHash || !passwordMatches) {
    await recordLoginFailure(identifierHash);
    await writeAuthenticationAudit("auth.login.denied", identifierHash, user?.id ?? null, "invalid_credentials");
    return null;
  }

  await clearLoginFailures(identifierHash);
  await writeAuthenticationAudit("auth.login.succeeded", user.id, user.id);

  return {
    id: user.id,
    email: user.email,
    name: user.fullName,
    sessionVersion: user.sessionVersion,
  };
}
