import { Prisma, type PrismaClient } from "@prisma/client";

/**
 * Deliberately separate from the dev/demo operator guard. QA setup must not
 * become a way to run unrestricted admin bootstrap against other databases.
 */
export const qaAdminDatabase = "ctis_management_qa";
export const qaAdminDatabaseUser = "ctis_app_qa";
export const qaAdminRoleCode = "system:administrator";

export const qaAdminPermissions = [
  { code: "administration:read", name: "Buka Administrasi" },
  { code: "administration:manage-master-data", name: "Kelola Master Data" },
  { code: "administration:manage-users", name: "Kelola Pengguna" },
  { code: "administration:manage-roles", name: "Kelola Role dan Permission" },
  { code: "administration:audit-read", name: "Lihat Audit Administrasi" },
] as const;

export function assertQaOperatorEnvironment(env: NodeJS.ProcessEnv): void {
  if (env.NODE_ENV !== "production") {
    throw new Error("QA onboarding must explicitly use NODE_ENV=production.");
  }

  if (!env.DATABASE_URL) throw new Error("DATABASE_URL is missing.");
  let url: URL;
  try {
    url = new URL(env.DATABASE_URL);
  } catch {
    throw new Error("DATABASE_URL is invalid.");
  }
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  const username = decodeURIComponent(url.username);
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    url.hostname !== "127.0.0.1" ||
    (url.port && url.port !== "5432") ||
    database !== qaAdminDatabase ||
    username !== qaAdminDatabaseUser ||
    !url.password ||
    (url.searchParams.has("schema") && url.searchParams.get("schema") !== "public")
  ) {
    throw new Error("STOP: Only local ctis_app_qa@127.0.0.1:5432/ctis_management_qa is permitted.");
  }

  if (!env.NEXTAUTH_SECRET || env.NEXTAUTH_SECRET.length < 32) {
    throw new Error("NEXTAUTH_SECRET must be set to a strong QA-only secret.");
  }
  if (!["http://localhost:3002", "http://127.0.0.1:3002"].includes(env.NEXTAUTH_URL ?? "")) {
    throw new Error("NEXTAUTH_URL must be the local QA tunnel URL on port 3002.");
  }
  if (env.CTIS_IMPORT_WRITES_ENABLED === "true") {
    throw new Error("Disable spreadsheet import writes while onboarding QA.");
  }
}

type DbIdentity = { database: string; username: string };

export async function verifyQaDatabaseIdentity(client: PrismaClient): Promise<void> {
  const [identity] = await client.$queryRaw<DbIdentity[]>`
    SELECT current_database() AS database, current_user AS username
  `;
  if (identity?.database !== qaAdminDatabase || identity.username !== qaAdminDatabaseUser) {
    throw new Error("STOP: PostgreSQL connection is not the expected QA database/user.");
  }
}

/**
 * Requires the QA database to contain one active account, the intended
 * administrator, assigned exclusively to the protected system role.
 * No extra business-module permission is ever granted.
 */
export async function grantQaAdminPermissions(
  client: PrismaClient,
  administratorEmail: string,
  auditReference: string,
): Promise<number> {
  const reference = auditReference.trim();
  if (!reference || reference.length > 120) throw new Error("A valid QA audit reference is required.");
  const email = administratorEmail.trim().toLowerCase();

  return client.$transaction(async (tx) => {
    const [identity] = await tx.$queryRaw<DbIdentity[]>`
      SELECT current_database() AS database, current_user AS username
    `;
    if (identity?.database !== qaAdminDatabase || identity.username !== qaAdminDatabaseUser) {
      throw new Error("STOP: QA connection changed before permissions could be granted.");
    }

    const users = await tx.user.findMany({
      take: 2,
      select: {
        id: true, email: true, isActive: true,
        roles: { select: { role: { select: { code: true } } } },
      },
    });
    if (
      users.length !== 1 ||
      !users[0].isActive ||
      users[0].email !== email ||
      users[0].roles.length !== 1 ||
      users[0].roles[0].role.code !== qaAdminRoleCode
    ) {
      throw new Error("STOP: QA must contain only the intended active system administrator.");
    }

    const role = await tx.role.findUnique({
      where: { code: qaAdminRoleCode },
      select: { id: true, isActive: true, _count: { select: { users: true } } },
    });
    if (!role?.isActive || role._count.users !== 1) {
      throw new Error("STOP: QA administrator role membership is not safe to grant.");
    }

    const links: Array<{ roleId: string; permissionId: string }> = [];
    for (const item of qaAdminPermissions) {
      const [module, action] = item.code.split(":");
      const permission = await tx.permission.upsert({
        where: { code: item.code },
        create: { code: item.code, name: item.name, module, action },
        update: {},
        select: { id: true },
      });
      links.push({ roleId: role.id, permissionId: permission.id });
    }

    const added = await tx.rolePermission.createMany({ data: links, skipDuplicates: true });
    await tx.auditLog.create({
      data: {
        actorId: users[0].id,
        action: "administration.permissions.qa_operator_granted",
        entityType: "role",
        entityId: role.id,
        details: {
          target: qaAdminDatabase,
          operator_reference: reference,
          permission_codes: qaAdminPermissions.map((permission) => permission.code),
          added: added.count,
        },
      },
    });
    return added.count;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
