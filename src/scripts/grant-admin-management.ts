import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import nextEnv from "@next/env";

import { configureLocalOperatorDatabase } from "@/scripts/operator-database";
import { administrationPermissionCatalog, businessPermissionCatalog } from "@/modules/auth/permission-catalog";

const confirmationPhrase = "GRANT JUSTCTIS ADMIN MANAGEMENT";
const permissions = administrationPermissionCatalog;


// Register permission definitions without automatically granting business access.
// Only the administration permissions above are assigned to the operator-approved role.
const referencePermissions = businessPermissionCatalog;

async function main() {
  nextEnv.loadEnvConfig(process.cwd());
  const databaseName = configureLocalOperatorDatabase();
  const { prisma } = await import("@/lib/prisma");
  const terminal = createInterface({ input: stdin, output: stdout });
  try {
    if (!stdin.isTTY || !stdout.isTTY) throw new Error("Grant must run from an interactive local terminal.");
    await prisma.$connect();
    const actual = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    if (actual[0]?.name !== databaseName) throw new Error("Database target did not match allowed target.");
    const role = await prisma.role.findUnique({
      where: { code: "system:administrator" },
      select: { id: true, isActive: true, _count: { select: { users: true } } },
    });
    if (!role?.isActive || !role._count.users) {
      throw new Error("A staffed system:administrator role must exist first.");
    }
    stdout.write("\nJUSTCTIS Administration enablement plan:\n");
    stdout.write(`  Target: ${databaseName}\n  Role: system:administrator\n`);
    for (const item of permissions) stdout.write(`  - ${item.code}\n`);
    const reference = (await terminal.question("Audit reference / ticket: ")).trim();
    if (!reference || reference.length > 120) throw new Error("Audit reference must have 1 to 120 characters.");
    const confirmation = await terminal.question(`Type "${confirmationPhrase}" to continue: `);
    if (confirmation !== confirmationPhrase) {
      stdout.write("Cancelled. No database changes.\n");
      return;
    }
    await prisma.$transaction(async (tx) => {
      const records = [];
      for (const item of [...permissions, ...referencePermissions]) {
        const [module, action] = item.code.split(":");
        const permission = await tx.permission.upsert({
          where: { code: item.code },
          create: { code: item.code, name: item.name, module, action },
          update: {},
          select: { id: true },
        });
        if (permissions.some((managed) => managed.code === item.code)) {
          records.push({ roleId: role.id, permissionId: permission.id });
        }
      }
      const changes = await tx.rolePermission.createMany({ data: records, skipDuplicates: true });
      await tx.auditLog.create({
        data: {
          action: "administration.permissions.operator_granted",
          entityType: "role", entityId: role.id,
          details: { permission_codes: permissions.map((item) => item.code), added: changes.count,
            operator_reference: reference, target: databaseName },
        },
      });
    });
    stdout.write("Administrator management permissions granted.\n");
  } finally {
    terminal.close();
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Operator permission grant failed.");
  process.exitCode = 1;
});
