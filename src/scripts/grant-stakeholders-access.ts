import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import nextEnv from "@next/env";
import { configureLocalOperatorDatabase } from "@/scripts/operator-database";

const { loadEnvConfig } = nextEnv;
const confirmationPhrase = "GRANT STAKEHOLDERS READ ACCESS";

class OperatorInputError extends Error {}

async function main(): Promise<void> {
  loadEnvConfig(process.cwd());
  const allowedDatabase = configureLocalOperatorDatabase();

  const [{ prisma }, { bootstrapAdministratorRoleCode }, { stakeholderPermissionCode, grantStakeholdersReadPermission }] =
    await Promise.all([
      import("@/lib/prisma"),
      import("@/modules/auth/bootstrap"),
      import("@/modules/auth/initial-access"),
    ]);
  const terminal = createInterface({ input: stdin, output: stdout });

  try {
    if (!stdin.isTTY || !stdout.isTTY) {
      throw new OperatorInputError("Permission grant requires an interactive terminal.");
    }

    await prisma.$connect();
    const [database] = await prisma.$queryRaw<Array<{ databaseName: string }>>`
      SELECT current_database() AS "databaseName"
    `;
    if (database?.databaseName !== allowedDatabase) {
      throw new OperatorInputError("Connected database is not local ctis_management_dev.");
    }

    const role = await prisma.role.findUnique({
      where: { code: bootstrapAdministratorRoleCode },
      select: { id: true, isActive: true },
    });
    if (!role || !role.isActive) {
      throw new OperatorInputError("An active system:administrator role must exist first.");
    }

    const permission = await prisma.permission.findUnique({
      where: { code: stakeholderPermissionCode },
      select: { id: true, code: true },
    });

    const existingGrant = permission
      ? await prisma.rolePermission.findUnique({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
          select: { roleId: true },
        })
      : null;

    stdout.write("\nPermission grant plan:\n");
    stdout.write(`  Database: ${allowedDatabase} (local)\n`);
    stdout.write(`  Role: ${bootstrapAdministratorRoleCode}\n`);
    stdout.write(
      `  Permission: ${stakeholderPermissionCode}${permission ? "" : " (register from Stakeholder navigation metadata)"}\n`,
    );
    stdout.write(`  Change: ${existingGrant ? "no-op (already granted)" : "add one role permission"}\n\n`);

    if (existingGrant) {
      stdout.write("Grant already exists; no changes were made.\n");
      return;
    }

    const operatorReference = (await terminal.question("Operator reference for audit (name/ticket): ")).trim();
    if (!operatorReference || operatorReference.length > 120) {
      throw new OperatorInputError("Provide an operator reference of 1 to 120 characters.");
    }

    const confirmation = await terminal.question(`Type "${confirmationPhrase}" to continue: `);
    if (confirmation !== confirmationPhrase) {
      throw new OperatorInputError("Grant cancelled; no changes were made.");
    }

    const result = await grantStakeholdersReadPermission(operatorReference);
    stdout.write(
      result === "granted"
        ? `Granted ${stakeholderPermissionCode} to ${bootstrapAdministratorRoleCode}.\n`
        : "Grant already exists; no changes were made.\n",
    );
  } finally {
    terminal.close();
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof OperatorInputError) {
    console.error(error.message);
  } else {
    console.error("Permission grant failed due to an internal or database error.");
  }
  process.exitCode = 1;
});
