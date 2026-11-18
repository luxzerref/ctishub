import nextEnv from "@next/env";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

async function main() {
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
  const terminal = createInterface({ input: stdin, output: stdout });

  try {
    const [db] = await prisma.$queryRaw<
      Array<{ name: string }>
    >`SELECT current_database() AS name`;

    if (db?.name !== "ctis_management_demo") {
      throw new Error("Unexpected database");
    }

    const email = (
      await terminal.question("Email akun yang digunakan login CTIS: ")
    ).trim();

    if (!email || email.length > 254) {
      throw new Error("Invalid email");
    }

    const user = await prisma.user.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive",
        },
      },
      select: {
        isActive: true,
        roles: {
          select: {
            role: {
              select: {
                code: true,
                isActive: true,
                permissions: {
                  select: {
                    permission: {
                      select: { code: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const activeRoles = user?.roles
      .map(({ role }) => role)
      .filter((role) => role.isActive) ?? [];

    const hasPermission = activeRoles.some((role) =>
      role.permissions.some(
        ({ permission }) =>
          permission.code === "integrations:hermes:link"
      )
    );

    console.log("=== USER ACCESS RESULT ===");
    console.log("Database:", db.name);
    console.log("User found:", Boolean(user));
    console.log("User active:", user?.isActive ?? false);
    console.log(
      "Active roles:",
      activeRoles.map((role) => role.code).join(", ") || "none"
    );
    console.log(
      "Hermes linking authorized:",
      Boolean(user?.isActive && hasPermission)
    );
    console.log("=== READ ONLY COMPLETE ===");
  } finally {
    terminal.close();
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("FAILED:", error.message);
  process.exitCode = 1;
});
