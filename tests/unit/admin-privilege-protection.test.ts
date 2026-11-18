import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDb = vi.hoisted(() => ({
  $transaction: vi.fn(),
  role: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  rolePermission: { deleteMany: vi.fn(), createMany: vi.fn() },
  permission: { findMany: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  userRole: { deleteMany: vi.fn(), createMany: vi.fn() },
  auditLog: { create: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockDb }));
vi.mock("@/modules/auth/password", () => ({ hashPassword: vi.fn() }));

import { hashPassword } from "@/modules/auth/password";
import { createUserAdmin, updateUserAdmin } from "@/modules/admin/users";
import { parseRoleCreate, updateRoleAdmin } from "@/modules/admin/roles";

describe("JUSTCTIS Administrator privilege-protection checks", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockDb.$transaction.mockImplementation(async (operation: (tx: typeof mockDb) => Promise<unknown>) =>
      operation(mockDb));
    vi.mocked(hashPassword).mockResolvedValue("argon2-test-hash");
  });

  it("never allows an operator to deactivate or change their own account", async () => {
    await expect(updateUserAdmin("operator-qa", { is_active: false }, "operator-qa"))
      .rejects.toMatchObject({ code: "CANNOT_EDIT_SELF", status: 403 });
    expect(mockDb.$transaction).not.toHaveBeenCalled();
  });

  it("protects accounts assigned system roles from editing and deactivation", async () => {
    mockDb.user.findUnique.mockResolvedValue({
      id: "system-admin", email: "admin@example.invalid",
      fullName: "System Administrator", isActive: true,
      roles: [{ roleId: "root", role: { code: "system:administrator" } }],
    });
    await expect(updateUserAdmin("system-admin", { is_active: false }, "operator-qa"))
      .rejects.toMatchObject({ code: "SYSTEM_ACCOUNT_PROTECTED", status: 403 });
    expect(mockDb.user.update).not.toHaveBeenCalled();
  });

  it("rejects assigning system:administrator to a newly created user", async () => {
    mockDb.role.findMany.mockResolvedValue([{
      id: "root-role", code: "system:administrator",
    }]);
    await expect(createUserAdmin({
      full_name: "QA Operator", email: "qa@example.invalid",
      password: "strong-password-for-test", role_ids: ["root-role"],
    }, "operator-qa")).rejects.toMatchObject({
      code: "ROLE_NOT_ASSIGNABLE", status: 403,
    });
    expect(mockDb.user.create).not.toHaveBeenCalled();
    expect(mockDb.auditLog.create).not.toHaveBeenCalled();
  });

  it("does not allow custom-role creation using reserved system: codes", () => {
    expect(() => parseRoleCreate({
      code: "system:administrator", name: "Administrator", permission_ids: [],
    })).toThrow("ROLE_CODE_MUST_BE_CUSTOM");
  });

  it("never changes permissions belonging to the protected system role", async () => {
    mockDb.role.findUnique.mockResolvedValue({
      code: "system:administrator", isActive: true, name: "Administrator",
      users: [{ userId: "operator-qa" }], permissions: [],
    });
    await expect(updateRoleAdmin("root-role", { permission_ids: [] }, "operator-qa"))
      .rejects.toMatchObject({ code: "SYSTEM_ROLE_PROTECTED", status: 403 });
    expect(mockDb.role.update).not.toHaveBeenCalled();
    expect(mockDb.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it("prevents self-escalation through editing a role the operator belongs to", async () => {
    mockDb.role.findUnique.mockResolvedValue({
      code: "custom:team-operator", isActive: true, name: "Team Operator",
      users: [{ userId: "operator-qa" }], permissions: [{ permissionId: "read-only" }],
    });
    await expect(updateRoleAdmin("team-operator", {
      permission_ids: ["administration-manage-users"],
    }, "operator-qa")).rejects.toMatchObject({
      code: "CANNOT_CHANGE_OWN_ROLE_PRIVILEGES", status: 403,
    });
    expect(mockDb.role.update).not.toHaveBeenCalled();
    expect(mockDb.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it("revokes sessions when an unrelated custom role gains permissions", async () => {
    mockDb.role.findUnique.mockResolvedValue({
      code: "custom:viewer", isActive: true, name: "Viewer",
      users: [{ userId: "other-account" }], permissions: [{ permissionId: "read-only" }],
    });
    mockDb.permission.findMany.mockResolvedValue([
      { id: "read-only" }, { id: "manage-sectors" },
    ]);

    await updateRoleAdmin("viewer-role", {
      permission_ids: ["read-only", "manage-sectors"],
    }, "operator-qa");

    expect(mockDb.rolePermission.deleteMany).toHaveBeenCalledWith({
      where: { roleId: "viewer-role" },
    });
    expect(mockDb.user.updateMany).toHaveBeenCalledWith({
      where: { roles: { some: { roleId: "viewer-role" } } },
      data: { sessionVersion: { increment: 1 } },
    });
    expect(mockDb.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "operator-qa",
        action: "administration.role.updated",
        entityId: "viewer-role",
      }),
    });
  });

  it("deactivating a managed user invalidates existing login sessions", async () => {
    mockDb.user.findUnique.mockResolvedValue({
      id: "limited-operator", email: "qa@example.invalid",
      fullName: "Limited Operator", isActive: true,
      roles: [{ roleId: "viewer-role", role: { code: "custom:viewer" } }],
    });

    await updateUserAdmin("limited-operator", { is_active: false }, "operator-qa");

    expect(mockDb.user.update).toHaveBeenCalledWith({
      where: { id: "limited-operator" },
      data: expect.objectContaining({
        isActive: false, sessionVersion: { increment: 1 },
      }),
    });
    expect(mockDb.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "operator-qa", action: "administration.user.updated",
        entityId: "limited-operator",
      }),
    });
  });
});
