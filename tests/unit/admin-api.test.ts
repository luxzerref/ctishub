import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
}));

vi.mock("@/modules/admin/sectors", () => ({
  listSectorsAdmin: vi.fn(),
  createSectorAdmin: vi.fn(),
  parseSectorCreate: vi.fn((value: unknown) => value),
  parseSectorUpdate: vi.fn((value: unknown) => value),
  updateSectorAdmin: vi.fn(),
}));

vi.mock("@/modules/admin/roles", () => ({
  listRolesAdmin: vi.fn(),
  createRoleAdmin: vi.fn(),
  parseRoleCreate: vi.fn((value: unknown) => value),
  parseRoleUpdate: vi.fn((value: unknown) => value),
  updateRoleAdmin: vi.fn(),
}));

vi.mock("@/modules/admin/users", () => ({
  listUsersAdmin: vi.fn(),
  createUserAdmin: vi.fn(),
  parseUserCreate: vi.fn((value: unknown) => value),
  parseUserUpdate: vi.fn((value: unknown) => value),
  updateUserAdmin: vi.fn(),
}));

import { GET as getSectors, POST as createSector } from "@/app/api/v1/admin/sectors/route";
import { PATCH as updateSector } from "@/app/api/v1/admin/sectors/[id]/route";
import { GET as getRoles, POST as createRole } from "@/app/api/v1/admin/roles/route";
import { GET as getUsers, POST as createUser } from "@/app/api/v1/admin/users/route";
import { PATCH as updateUser } from "@/app/api/v1/admin/users/[id]/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { createSectorAdmin, listSectorsAdmin } from "@/modules/admin/sectors";
import { createRoleAdmin, listRolesAdmin } from "@/modules/admin/roles";
import { createUserAdmin, listUsersAdmin, updateUserAdmin } from "@/modules/admin/users";

const actor = {
  id: "operator", email: "operator@example.invalid", fullName: "Operator",
  permissions: new Set<string>(),
};

describe("JUSTCTIS administration API permissions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.each([
    ["master data", getSectors, "administration:manage-master-data", listSectorsAdmin],
    ["roles", getRoles, "administration:manage-roles", listRolesAdmin],
    ["users", getUsers, "administration:manage-users", listUsersAdmin],
  ] as const)("rejects unauthenticated %s access before querying", async (_name, route, expectedPermission, query) => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const response = await route();
    expect(response.status).toBe(401);
    expect(requireServerPermission).toHaveBeenCalledWith(expectedPermission);
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ["sector", createSector, createSectorAdmin],
    ["role", createRole, createRoleAdmin],
    ["user", createUser, createUserAdmin],
  ] as const)("rejects unauthorized %s mutation", async (_name, route, mutate) => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const response = await route(new Request("http://localhost", {
      method: "POST", body: "{invalid json",
    }));
    expect(response.status).toBe(403);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("updates a sector only with the master data permission", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await updateSector(new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({ name: "Kesehatan" }),
    }), { params: Promise.resolve({ id: "sector-id" }) });
    expect(response.status).toBe(200);
    expect(requireServerPermission).toHaveBeenCalledWith("administration:manage-master-data");
  });

  it("disallows unknown fields in account mutation", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await updateUser(new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({ sessionVersion: 0 }),
    }), { params: Promise.resolve({ id: "user-id" }) });
    expect(response.status).toBe(400);
    expect(updateUserAdmin).not.toHaveBeenCalled();
  });
});
