import type { PrismaClient } from "@prisma/client";

export type SessionIdentity = {
  userId: string;
  sessionVersion: number;
};

/**
 * Verifies the JWT's sessionVersion against the current user record.
 * This check is independent of module permissions. Changing a user's
 * role intentionally invalidates their existing session even if they
 * retain access to some modules.
 */
export async function isSessionCurrent(
  client: Pick<PrismaClient, "user">,
  identity: SessionIdentity | null,
): Promise<boolean> {
  if (
    !identity ||
    !identity.userId ||
    !Number.isSafeInteger(identity.sessionVersion) ||
    identity.sessionVersion < 0
  ) {
    return false;
  }

  const account = await client.user.findUnique({
    where: { id: identity.userId },
    select: { isActive: true, sessionVersion: true },
  });

  return Boolean(
    account?.isActive && account.sessionVersion === identity.sessionVersion,
  );
}
