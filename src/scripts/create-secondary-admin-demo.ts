import { readFileSync } from "node:fs";
import nextEnv from "@next/env";
import { Prisma, PrismaClient } from "@prisma/client";
import { hashPassword } from "../modules/auth/password";

const DATABASE = "ctis_management_demo";
const SOURCE_EMAIL = "admin@ctis-demo.go.id";
const NEW_EMAIL = "admin2@ctis-demo.go.id";
const NEW_NAME = "Administrator CTIS 2";

async function main() {
  nextEnv.loadEnvConfig(process.cwd());

  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) throw new Error("DATABASE_URL tidak ditemukan.");

  const dbUrl = new URL(rawUrl);

  if (!["postgres:", "postgresql:"].includes(dbUrl.protocol)) {
    throw new Error("Database harus PostgreSQL.");
  }

  const allowedHosts = [
    "localhost",
    "127.0.0.1",
    "[::1]",
    "10.12.10.76",
  ];

  if (!allowedHosts.includes(dbUrl.hostname)) {
    throw new Error("Host database belum diverifikasi sebagai server CTIS.");
  }

  // Gunakan database demo secara eksplisit.
  dbUrl.pathname = `/${DATABASE}`;

  const prisma = new PrismaClient({
    datasources: {
      db: { url: dbUrl.toString() },
    },
  });

  try {
    const [db] = await prisma.$queryRaw<
      Array<{ name: string }>
    >`SELECT current_database() AS "name"`;

    if (db?.name !== DATABASE) {
      throw new Error("Target database tidak sesuai.");
    }

    const source = await prisma.user.findUnique({
      where: { email: SOURCE_EMAIL },
      select: {
        id: true,
        isActive: true,
        roles: { select: { roleId: true } },
      },
    });

    if (!source?.isActive) {
      throw new Error("Administrator sumber tidak ditemukan atau nonaktif.");
    }

    const roleIds = [...new Set(source.roles.map(r => r.roleId))];

    const roles = await prisma.role.findMany({
      where: { id: { in: roleIds } },
      select: { id: true, code: true, isActive: true },
    });

    if (
      roles.length !== roleIds.length ||
      roles.some(r => !r.isActive) ||
      !roles.some(r => r.code === "system:administrator")
    ) {
      throw new Error("Role administrator sumber tidak valid.");
    }

    if (await prisma.user.findUnique({
      where: { email: NEW_EMAIL },
      select: { id: true },
    })) {
      throw new Error("Akun admin2 sudah ada. Tidak ada perubahan.");
    }

    const password = readFileSync(0, "utf8").replace(/\r?\n$/, "");

    if (password.length < 12 || password.length > 1024) {
      throw new Error("Password harus 12-1024 karakter.");
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.$transaction(async tx => {
      if (await tx.user.findUnique({
        where: { email: NEW_EMAIL },
        select: { id: true },
      })) {
        throw new Error("Akun sudah ada.");
      }

      const created = await tx.user.create({
        data: {
          email: NEW_EMAIL,
          fullName: NEW_NAME,
          passwordHash,
          isActive: true,
          roles: {
            create: roleIds.map(roleId => ({ roleId })),
          },
        },
        select: { id: true, email: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: created.id,
          action: "auth.operator.secondary_administrator_created",
          entityType: "user",
          entityId: created.id,
          details: {
            provisioning_method: "local_operator_script",
            source_account: SOURCE_EMAIL,
            copied_role_codes: roles.map(r => r.code),
          },
        },
      });

      return created;
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    console.log("\nADMINISTRATOR BERHASIL DIBUAT");
    console.log("Email:", user.email);
    console.log("Database:", DATABASE);
    console.log("Roles:", roles.map(r => r.code).join(", "));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  console.error(
    "GAGAL:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
});
