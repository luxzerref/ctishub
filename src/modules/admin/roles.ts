import { prisma } from "@/lib/prisma";
import { booleanField, identifier, identifierList, optionalText, reject, requiredText } from "@/modules/admin/common";

export type RoleWrite = {
  code?: string;
  name?: string;
  description?: string | null;
  is_active?: boolean;
  permission_ids?: string[];
};

export function parseRoleCreate(data: Record<string, unknown>): RoleWrite {
  const code = requiredText(data.code, 64).toLowerCase();
  if (!/^custom:[a-z][a-z0-9_-]{2,48}$/.test(code)) reject("ROLE_CODE_MUST_BE_CUSTOM");
  return {
    code,
    name: requiredText(data.name, 120),
    description: optionalText(data.description, 1000),
    permission_ids: identifierList(data.permission_ids),
  };
}

export function parseRoleUpdate(data: Record<string, unknown>): RoleWrite {
  if (!Object.keys(data).length) reject("EMPTY_UPDATE");
  return {
    ...("name" in data ? { name: requiredText(data.name, 120) } : {}),
    ...("description" in data ? { description: optionalText(data.description, 1000) } : {}),
    ...("is_active" in data ? { is_active: booleanField(data.is_active) } : {}),
    ...("permission_ids" in data ? { permission_ids: identifierList(data.permission_ids) } : {}),
  };
}

export async function listRolesAdmin() {
  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({
      select: {
        id: true, code: true, name: true, description: true, isActive: true,
        permissions: { select: { permissionId: true } },
        _count: { select: { users: true } },
      },
      orderBy: { name: "asc" }, take: 200,
    }),
    prisma.permission.findMany({
      select: { id: true, code: true, name: true, module: true },
      orderBy: { code: "asc" }, take: 500,
    }),
  ]);
  return { roles, permissions };
}

export async function createRoleAdmin(input: RoleWrite, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const permissions = await tx.permission.findMany({
      where: { id: { in: input.permission_ids! } }, select: { id: true },
    });
    if (permissions.length !== input.permission_ids!.length) reject("UNKNOWN_PERMISSION");
    const role = await tx.role.create({
      data: {
        code: input.code!, name: input.name!, description: input.description ?? null,
        isActive: true,
        permissions: { create: input.permission_ids!.map((permissionId) => ({ permissionId })) },
      }, select: { id: true },
    });
    await tx.auditLog.create({
      data: { actorId, action: "administration.role.created", entityType: "role", entityId: role.id,
        details: { code: input.code, permission_ids: input.permission_ids } },
    });
    return role.id;
  });
}

export async function updateRoleAdmin(idInput: unknown, input: RoleWrite, actorId: string) {
  const id = identifier(idInput);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.role.findUnique({
      where: { id },
      select: {
        code: true, isActive: true, name: true,
        users: { select: { userId: true } },
        permissions: { select: { permissionId: true } },
      },
    });
    if (!existing) reject("ROLE_NOT_FOUND", 404);
    if (existing.code.startsWith("system:")) reject("SYSTEM_ROLE_PROTECTED", 403);
    if ((input.permission_ids !== undefined || input.is_active !== undefined) &&
        existing.users.some((membership) => membership.userId === actorId)) {
      reject("CANNOT_CHANGE_OWN_ROLE_PRIVILEGES", 403);
    }
    if (input.permission_ids !== undefined) {
      const permissions = await tx.permission.findMany({
        where: { id: { in: input.permission_ids } }, select: { id: true },
      });
      if (permissions.length !== input.permission_ids.length) reject("UNKNOWN_PERMISSION");
    }
    await tx.role.update({
      where: { id }, data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.is_active !== undefined ? { isActive: input.is_active } : {}),
      },
    });
    if (input.permission_ids !== undefined) {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      if (input.permission_ids.length) {
        await tx.rolePermission.createMany({
          data: input.permission_ids.map((permissionId) => ({ roleId: id, permissionId })),
        });
      }
    }
    if (input.permission_ids !== undefined || input.is_active !== undefined) {
      await tx.user.updateMany({
        where: { roles: { some: { roleId: id } } },
        data: { sessionVersion: { increment: 1 } },
      });
    }
    await tx.auditLog.create({
      data: { actorId, action: "administration.role.updated", entityType: "role", entityId: id,
        details: {
          name_before: existing.name,
          name_after: input.name ?? existing.name,
          active_before: existing.isActive,
          active_after: input.is_active ?? existing.isActive,
          permissions_before: existing.permissions.map((item) => item.permissionId),
          permissions_after: input.permission_ids ?? existing.permissions.map((item) => item.permissionId),
        },
      },
    });
    return id;
  });
}
