import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { identifier, identifierList, reject, requiredText, booleanField } from "@/modules/admin/common";
import { hashPassword } from "@/modules/auth/password";

export type UserWrite = {
  email?: string;
  full_name?: string;
  password?: string;
  new_password?: string;
  is_active?: boolean;
  role_ids?: string[];
};

function emailAddress(input: unknown): string {
  const email = requiredText(input, 320).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) reject("INVALID_EMAIL");
  return email;
}

function passwordValue(input: unknown): string {
  if (typeof input !== "string" || input.length < 12 || input.length > 128) reject("WEAK_PASSWORD");
  return input as string;
}

export function parseUserCreate(data: Record<string, unknown>): UserWrite {
  return {
    email: emailAddress(data.email),
    full_name: requiredText(data.full_name, 160),
    password: passwordValue(data.password),
    role_ids: identifierList(data.role_ids),
  };
}

export function parseUserUpdate(data: Record<string, unknown>): UserWrite {
  if (!Object.keys(data).length) reject("EMPTY_UPDATE");
  return {
    ...("email" in data ? { email: emailAddress(data.email) } : {}),
    ...("full_name" in data ? { full_name: requiredText(data.full_name, 160) } : {}),
    ...("is_active" in data ? { is_active: booleanField(data.is_active) } : {}),
    ...("new_password" in data ? { new_password: passwordValue(data.new_password) } : {}),
    ...("role_ids" in data ? { role_ids: identifierList(data.role_ids) } : {}),
  };
}

async function checkAssignableRoles(
  client: Pick<Prisma.TransactionClient, "role">,
  roleIds: string[],
) {
  const roles = await client.role.findMany({
    where: { id: { in: roleIds }, isActive: true },
    select: { id: true, code: true },
  });
  if (roles.length !== roleIds.length || roles.some(({ code }) => code.startsWith("system:"))) {
    reject("ROLE_NOT_ASSIGNABLE", 403);
  }
}

export async function listUsersAdmin() {
  const [users, assignable_roles] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true, email: true, fullName: true, isActive: true, createdAt: true,
        roles: { select: { roleId: true, role: { select: { code: true, name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.role.findMany({
      where: { isActive: true, NOT: { code: { startsWith: "system:" } } },
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" }, take: 200,
    }),
  ]);
  return { users, assignable_roles };
}

export async function createUserAdmin(input: UserWrite, actorId: string) {
  const passwordHash = await hashPassword(input.password!);
  return prisma.$transaction(async (tx) => {
    await checkAssignableRoles(tx, input.role_ids!);
    const user = await tx.user.create({
      data: {
        email: input.email!, fullName: input.full_name!, passwordHash,
        isActive: true,
        roles: { create: input.role_ids!.map((roleId) => ({ roleId })) },
      }, select: { id: true },
    });
    await tx.auditLog.create({
      data: { actorId, action: "administration.user.created", entityType: "user", entityId: user.id,
        details: { email: input.email, role_ids: input.role_ids } },
    });
    return user.id;
  });
}

export async function updateUserAdmin(idInput: unknown, input: UserWrite, actorId: string) {
  const id = identifier(idInput);
  if (id === actorId) reject("CANNOT_EDIT_SELF", 403);
  const passwordHash = input.new_password ? await hashPassword(input.new_password) : undefined;
  return prisma.$transaction(async (tx) => {
    const current = await tx.user.findUnique({
      where: { id },
      select: {
        id: true, email: true, fullName: true, isActive: true,
        roles: { select: { roleId: true, role: { select: { code: true } } } },
      },
    });
    if (!current) reject("USER_NOT_FOUND", 404);
    if (current.roles.some((membership) => membership.role.code.startsWith("system:"))) {
      reject("SYSTEM_ACCOUNT_PROTECTED", 403);
    }
    if (input.role_ids !== undefined) await checkAssignableRoles(tx, input.role_ids);
    await tx.user.update({
      where: { id }, data: {
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.full_name !== undefined ? { fullName: input.full_name } : {}),
        ...(input.is_active !== undefined ? { isActive: input.is_active } : {}),
        ...(passwordHash ? { passwordHash } : {}),
        ...(input.role_ids !== undefined || input.is_active !== undefined || passwordHash
          ? { sessionVersion: { increment: 1 } } : {}),
      },
    });
    if (input.role_ids !== undefined) {
      await tx.userRole.deleteMany({ where: { userId: id } });
      if (input.role_ids.length) {
        await tx.userRole.createMany({
          data: input.role_ids.map((roleId) => ({ userId: id, roleId })),
        });
      }
    }
    await tx.auditLog.create({
      data: { actorId, action: "administration.user.updated", entityType: "user", entityId: id,
        details: {
          changed_fields: Object.keys(input).filter((key) => key !== "new_password"),
          password_reset: Boolean(passwordHash),
          active_before: current.isActive,
          active_after: input.is_active ?? current.isActive,
          roles_before: current.roles.map(({ roleId }) => roleId),
          roles_after: input.role_ids ?? current.roles.map(({ roleId }) => roleId),
        },
      },
    });
    return id;
  });
}
