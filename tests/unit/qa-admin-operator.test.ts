import type { PrismaClient } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  assertQaOperatorEnvironment,
  grantQaAdminPermissions,
  qaAdminPermissions,
  verifyQaDatabaseIdentity,
} from "@/modules/admin/qa-operator";

const validEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://ctis_app_qa:sample-password@127.0.0.1:5432/ctis_management_qa?schema=public",
  NEXTAUTH_SECRET: "qa".repeat(32),
  NEXTAUTH_URL: "http://localhost:3002",
};

describe("isolated QA operator target checks", () => {
  it("accepts only the exact loopback QA database and auth URL", () => {
    expect(() => assertQaOperatorEnvironment(validEnvironment)).not.toThrow();
  });

  it.each([
    ["missing database", { DATABASE_URL: undefined }],
    ["demo database", { DATABASE_URL: "postgresql://ctis_app_qa:password@127.0.0.1:5432/ctis_management_demo" }],
    ["dev database", { DATABASE_URL: "postgresql://ctis_app_qa:password@127.0.0.1:5432/ctis_management_dev" }],
    ["non-QA user", { DATABASE_URL: "postgresql://ctis_app_dev:password@127.0.0.1:5432/ctis_management_qa" }],
    ["remote database", { DATABASE_URL: "postgresql://ctis_app_qa:password@10.12.10.76:5432/ctis_management_qa" }],
    ["non-PostgreSQL URL", { DATABASE_URL: "mysql://ctis_app_qa:password@127.0.0.1/ctis_management_qa" }],
    ["nondefault port", { DATABASE_URL: "postgresql://ctis_app_qa:password@127.0.0.1:5433/ctis_management_qa" }],
    ["wrong schema", { DATABASE_URL: "postgresql://ctis_app_qa:password@127.0.0.1:5432/ctis_management_qa?schema=private" }],
    ["no secret", { NEXTAUTH_SECRET: undefined }],
    ["short secret", { NEXTAUTH_SECRET: "short" }],
    ["remote auth URL", { NEXTAUTH_URL: "https://10.12.10.76" }],
    ["wrong auth port", { NEXTAUTH_URL: "http://localhost:3001" }],
    ["test mode", { NODE_ENV: "test" }],
    ["development mode", { NODE_ENV: "development" }],
    ["import writes enabled", { CTIS_IMPORT_WRITES_ENABLED: "true" }],
  ] as Array<[string, Partial<NodeJS.ProcessEnv>]>) ("rejects %s", (_case, changes) => {
    expect(() => assertQaOperatorEnvironment({ ...validEnvironment, ...changes })).toThrow();
  });
});

function createDbMock() {
  const transaction = {
    $queryRaw: vi.fn().mockResolvedValue([{ database: "ctis_management_qa", username: "ctis_app_qa" }]),
    user: {
      findMany: vi.fn().mockResolvedValue([{
        id: "qa-operator", email: "qa@example.invalid", isActive: true,
        roles: [{ role: { code: "system:administrator" } }],
      }]),
    },
    role: {
      findUnique: vi.fn().mockResolvedValue({
        id: "role-root", isActive: true, _count: { users: 1 },
      }),
    },
    permission: {
      upsert: vi.fn().mockImplementation(async ({ where }: { where: { code: string } }) => ({
        id: "permission-" + where.code,
      })),
    },
    rolePermission: { createMany: vi.fn().mockResolvedValue({ count: 5 }) },
    auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-qa" }) },
  };
  const client = {
    $queryRaw: transaction.$queryRaw,
    $transaction: vi.fn().mockImplementation(async (fn: (tx: typeof transaction) => Promise<unknown>) => fn(transaction)),
  } as unknown as PrismaClient;
  return { client, tx: transaction };
}

describe("isolated QA administrator permission grant", () => {
  beforeEach(() => vi.clearAllMocks());

  it("verifies database and SQL user before any writes", async () => {
    const { client, tx } = createDbMock();
    await expect(verifyQaDatabaseIdentity(client)).resolves.toBeUndefined();
    tx.$queryRaw.mockResolvedValue([{ database: "ctis_management_demo", username: "ctis_app_dev" }]);
    await expect(verifyQaDatabaseIdentity(client)).rejects.toThrow("not the expected QA");
  });

  it("grants only administration permissions and produces an auditable record", async () => {
    const { client, tx } = createDbMock();
    const added = await grantQaAdminPermissions(client, " QA@EXAMPLE.INVALID ", " QA-ADMIN-001 ");
    expect(added).toBe(5);
    expect(tx.permission.upsert).toHaveBeenCalledTimes(qaAdminPermissions.length);
    expect(tx.permission.upsert.mock.calls.map((args) => args[0].where.code)).toEqual(
      qaAdminPermissions.map((item) => item.code),
    );
    expect(tx.rolePermission.createMany).toHaveBeenCalledWith({
      data: qaAdminPermissions.map((item) => ({
        roleId: "role-root", permissionId: "permission-" + item.code,
      })),
      skipDuplicates: true,
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "qa-operator",
        action: "administration.permissions.qa_operator_granted",
        details: expect.objectContaining({
          target: "ctis_management_qa",
          operator_reference: "QA-ADMIN-001",
        }),
      }),
    });
  });

  it("rejects a changed database connection before mutation", async () => {
    const { client, tx } = createDbMock();
    tx.$queryRaw.mockResolvedValue([{ database: "ctis_management_demo", username: "ctis_app_dev" }]);
    await expect(grantQaAdminPermissions(client, "qa@example.invalid", "QA-1"))
      .rejects.toThrow("connection changed");
    expect(tx.permission.upsert).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it.each([
    ["extra users", [{ id: "a" }, { id: "b" }]],
    ["wrong login", [{
      id: "a", email: "wrong@example.invalid", isActive: true,
      roles: [{ role: { code: "system:administrator" } }],
    }]],
    ["inactive account", [{
      id: "a", email: "qa@example.invalid", isActive: false,
      roles: [{ role: { code: "system:administrator" } }],
    }]],
    ["non-admin account", [{
      id: "a", email: "qa@example.invalid", isActive: true,
      roles: [{ role: { code: "custom:viewer" } }],
    }]],
  ])("refuses unexpected QA user state: %s", async (_label, users) => {
    const { client, tx } = createDbMock();
    tx.user.findMany.mockResolvedValue(users);
    await expect(grantQaAdminPermissions(client, "qa@example.invalid", "QA-1"))
      .rejects.toThrow("only the intended active system administrator");
    expect(tx.permission.upsert).not.toHaveBeenCalled();
  });

  it("refuses an unstaffed or inactive protected role", async () => {
    const { client, tx } = createDbMock();
    tx.role.findUnique.mockResolvedValue({
      id: "role-root", isActive: false, _count: { users: 1 },
    });
    await expect(grantQaAdminPermissions(client, "qa@example.invalid", "QA-1"))
      .rejects.toThrow("membership is not safe");
    expect(tx.permission.upsert).not.toHaveBeenCalled();
  });

  it("requires an audit reference", async () => {
    const { client, tx } = createDbMock();
    await expect(grantQaAdminPermissions(client, "qa@example.invalid", "  "))
      .rejects.toThrow("audit reference");
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});
