import { Prisma, type PrismaClient } from "@prisma/client";

import {
  qaAdminDatabase,
  qaAdminDatabaseUser,
  qaAdminRoleCode,
} from "@/modules/admin/qa-operator";

/**
 * QA-only catalog registration: deliberately does NOT grant this permission
 * to any role. Assign it explicitly to a custom QA role through the admin UI.
 */
export const qaStakeholderReadPermission = {
  code: "stakeholders:read",
  name: "Lihat Stakeholder",
  module: "stakeholders",
  action: "read",
} as const;

type QaDatabaseIdentity = { database: string; username: string };

export async function registerQaStakeholderReadPermission(
  client: PrismaClient,
  operatorReference: string,
): Promise<"registered" | "already_registered"> {
  const reference = operatorReference.trim();
  if (!reference || reference.length > 120) {
    throw new Error("Operator audit reference must contain 1 to 120 characters.");
  }

  return client.$transaction(async (tx) => {
    // Revalidate inside the transaction to prevent target drift between checks.
    const [identity] = await tx.$queryRaw<QaDatabaseIdentity[]>`
      SELECT current_database() AS database, current_user AS username
    `;
    if (identity?.database !== qaAdminDatabase || identity.username !== qaAdminDatabaseUser) {
      throw new Error("STOP: QA permission registration requires the isolated QA database/user.");
    }

    const rootRole = await tx.role.findUnique({
      where: { code: qaAdminRoleCode },
      select: { isActive: true, _count: { select: { users: true } } },
    });
    if (!rootRole?.isActive || rootRole._count.users < 1) {
      throw new Error("STOP: Active QA administrator role must exist before registering permissions.");
    }

    const existing = await tx.permission.findUnique({
      where: { code: qaStakeholderReadPermission.code },
      select: { id: true },
    });
    if (existing) return "already_registered";

    const permission = await tx.permission.create({
      data: qaStakeholderReadPermission,
      select: { id: true },
    });

    await tx.auditLog.create({
      data: {
        source: "qa_operator_cli",
        action: "administration.permissions.qa_catalog_registered",
        entityType: "permission",
        entityId: permission.id,
        details: {
          target: qaAdminDatabase,
          operator_reference: reference,
          permission_code: qaStakeholderReadPermission.code,
          role_grants_created: 0,
        },
      },
    });
    return "registered";
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
