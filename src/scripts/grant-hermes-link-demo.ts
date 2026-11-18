import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import nextEnv from "@next/env";

const PERMISSION = "integrations:hermes:link";
const ROLE = "system:administrator";
const CONFIRMATION = "GRANT HERMES LINK";

async function main() {
  const mode = process.argv[2];

  if (
    process.argv.length !== 3 ||
    !["--check-demo", "--grant-demo"].includes(mode)
  ) {
    throw new Error("Use --check-demo or --grant-demo");
  }

  if (["production", "test"].includes(process.env.NODE_ENV ?? "")) {
    throw new Error("Operator terminal only");
  }

  nextEnv.loadEnvConfig(process.cwd());

  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL missing");

  const url = new URL(raw);

  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "::1"].includes(url.hostname) ||
    decodeURIComponent(url.pathname.replace(/^\/+/, "")) !==
      "ctis_management_dev"
  ) {
    throw new Error("Expected local development source");
  }

  url.pathname = "/ctis_management_demo";
  process.env.DATABASE_URL = url.toString();

  const { prisma } = await import("@/lib/prisma");

  try {
    const [db] = await prisma.$queryRaw<
      Array<{ name: string }>
    >`SELECT current_database() AS name`;

    if (db?.name !== "ctis_management_demo") {
      throw new Error("Incorrect database");
    }

    const role = await prisma.role.findUnique({
      where: { code: ROLE },
      select: { id: true, isActive: true },
    });

    if (!role?.isActive) {
      throw new Error("Active administrator role not found");
    }

    const permission = await prisma.permission.findUnique({
      where: { code: PERMISSION },
      select: { id: true },
    });

    const existingGrant = permission
      ? await prisma.rolePermission.findUnique({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permission.id,
            },
          },
        })
      : null;

    console.log("Database:", db.name);
    console.log("Role:", ROLE);
    console.log("Permission:", PERMISSION);
    console.log("Registered:", Boolean(permission));
    console.log("Already granted:", Boolean(existingGrant));

    if (mode === "--check-demo") {
      console.log("CHECK COMPLETE - no changes");
      return;
    }

    if (existingGrant) {
      console.log("Already granted - no changes");
      return;
    }

    if (!stdin.isTTY || !stdout.isTTY) {
      throw new Error("Interactive terminal required");
    }

    const terminal = createInterface({
      input: stdin,
      output: stdout,
    });

    let reference: string;
    let confirmation: string;

    try {
      reference = (
        await terminal.question("Audit reference (name/ticket): ")
      ).trim();

      confirmation = await terminal.question(
        `Type "${CONFIRMATION}" to continue: `
      );
    } finally {
      terminal.close();
    }

    if (!reference || reference.length > 120) {
      throw new Error("Invalid audit reference");
    }

    if (confirmation !== CONFIRMATION) {
      throw new Error("Cancelled");
    }

    const result = await prisma.$transaction(async (tx) => {
      const currentRole = await tx.role.findUnique({
        where: { code: ROLE },
        select: { id: true, isActive: true },
      });

      if (!currentRole?.isActive || currentRole.id !== role.id) {
        throw new Error("Administrator role changed");
      }

      const registered = await tx.permission.upsert({
        where: { code: PERMISSION },
        create: {
          code: PERMISSION,
          name: "Hermes Account Linking",
          module: "integrations",
          action: "hermes:link",
          description: "Manage Hermes Telegram account linking",
        },
        update: {},
        select: { id: true },
      });

      const grant = await tx.rolePermission.createMany({
        data: {
          roleId: currentRole.id,
          permissionId: registered.id,
        },
        skipDuplicates: true,
      });

      if (grant.count === 1) {
        await tx.auditLog.create({
          data: {
            action: "hermes.permission_granted",
            entityType: "role",
            entityId: currentRole.id,
            details: {
              permission_code: PERMISSION,
              operator_reference: reference,
              source: "local_operator_cli",
            },
          },
        });
      }

      return grant.count;
    });

    console.log(
      result === 1
        ? "GRANT SUCCESSFUL"
        : "Already granted concurrently - no duplicate"
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("FAILED:", error.message);
  process.exitCode = 1;
});
