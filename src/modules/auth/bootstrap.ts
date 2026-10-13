import { Prisma, type PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/modules/auth/password";

export const bootstrapAdministratorRoleCode = "system:administrator";

export type BootstrapAdministratorResult = "created" | "already_exists";

export async function bootstrapAdministrator(
  input: { email: string; fullName: string; password: string },
  client: PrismaClient = prisma,
): Promise<BootstrapAdministratorResult> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();

  if (!email || !email.includes("@") || /\s/.test(email) || email.length > 320) {
    throw new Error("A valid administrator email address is required.");
  }
  if (!fullName || fullName.length > 160) {
    throw new Error("Administrator full name must be between 1 and 160 characters.");
  }
  if (input.password.length < 12 || input.password.length > 1024) {
    throw new Error("Administrator password must be between 12 and 1024 characters.");
  }

  if (await client.user.findUnique({ where: { email }, select: { id: true } })) {
    return "already_exists";
  }

  const passwordHash = await hashPassword(input.password);
  try {
    return await client.$transaction(
      async (transaction) => {
        if (await transaction.user.findUnique({ where: { email }, select: { id: true } })) {
          return "already_exists";
        }

        const existingRole = await transaction.role.findUnique({
          where: { code: bootstrapAdministratorRoleCode },
          select: {
            id: true,
            isActive: true,
            _count: { select: { users: true, permissions: true } },
          },
        });

        if (
          existingRole &&
          (!existingRole.isActive ||
            existingRole._count.users > 0 ||
            existingRole._count.permissions > 0)
        ) {
          throw new Error(
            "The reserved system-administrator role already exists and requires operator review.",
          );
        }

        const role =
          existingRole ??
          (await transaction.role.create({
            data: {
              code: bootstrapAdministratorRoleCode,
              name: "System Administrator",
              description: "Reserved bootstrap role; grants no business permissions.",
            },
            select: { id: true },
          }));

        const user = await transaction.user.create({
          data: {
            email,
            fullName,
            passwordHash,
            isActive: true,
            roles: { create: { roleId: role.id } },
          },
          select: { id: true },
        });

        await transaction.auditLog.create({
          data: {
            actorId: user.id,
            action: "auth.bootstrap.administrator_created",
            entityType: "user",
            entityId: user.id,
            details: {
              role_code: bootstrapAdministratorRoleCode,
              business_permissions_assigned: false,
            },
          },
        });

        return "created";
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      if (await client.user.findUnique({ where: { email }, select: { id: true } })) {
        return "already_exists";
      }
    }
    throw error;
  }
}
