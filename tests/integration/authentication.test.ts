import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { authorizeCurrentSession } from "@/modules/auth/authorization";
import { bootstrapAdministrator, bootstrapAdministratorRoleCode } from "@/modules/auth/bootstrap";
import { AdministratorBootstrapError } from "@/modules/auth/bootstrap-errors";
import { authenticateCredentials } from "@/modules/auth/credentials";
import {
  dashboardPermissionCode,
  grantDashboardPermission,
  grantStakeholdersReadPermission,
  stakeholderPermissionCode,
} from "@/modules/auth/initial-access";
import {
  clearLoginFailures,
  getLoginIdentifierHash,
  isLoginRateLimited,
  reserveLoginAttempt,
} from "@/modules/auth/rate-limit";
import { hashPassword, verifyPassword } from "@/modules/auth/password";

const namespace = `ctis_auth_${randomUUID().replaceAll("-", "")}`;
const testEmail = `${namespace}@example.invalid`;
const testPassword = "synthetic-integration-only-password";
const bootstrapEmail = `${namespace}.bootstrap@example.invalid`;
const bootstrapPassword = "synthetic-bootstrap-password-only";
const testRateLimitSecret = "test-only-rate-limit-key-0123456789abcdef";

let connected = false;
let databaseVerified = false;
let originalRateLimitSecret: string | undefined;
let userId = "";
let roleId = "";
let permissionId = "";
let identifierHash = "";
let concurrentIdentifierHash = "";
let bootstrapUserId = "";
let bootstrapRoleId = "";
let dashboardPermissionId = "";
let dashboardPermissionCreatedByTest = false;

