import { Prisma, type PrismaClient } from "@prisma/client";

import {
  qaAdminDatabase,
  qaAdminDatabaseUser,
  qaAdminRoleCode,
} from "@/modules/admin/qa-operator";
import { supportedPermissionCatalog } from "@/modules/auth/permission-catalog";

type DbIdentity = { database: string; username: string };

export type QaFullAccessResult = {
  registered: number;
  granted: number;
  total: number;
};

/**
 * Explicit, operator-approved full access only for the isolated QA root role.
 * Never use this as a production role policy or at application startup.
 */
export async function enableQaAdministratorFullAccess(
  client: PrismaClient,
  expectedAdminEmail: string,
  operatorReference: string,
): Promise<QaFullAccessResult> {
  const email = expectedAdminEmail.trim().toLowerCase();
  const reference = operatorReference.trim();
  if (!email || !email.includes("@") || /\s/.test(email) || email.length > 320) {
    throw new Error("A valid QA administrator email is required.");
  }
  if (!reference || reference.length > 120) {
    throw new Error("Operator audit reference must contain 1 to 120 characters.");
  }
  const codes = supportedPermissionCatalog.map((item) => item.code);
  if (codes.length !== new Set(codes).size) {
    throw new Error("Duplicate permission code in the supported catalog.");
  }

  return client.$transaction(async (tx) => {
    const [identity] = await tx.$queryRaw<DbIdentity[]>`
      SELECT current_database() AS database, current_user AS username
    `;
    if (identity?.database !== qaAdminDatabase || identity.username !== qaAdminDatabaseUser) {
      throw new Error("STOP: Full access is restricted to the isolated QA database and user.");
    }

    const role = await tx.role.findUnique({
      where: { code: qaAdminRoleCode },
      select: {
        id: true,
        isActive: true,
        users: {
          select: { userId: true, user: { select: { email: true, isActive: true } } },
        },
      },
    });
    if (!role?.isActive || role.users.length !== 1 ||
        !role.users[0].user.isActive || role.users[0].user.email.toLowerCase() !== email) {
      throw new Error("STOP: Expected one active QA administrator with matching email.");
    }

    const existing = await tx.permission.findMany({
      where: { code: { in: codes } },
      select: { code: true },
    });
    const knownCodes = new Set(existing.map((item) => item.code));
    const grants: Array<{ roleId: string; permissionId: string }> = [];

    for (const item of supportedPermissionCatalog) {
      const parts = item.code.split(":");
      const permission = await tx.permission.upsert({
        where: { code: item.code },
        create: {
          code: item.code,
          name: item.name,
          module: parts[0],
          action: parts.slice(1).join(":"),
        },
        update: {},
        select: { id: true },
      });
      grants.push({ roleId: role.id, permissionId: permission.id });
    }

    const addedGrants = await tx.rolePermission.createMany({
      data: grants,
      skipDuplicates: true,
    });
    const registered = codes.filter((code) => !knownCodes.has(code)).length;
    if (addedGrants.count > 0) {
      // Existing login becomes invalid and requires re-authentication.
      await tx.user.updateMany({
        where: { roles: { some: { roleId: role.id } } },
        data: { sessionVersion: { increment: 1 } },
      });
    }

    if (registered > 0 || addedGrants.count > 0) {
      await tx.auditLog.create({
        data: {
          actorId: role.users[0].userId,
          source: "qa_operator_cli",
          action: "administration.permissions.qa_full_access_granted",
          entityType: "role",
          entityId: role.id,
          details: {
            target: qaAdminDatabase,
            operator_reference: reference,
            permission_codes: codes,
            registered,
            granted: addedGrants.count,
            qa_only: true,
          },
        },
      });
    }

    return {
      registered,
      granted: addedGrants.count,
      total: codes.length,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
