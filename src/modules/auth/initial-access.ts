import { Prisma, type PrismaClient } from "@prisma/client";

import { navigationGroups } from "@/config/navigation";
import { prisma } from "@/lib/prisma";
import { bootstrapAdministratorRoleCode } from "@/modules/auth/bootstrap";

const dashboardItem = (() => {
  const item = navigationGroups.flatMap(({ items }) => items).find(({ href }) => href === "/dashboard");
  if (!item || item.requiredPermission !== "dashboard:read") {
    throw new Error("Dashboard permission configuration is inconsistent.");
  }
  return item;
})();

const stakeholderItem = (() => {
  const item = navigationGroups.flatMap(({ items }) => items).find(({ href }) => href === "/stakeholders");
  if (!item || item.requiredPermission !== "stakeholders:read") {
    throw new Error("Stakeholder permission configuration is inconsistent.");
  }
  return item;
})();

export const dashboardPermissionCode = dashboardItem.requiredPermission;
export const stakeholderPermissionCode = stakeholderItem.requiredPermission;

export type InitialGrantResult = "granted" | "already_granted";

export async function grantDashboardPermission(
  operatorReference: string,
  client: PrismaClient = prisma,
): Promise<InitialGrantResult> {
  const reference = operatorReference.trim();
  if (!reference || reference.length > 120) {
    throw new Error("An operator reference of 1 to 120 characters is required for the audit trail.");
  }

  try {
    return await client.$transaction(async (transaction) => {
      const role = await transaction.role.findUnique({
        where: { code: bootstrapAdministratorRoleCode },
        select: { id: true, isActive: true },
      });
      if (!role || !role.isActive) {
        throw new Error("An active system:administrator role must exist before granting access.");
      }

      const [module, action] = dashboardPermissionCode.split(":");
      const permission = await transaction.permission.upsert({
        where: { code: dashboardPermissionCode },
        create: {
          code: dashboardPermissionCode,
          name: dashboardItem.label,
          module,
          action,
        },
        update: {},
        select: { id: true },
      });

      const grant = await transaction.rolePermission.createMany({
        data: { roleId: role.id, permissionId: permission.id },
        skipDuplicates: true,
      });
      if (grant.count === 0) {
        return "already_granted";
      }

      await transaction.auditLog.create({
        data: {
          action: "auth.bootstrap.permission_granted",
          entityType: "role",
          entityId: role.id,
          details: {
            permission_code: dashboardPermissionCode,
            operator_reference: reference,
            source: "local_operator_cli",
          },
        },
      });

      return "granted";
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const [role, permission] = await Promise.all([
        client.role.findUnique({
          where: { code: bootstrapAdministratorRoleCode },
          select: { id: true },
        }),
        client.permission.findUnique({
          where: { code: dashboardPermissionCode },
          select: { id: true },
        }),
      ]);

      if (role && permission) {
        const existingGrant = await client.rolePermission.findUnique({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
          select: { roleId: true },
        });
        if (existingGrant) {
          return "already_granted";
        }
      }
    }
    throw error;
  }
}

export async function grantStakeholdersReadPermission(
  operatorReference: string,
  client: PrismaClient = prisma,
): Promise<InitialGrantResult> {
  const reference = operatorReference.trim();
  if (!reference || reference.length > 120) {
    throw new Error("An operator reference of 1 to 120 characters is required for the audit trail.");
  }

  try {
    return await client.$transaction(async (transaction) => {
      const role = await transaction.role.findUnique({
        where: { code: bootstrapAdministratorRoleCode },
        select: { id: true, isActive: true },
      });
      if (!role || !role.isActive) {
        throw new Error("An active system:administrator role must exist before granting access.");
      }

      const [module, action] = stakeholderPermissionCode.split(":");
      const permission = await transaction.permission.upsert({
        where: { code: stakeholderPermissionCode },
        create: {
          code: stakeholderPermissionCode,
          name: stakeholderItem.label,
          module,
          action,
        },
        update: {},
        select: { id: true },
      });

      const grant = await transaction.rolePermission.createMany({
        data: { roleId: role.id, permissionId: permission.id },
        skipDuplicates: true,
      });
      if (grant.count === 0) {
        return "already_granted";
      }

      await transaction.auditLog.create({
        data: {
          action: "auth.bootstrap.permission_granted",
          entityType: "role",
          entityId: role.id,
          details: {
            permission_code: stakeholderPermissionCode,
            operator_reference: reference,
            source: "local_operator_cli",
          },
        },
      });

      return "granted";
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const [role, permission] = await Promise.all([
        client.role.findUnique({
          where: { code: bootstrapAdministratorRoleCode },
          select: { id: true },
        }),
        client.permission.findUnique({
          where: { code: stakeholderPermissionCode },
          select: { id: true },
        }),
      ]);

      if (role && permission) {
        const existingGrant = await client.rolePermission.findUnique({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
          select: { roleId: true },
        });
        if (existingGrant) {
          return "already_granted";
        }
      }
    }
    throw error;
  }
}
