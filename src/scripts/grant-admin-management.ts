import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import nextEnv from "@next/env";

import { configureLocalOperatorDatabase } from "@/scripts/operator-database";

const confirmationPhrase = "GRANT JUSTCTIS ADMIN MANAGEMENT";
const permissions = [
  { code: "administration:read", name: "Buka Administrasi" },
  { code: "administration:manage-master-data", name: "Kelola Master Data" },
  { code: "administration:manage-users", name: "Kelola Pengguna" },
  { code: "administration:manage-roles", name: "Kelola Role dan Permission" },
  { code: "administration:audit-read", name: "Lihat Audit Administrasi" },
] as const;


// Register permission definitions without automatically granting business access.
// Only the administration permissions above are assigned to the operator-approved role.
const referencePermissions = [
  { code: "dashboard:read", name: "Lihat Dashboard" },
  { code: "stakeholders:read", name: "Lihat Stakeholder" },
  { code: "stakeholders:create", name: "Tambah Stakeholder" },
  { code: "stakeholders:update", name: "Ubah Stakeholder" },
  { code: "stakeholders:archive", name: "Arsipkan Stakeholder" },
  { code: "stakeholders:restore", name: "Pulihkan Stakeholder" },
  { code: "stakeholders:import", name: "Impor Stakeholder" },
  { code: "stakeholder-nda:read", name: "Lihat NDA" },
  { code: "stakeholder-nda:create", name: "Tambah NDA" },
  { code: "stakeholder-nda:update", name: "Ubah NDA" },
  { code: "stakeholder-ip:read", name: "Lihat IP Stakeholder" },
  { code: "stakeholder-ip:create", name: "Tambah IP Stakeholder" },
  { code: "stakeholder-ip:update", name: "Ubah IP Stakeholder" },
  { code: "stakeholder-csirt:read", name: "Lihat CSIRT" },
  { code: "stakeholder-csirt:update", name: "Ubah CSIRT" },
  { code: "stakeholder-activity:read", name: "Lihat Aktivitas Stakeholder" },
  { code: "activities:read", name: "Lihat Kegiatan" },
  { code: "activities:import", name: "Impor Data Kegiatan" },
  { code: "activities:create", name: "Tambah Kegiatan" },
  { code: "activities:update", name: "Ubah Kegiatan" },
  { code: "activities:archive", name: "Arsipkan Kegiatan" },
  { code: "activities:restore", name: "Pulihkan Kegiatan" },
  { code: "infrastructure:read", name: "Lihat Infrastruktur" },
  { code: "vm-assets:read", name: "Lihat Inventaris VM" },
  { code: "vm-assets:import", name: "Impor Inventaris VM" },
  { code: "vm-assets:create", name: "Tambah VM" },
  { code: "vm-assets:update", name: "Ubah VM" },
  { code: "vm-assets:archive", name: "Arsipkan VM" },
  { code: "vm-assets:restore", name: "Pulihkan VM" },
  { code: "vm-credentials:read", name: "Lihat Metadata Kredensial" },
  { code: "vm-credentials:set", name: "Kelola Kredensial VM" },
  { code: "documents:read", name: "Lihat Dokumen" },
  { code: "finance:read", name: "Lihat Keuangan" },
  { code: "reports:read", name: "Lihat Laporan" },
] as const;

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
