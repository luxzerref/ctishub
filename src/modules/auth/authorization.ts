import type { Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/modules/auth/auth-options";

export type CurrentSession = {
  userId: string;
  sessionVersion: number;
};

export type AuthorizedActor = {
  id: string;
  email: string;
  fullName: string;
  permissions: ReadonlySet<string>;
};

export type AuthorizationResult =
  | { ok: true; actor: AuthorizedActor }
  | { ok: false; status: 401 | 403 };

export class UserPermissionDeniedError extends Error {
  constructor() {
    super("User permission denied.");
    this.name = "UserPermissionDeniedError";
  }
}

export async function assertUserPermission(
  client: Pick<Prisma.TransactionClient, "user">,
  userId: string,
  requiredPermission: string,
): Promise<void> {
  const user = await client.user.findUnique({
    where: { id: userId },
    select: {
      isActive: true,
      roles: {
        where: { role: { isActive: true } },
        select: {
          role: {
            select: {
              permissions: {
                select: { permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });
  const granted = user?.roles.some(({ role }) =>
    role.permissions.some(({ permission }) => permission.code === requiredPermission),
  );
  if (!user?.isActive || !granted) {
    throw new UserPermissionDeniedError();
  }
}

export async function authorizeCurrentSession(
  currentSession: CurrentSession | null,
  requiredPermission: string,
): Promise<AuthorizationResult> {
  if (!currentSession) {
    return { ok: false, status: 401 };
  }

  const user = await prisma.user.findUnique({
    where: { id: currentSession.userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      isActive: true,
      sessionVersion: true,
      roles: {
        where: { role: { isActive: true } },
        select: {
          role: {
            select: {
              permissions: {
                select: { permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });

  if (!user || !user.isActive || user.sessionVersion !== currentSession.sessionVersion) {
    return { ok: false, status: 401 };
  }

  const permissions = new Set(
    user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)),
  );
  if (!permissions.has(requiredPermission)) {
    return { ok: false, status: 403 };
  }

  return {
    ok: true,
    actor: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      permissions,
    },
  };
}

export async function requireServerPermission(requiredPermission: string): Promise<AuthorizationResult> {
  const session = await getServerSession(authOptions);
  const currentSession =
    session?.user?.id && typeof session.user.sessionVersion === "number"
      ? { userId: session.user.id, sessionVersion: session.user.sessionVersion }
      : null;

  return authorizeCurrentSession(currentSession, requiredPermission);
}
