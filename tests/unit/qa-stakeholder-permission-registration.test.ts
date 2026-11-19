import type { PrismaClient } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  qaStakeholderReadPermission,
  registerQaStakeholderReadPermission,
} from "@/modules/admin/qa-stakeholder-permissions";

function makeClient() {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{
      database: "ctis_management_qa",
      username: "ctis_app_qa",
    }]),
    role: {
      findUnique: vi.fn().mockResolvedValue({
        isActive: true, _count: { users: 1 },
      }),
    },
    permission: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: "perm-stakeholder-read" }),
    },
    rolePermission: { createMany: vi.fn() },
    userRole: { createMany: vi.fn() },
    auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-id" }) },
  };
  const client = {
    $transaction: vi.fn().mockImplementation(
      async (operation: (client: typeof tx) => Promise<unknown>) => operation(tx),
    ),
  } as unknown as PrismaClient;
  return { client, tx };
}

describe("isolated QA Stakeholder permission catalog registration", () => {
  beforeEach(() => vi.clearAllMocks());

  it("registers only read permission, without granting a role or user access", async () => {
    const { client, tx } = makeClient();
    const result = await registerQaStakeholderReadPermission(client, "  QA-RBAC-001  ");
    expect(result).toBe("registered");
    expect(tx.permission.create).toHaveBeenCalledExactlyOnceWith({
      data: qaStakeholderReadPermission,
      select: { id: true },
    });
    expect(tx.rolePermission.createMany).not.toHaveBeenCalled();
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        source: "qa_operator_cli",
        action: "administration.permissions.qa_catalog_registered",
        entityType: "permission",
        entityId: "perm-stakeholder-read",
        details: expect.objectContaining({
          target: "ctis_management_qa",
          operator_reference: "QA-RBAC-001",
          permission_code: "stakeholders:read",
          role_grants_created: 0,
        }),
      }),
    });
  });

  it("does not modify or audit an already-registered permission", async () => {
    const { client, tx } = makeClient();
    tx.permission.findUnique.mockResolvedValue({ id: "existing-id" });
    await expect(registerQaStakeholderReadPermission(client, "QA-RBAC-002"))
      .resolves.toBe("already_registered");
    expect(tx.permission.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it.each([
    ["wrong database", [{ database: "ctis_management_dev", username: "ctis_app_qa" }]],
    ["wrong user", [{ database: "ctis_management_qa", username: "ctis_app_dev" }]],
  ])("rejects %s before any write", async (_label, identity) => {
    const { client, tx } = makeClient();
    tx.$queryRaw.mockResolvedValue(identity);
    await expect(registerQaStakeholderReadPermission(client, "QA-RBAC-003"))
      .rejects.toThrow("isolated QA database/user");
    expect(tx.permission.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("requires an active staffed administrator role before registration", async () => {
    const { client, tx } = makeClient();
    tx.role.findUnique.mockResolvedValue({ isActive: false, _count: { users: 1 } });
    await expect(registerQaStakeholderReadPermission(client, "QA-RBAC-004"))
      .rejects.toThrow("Active QA administrator role");
    expect(tx.permission.findUnique).not.toHaveBeenCalled();
    expect(tx.permission.create).not.toHaveBeenCalled();
  });

  it("rejects missing audit reference before opening a transaction", async () => {
    const { client } = makeClient();
    await expect(registerQaStakeholderReadPermission(client, " "))
      .rejects.toThrow("Operator audit reference");
    expect(client.$transaction).not.toHaveBeenCalled();
  });
});
