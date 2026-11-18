import nextEnv from "@next/env";

async function main() {
  nextEnv.loadEnvConfig(process.cwd());

  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL missing");

  const url = new URL(raw);
  const database = decodeURIComponent(url.pathname.slice(1));

  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "::1"].includes(url.hostname) ||
    database !== "ctis_management_dev"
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

    const permission = await prisma.permission.findUnique({
      where: { code: "integrations:hermes:link" },
      select: { id: true },
    });

    const role = await prisma.role.findUnique({
      where: { code: "system:administrator" },
      select: {
        id: true,
        isActive: true,
        users: { select: { userId: true } },
      },
    });

    const grant = role && permission
      ? await prisma.rolePermission.findUnique({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permission.id,
            },
          },
        })
      : null;

    console.log("=== HERMES RBAC STATUS ===");
    console.log("Database:", db.name);
    console.log("Permission registered:", Boolean(permission));
    console.log("Administrator role exists:", Boolean(role));
    console.log("Administrator role active:", role?.isActive ?? false);
    console.log("Users assigned administrator role:", role?.users.length ?? 0);
    console.log("Hermes permission granted to administrator:", Boolean(grant));
    console.log("=== READ ONLY CHECK COMPLETE ===");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  console.error("FAILED:", error.message);
  process.exitCode = 1;
});