describe("authentication and authorization integration", () => {
  beforeAll(async () => {
    originalRateLimitSecret = process.env.AUTH_RATE_LIMIT_SECRET;
    process.env.AUTH_RATE_LIMIT_SECRET = testRateLimitSecret;

    const testDatabaseUrl = process.env.CTIS_TEST_DATABASE_URL;
    if (!testDatabaseUrl) {
      throw new Error("CTIS_TEST_DATABASE_URL is required for database integration tests.");
    }

    const configuredDatabase = decodeURIComponent(new URL(testDatabaseUrl).pathname.replace(/^\/+/, ""));
    if (configuredDatabase !== "ctis_management_test") {
      throw new Error("Integration tests may only use the ctis_management_test database.");
    }

    await prisma.$connect();
    connected = true;
    const [database] = await prisma.$queryRaw<Array<{ databaseName: string }>>`
      SELECT current_database() AS "databaseName"
    `;
    if (database?.databaseName !== "ctis_management_test") {
      throw new Error("Connected database must be ctis_management_test.");
    }
    databaseVerified = true;

    identifierHash = getLoginIdentifierHash(testEmail);
    concurrentIdentifierHash = getLoginIdentifierHash(`${testEmail}.concurrent`);
    const user = await prisma.user.create({
      data: {
        email: testEmail,
        fullName: "Synthetic Authentication Test User",
        passwordHash: await hashPassword(testPassword),
      },
    });
    userId = user.id;

    const role = await prisma.role.create({
      data: {
        code: `${namespace}_role`,
        name: "Synthetic Authentication Test Role",
      },
    });
    roleId = role.id;

    const permission = await prisma.permission.create({
      data: {
        code: "stakeholders:read",
        name: "Synthetic Stakeholder Read Permission",
      },
    });
    permissionId = permission.id;
  });

  afterAll(async () => {
    if (connected) {
      try {
        if (databaseVerified) {
          if (userId) {
            await prisma.auditLog.deleteMany({
              where: { OR: [{ actorId: userId }, { entityId: identifierHash }] },
            });
            await prisma.user.deleteMany({ where: { id: userId } });
          }
          if (bootstrapUserId) {
            await prisma.auditLog.deleteMany({
              where: { actorId: bootstrapUserId, action: "auth.bootstrap.administrator_created" },
            });
            await prisma.user.deleteMany({ where: { id: bootstrapUserId } });
          }
          if (bootstrapRoleId) {
            await prisma.auditLog.deleteMany({
              where: { entityId: bootstrapRoleId, action: "auth.bootstrap.permission_granted" },
            });
            await prisma.role.deleteMany({ where: { id: bootstrapRoleId } });
          }
          if (dashboardPermissionId && dashboardPermissionCreatedByTest) {
            await prisma.permission.deleteMany({ where: { id: dashboardPermissionId } });
          }
          if (identifierHash) {
            await prisma.authLoginAttempt.deleteMany({ where: { identifierHash } });
            await prisma.auditLog.deleteMany({ where: { entityId: identifierHash } });
          }
          if (concurrentIdentifierHash) {
            await prisma.authLoginAttempt.deleteMany({ where: { identifierHash: concurrentIdentifierHash } });
          }
          if (roleId) {
            await prisma.role.deleteMany({ where: { id: roleId } });
          }
          if (permissionId) {
            await prisma.permission.deleteMany({ where: { id: permissionId } });
          }
        }
      } finally {
        await prisma.$disconnect();
      }
    }

    if (originalRateLimitSecret === undefined) {
      delete process.env.AUTH_RATE_LIMIT_SECRET;
    } else {
      process.env.AUTH_RATE_LIMIT_SECRET = originalRateLimitSecret;
    }
  });

  it("authenticates Argon2id credentials and records successful audit events", async () => {
    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored.passwordHash).not.toBe(testPassword);

    const result = await authenticateCredentials(testEmail, testPassword);
    expect(result).toMatchObject({ id: userId, email: testEmail, sessionVersion: 0 });
    expect(await prisma.auditLog.count({
      where: { actorId: userId, action: "auth.login.succeeded" },
    })).toBe(1);
  });

  it("denies invalid credentials with a generic result and applies the shared rate limit", async () => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      expect(await authenticateCredentials(testEmail, "incorrect-synthetic-password")).toBeNull();
    }
    expect(await isLoginRateLimited(identifierHash)).toBe(true);
    expect(await authenticateCredentials(testEmail, testPassword)).toBeNull();

    const failureAudits = await prisma.auditLog.findMany({
      where: {
        entityId: identifierHash,
        action: "auth.login.denied",
      },
      select: { details: true },
    });
    expect(failureAudits).toContainEqual({ details: { reason_code: "invalid_credentials" } });
    const auditContents = JSON.stringify(failureAudits);
    expect(auditContents).not.toContain("incorrect-synthetic-password");
    expect(auditContents).not.toContain(testRateLimitSecret);
  });

  it("bootstraps the first system administrator once without granting business permissions", async () => {
    expect(
      await bootstrapAdministrator({
        email: bootstrapEmail,
        fullName: "Synthetic Bootstrap Administrator",
        password: bootstrapPassword,
      }),
    ).toBe("created");

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: bootstrapEmail },
      include: { roles: { include: { role: { include: { permissions: true } } } } },
    });
    bootstrapUserId = user.id;
    bootstrapRoleId = user.roles[0]?.roleId ?? "";

    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.passwordHash).not.toBe(bootstrapPassword);
    expect(await verifyPassword(user.passwordHash ?? "", bootstrapPassword)).toBe(true);
    expect(user.roles).toHaveLength(1);
    expect(user.roles[0]?.role.code).toBe(bootstrapAdministratorRoleCode);
    expect(user.roles[0]?.role.permissions).toHaveLength(0);

    expect(
      await bootstrapAdministrator({
        email: bootstrapEmail,
        fullName: "Replacement Must Not Be Applied",
        password: "different-synthetic-password",
      }),
    ).toBe("already_exists");

    const unchanged = await prisma.user.findUniqueOrThrow({
      where: { id: bootstrapUserId },
      select: { fullName: true, passwordHash: true },
    });
    expect(unchanged.fullName).toBe("Synthetic Bootstrap Administrator");
    expect(await verifyPassword(unchanged.passwordHash ?? "", bootstrapPassword)).toBe(true);
    expect(
      await prisma.user.count({ where: { email: bootstrapEmail } }),
    ).toBe(1);

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { actorId: bootstrapUserId, action: "auth.bootstrap.administrator_created" },
      select: { details: true, message: true, entityId: true },
    });
    const auditContents = JSON.stringify(audit);
    expect(auditContents).not.toContain(bootstrapPassword);
    expect(auditContents).not.toContain(unchanged.passwordHash ?? "");
    expect(audit.details).toEqual({
      role_code: bootstrapAdministratorRoleCode,
      business_permissions_assigned: false,
    });
  });

  it("reports a safe bootstrap stage and refuses to reuse a reserved role with permissions", async () => {
    await prisma.rolePermission.create({ data: { roleId: bootstrapRoleId, permissionId } });
    const attemptedEmail = `${namespace}.must-not-be-created@example.invalid`;

    let failure: unknown;
    try {
      await bootstrapAdministrator({
        email: attemptedEmail,
        fullName: "Synthetic Must Not Be Created",
        password: "synthetic-bootstrap-failure-password",
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(AdministratorBootstrapError);
    expect(failure).toMatchObject({
      stage: "check_role",
      internalCode: "Error",
    });
    expect(String(failure)).not.toContain("synthetic-bootstrap-failure-password");
    expect(await prisma.user.findUnique({ where: { email: attemptedEmail } })).toBeNull();
    await prisma.rolePermission.delete({
      where: { roleId_permissionId: { roleId: bootstrapRoleId, permissionId } },
    });
  });

  it("grants only the configured dashboard permission idempotently and audits the grant", async () => {
    const existingPermission = await prisma.permission.findUnique({
      where: { code: dashboardPermissionCode },
      select: { id: true },
    });
    const permission =
      existingPermission ??
      (await prisma.permission.create({
        data: { code: dashboardPermissionCode, name: "Synthetic Dashboard Read Permission" },
        select: { id: true },
      }));
    dashboardPermissionId = permission.id;
    dashboardPermissionCreatedByTest = !existingPermission;

    expect(await grantDashboardPermission("synthetic-test-reference")).toBe("granted");
    expect(await grantDashboardPermission("synthetic-test-reference")).toBe("already_granted");

    const grants = await prisma.rolePermission.findMany({
      where: { roleId: bootstrapRoleId },
      select: { permission: { select: { code: true } } },
    });
    expect(grants).toEqual([{ permission: { code: dashboardPermissionCode } }]);
    expect(
      await prisma.auditLog.count({
        where: {
          entityId: bootstrapRoleId,
          action: "auth.bootstrap.permission_granted",
        },
      }),
    ).toBe(1);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: bootstrapRoleId, action: "auth.bootstrap.permission_granted" },
      select: { details: true },
    });
    expect(audit.details).toEqual({
      permission_code: dashboardPermissionCode,
      operator_reference: "synthetic-test-reference",
      source: "local_operator_cli",
    });
  });

  it("grants only stakeholders:read idempotently without removing dashboard access", async () => {
    expect(stakeholderPermissionCode).toBe("stakeholders:read");
    expect(await grantStakeholdersReadPermission("synthetic-stakeholders-reference")).toBe("granted");
    expect(await grantStakeholdersReadPermission("synthetic-stakeholders-reference")).toBe("already_granted");

    const grants = await prisma.rolePermission.findMany({
      where: { roleId: bootstrapRoleId },
      select: { permission: { select: { code: true } } },
      orderBy: { permission: { code: "asc" } },
    });
    expect(grants).toEqual([
      { permission: { code: dashboardPermissionCode } },
      { permission: { code: stakeholderPermissionCode } },
    ]);

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        entityId: bootstrapRoleId,
        action: "auth.bootstrap.permission_granted",
        details: { path: ["permission_code"], equals: stakeholderPermissionCode },
      },
      select: { details: true },
    });
    expect(audit.details).toEqual({
      permission_code: stakeholderPermissionCode,
      operator_reference: "synthetic-stakeholders-reference",
      source: "local_operator_cli",
    });
  });

  it("atomically limits concurrent login attempts to the configured threshold", async () => {
    const results = await Promise.all(
      Array.from({ length: 32 }, () => reserveLoginAttempt(concurrentIdentifierHash)),
    );

    expect(results.filter(Boolean)).toHaveLength(8);
    expect(results.filter((allowed) => !allowed)).toHaveLength(24);
    expect(await isLoginRateLimited(concurrentIdentifierHash)).toBe(true);

    const attempt = await prisma.authLoginAttempt.findUniqueOrThrow({
      where: { identifierHash: concurrentIdentifierHash },
      select: { failedAttempts: true },
    });
    expect(attempt.failedAttempts).toBe(9);
  });

  it("loads current permissions from the database and denies revoked or stale access", async () => {
    const session = { userId, sessionVersion: 0 };
    expect(await authorizeCurrentSession(session, "stakeholders:read")).toMatchObject({
      ok: false,
      status: 403,
    });

    await prisma.userRole.create({ data: { userId, roleId } });
    await prisma.rolePermission.create({ data: { roleId, permissionId } });
    expect(await authorizeCurrentSession(session, "stakeholders:read")).toMatchObject({ ok: true });

    await prisma.rolePermission.delete({ where: { roleId_permissionId: { roleId, permissionId } } });
    expect(await authorizeCurrentSession(session, "stakeholders:read")).toMatchObject({
      ok: false,
      status: 403,
    });

    await prisma.rolePermission.create({ data: { roleId, permissionId } });
    await prisma.user.update({ where: { id: userId }, data: { sessionVersion: 1 } });
    expect(await authorizeCurrentSession(session, "stakeholders:read")).toMatchObject({
      ok: false,
      status: 401,
    });

    await prisma.user.update({ where: { id: userId }, data: { isActive: false } });
    expect(
      await authorizeCurrentSession({ userId, sessionVersion: 1 }, "stakeholders:read"),
    ).toMatchObject({ ok: false, status: 401 });

    await clearLoginFailures(identifierHash);
    expect(await authenticateCredentials(testEmail, testPassword)).toBeNull();
  });
});
