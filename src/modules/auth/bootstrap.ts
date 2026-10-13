import { Prisma, type PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/modules/auth/password";
import { AdministratorBootstrapError, type BootstrapFailureStage } from "@/modules/auth/bootstrap-errors";

export const bootstrapAdministratorRoleCode = "system:administrator";

export type BootstrapAdministratorResult = "created" | "already_exists";

function getFailureCode(error: unknown): { internalCode: string; prismaCode?: string } {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return { internalCode: error.name, prismaCode: error.code };
  }
  if (error instanceof Error) {
    return { internalCode: error.name };
  }
  return { internalCode: "UnknownError" };
}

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

  let stage: BootstrapFailureStage = "check_existing_user";
  try {
    if (await client.user.findUnique({ where: { email }, select: { id: true } })) {
      return "already_exists";
    }
  } catch (error) {
    const code = getFailureCode(error);
    throw new AdministratorBootstrapError(stage, code.internalCode, code.prismaCode);
  }

  stage = "hash_password";
  let passwordHash: string;
  try {
    passwordHash = await hashPassword(input.password);
  } catch (error) {
    const code = getFailureCode(error);
    throw new AdministratorBootstrapError(stage, code.internalCode, code.prismaCode);
  }

  stage = "check_role";
  try {
    return await client.$transaction(
      async (transaction) => {
        stage = "check_existing_user";
        if (await transaction.user.findUnique({ where: { email }, select: { id: true } })) {
          return "already_exists";
        }

        stage = "check_role";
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

        stage = "create_role";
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

        stage = "create_user";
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

        stage = "write_audit";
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

        stage = "commit_transaction";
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
    const code = getFailureCode(error);
    throw new AdministratorBootstrapError(stage, code.internalCode, code.prismaCode);
  }
}
