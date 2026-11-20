import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { enableQaAdministratorFullAccess } from "@/modules/admin/qa-full-admin-access";
import { administrationPermissionCatalog, businessPermissionCatalog, integrationPermissionCatalog, supportedPermissionCatalog } from "@/modules/auth/permission-catalog";
import { qaAdminPermissions } from "@/modules/admin/qa-operator";

function makeMock() {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ database: "ctis_management_qa", username: "ctis_app_qa" }]),
    role: { findUnique: vi.fn().mockResolvedValue({ id: "qa-root", isActive: true, users: [
      { userId: "qa-admin", user: { email: "admin@example.invalid", isActive: true } },
    ] }) },
    permission: {
      findMany: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockImplementation(async ({ where }: { where: { code: string } }) => ({
        id: "permission-" + where.code,
      })),
    },
    rolePermission: { createMany: vi.fn().mockResolvedValue({ count: supportedPermissionCatalog.length }) },
    user: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-full-qa" }) },
  };
  const db = {
    $transaction: vi.fn().mockImplementation((callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  } as unknown as PrismaClient;
  return { db, tx };
}

describe("isolated QA admin full permission catalog", () => {
  it("is consistent with the existing administration and business catalog, plus Hermes", () => {
    const codes = supportedPermissionCatalog.map((item) => item.code);
    expect(codes.length).toBe(40);
    expect(new Set(codes).size).toBe(codes.length);
    expect(administrationPermissionCatalog.map((item) => item.code).sort()).toEqual(qaAdminPermissions.map((item) => item.code).sort());
    expect(businessPermissionCatalog.some((item) => item.code === "stakeholder-nda:read")).toBe(true);
    expect(businessPermissionCatalog.some((item) => item.code === "stakeholder-ip:read")).toBe(true);
    expect(integrationPermissionCatalog.map((item) => item.code)).toEqual(["integrations:hermes:link"]);
  });

  it("registers and grants only to the isolated QA system role, then revokes the old session", async () => {
    const { db, tx } = makeMock();
    const result = await enableQaAdministratorFullAccess(db, " ADMIN@EXAMPLE.INVALID ", " QA-FULL-001 ");
    expect(result).toEqual({ registered: 40, granted: 40, total: 40 });
    expect(tx.permission.upsert).toHaveBeenCalledTimes(40);
    expect(tx.rolePermission.createMany).toHaveBeenCalledWith({
      data: supportedPermissionCatalog.map((item) => ({ roleId: "qa-root", permissionId: "permission-" + item.code })),
      skipDuplicates: true,
    });
    expect(tx.user.updateMany).toHaveBeenCalledWith({
      where: { roles: { some: { roleId: "qa-root" } } },
      data: { sessionVersion: { increment: 1 } },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      actorId: "qa-admin",
      source: "qa_operator_cli",
      action: "administration.permissions.qa_full_access_granted",
      details: expect.objectContaining({ registered: 40, granted: 40, qa_only: true }),
    }) });
  });

  it("can be rerun without changing an already complete role", async () => {
    const { db, tx } = makeMock();
    tx.permission.findMany.mockResolvedValue(supportedPermissionCatalog.map((p) => ({ code: p.code })));
    tx.rolePermission.createMany.mockResolvedValue({ count: 0 });
    expect(await enableQaAdministratorFullAccess(db, "admin@example.invalid", "QA-FULL-002")).toEqual({
      registered: 0, granted: 0, total: 40,
    });
    expect(tx.user.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it.each([
    ["wrong DB", [{ database: "ctis_management_dev", username: "ctis_app_qa" }]],
    ["wrong user", [{ database: "ctis_management_qa", username: "ctis_app_dev" }]],
  ])("rejects %s before writes", async (_label, identity) => {
    const { db, tx } = makeMock();
    tx.$queryRaw.mockResolvedValue(identity);
    await expect(enableQaAdministratorFullAccess(db, "admin@example.invalid", "QA-FULL-003"))
      .rejects.toThrow("isolated QA database");
    expect(tx.permission.upsert).not.toHaveBeenCalled();
    expect(tx.rolePermission.createMany).not.toHaveBeenCalled();
  });

  it("rejects an unexpected administrator account", async () => {
    const { db, tx } = makeMock();
    await expect(enableQaAdministratorFullAccess(db, "other@example.invalid", "QA-FULL-004"))
      .rejects.toThrow("matching email");
    expect(tx.permission.upsert).not.toHaveBeenCalled();
  });

  it("rejects multiple administrators with the protected role", async () => {
    const { db, tx } = makeMock();
    tx.role.findUnique.mockResolvedValue({ id: "qa-root", isActive: true, users: [
      { userId: "u1", user: { email: "admin@example.invalid", isActive: true } },
      { userId: "u2", user: { email: "second@example.invalid", isActive: true } },
    ] });
    await expect(enableQaAdministratorFullAccess(db, "admin@example.invalid", "QA-FULL-005"))
      .rejects.toThrow("one active QA administrator");
    expect(tx.rolePermission.createMany).not.toHaveBeenCalled();
  });

  it("requires email and audit reference before opening transaction", async () => {
    const { db } = makeMock();
    await expect(enableQaAdministratorFullAccess(db, "", "QA-FULL-006")).rejects.toThrow("email");
    await expect(enableQaAdministratorFullAccess(db, "admin@example.invalid", " ")).rejects.toThrow("audit reference");
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
