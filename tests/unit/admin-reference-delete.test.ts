import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mockDb = vi.hoisted(() => ({
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
  referenceOption: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), delete: vi.fn() },
  stakeholder: { count: vi.fn(), groupBy: vi.fn() },
  ctisActivity: { count: vi.fn(), groupBy: vi.fn() },
  vmAsset: { count: vi.fn(), groupBy: vi.fn() },
  auditLog: { create: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockDb }));
vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));

import { requireServerPermission } from "@/modules/auth/authorization";
import { DELETE as deleteReference } from "@/app/api/v1/admin/reference-options/[id]/route";
import {
  deleteReferenceOption, listReferenceOptionsAdmin,
} from "@/modules/admin/reference-options";
import {
  isProtectedReferenceOption, type ReferenceCategory,
} from "@/modules/reference/catalog";

const actor = {
  id: "qa-admin", email: "admin@example.invalid", fullName: "QA Administrator",
  permissions: new Set<string>(),
};
const request = new Request("http://localhost/api/v1/admin/reference-options/ref-001", {
  method: "DELETE",
});
const params = { params: Promise.resolve({ id: "ref-001" }) };

const scenarios = [
  { category: "organization_type", code: "HOSPITAL", source: "stakeholder" },
  { category: "activity_type", code: "BIMTEK", source: "ctisActivity" },
  { category: "vm_environment", code: "PRODUCTION", source: "vmAsset" },
  { category: "vm_operating_system", code: "UBUNTU", source: "vmAsset" },
  { category: "vm_hypervisor", code: "VMWARE", source: "vmAsset" },
] as const;

describe("safe DELETE Master Data reference options", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockDb.$transaction.mockImplementation(async (callback: (client: typeof mockDb) => Promise<unknown>) =>
      callback(mockDb));
    mockDb.$queryRaw.mockResolvedValue([{ id: "ref-001" }]);
    mockDb.referenceOption.findUnique.mockResolvedValue({
      category: "activity_type", code: "TEST_ACTIVITY", label: "Test Activity",
    });
    mockDb.stakeholder.count.mockResolvedValue(0);
    mockDb.referenceOption.count.mockResolvedValue(0);
    mockDb.ctisActivity.count.mockResolvedValue(0);
    mockDb.vmAsset.count.mockResolvedValue(0);
    mockDb.referenceOption.delete.mockResolvedValue({ id: "ref-001" });
    mockDb.auditLog.create.mockResolvedValue({ id: "audit-001" });
  });

  it("blocks unauthorized requests before database access (401 and 403)", async () => {
    for (const status of [401, 403] as const) {
      vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status });
      const response = await deleteReference(request, params);
      expect(response.status).toBe(status);
      expect(requireServerPermission).toHaveBeenCalledWith("administration:manage-master-data");
      expect(mockDb.$transaction).not.toHaveBeenCalled();
    }
  });

  it("deletes an unused option transactionally and records category/code/label", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await deleteReference(request, params);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: "ref-001" } });
    expect(mockDb.$queryRaw).toHaveBeenCalledTimes(1);
    expect(mockDb.ctisActivity.count).toHaveBeenCalledWith({
      where: { activityType: "TEST_ACTIVITY" },
    });
    expect(mockDb.referenceOption.delete).toHaveBeenCalledWith({ where: { id: "ref-001" } });
    expect(mockDb.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "qa-admin", action: "administration.reference.deleted",
        entityType: "reference_option", entityId: "ref-001",
        details: {
          category: "activity_type", code: "TEST_ACTIVITY",
          label: "Test Activity", usage_count: 0,
        },
      }),
    });
  });

  it.each(scenarios)(
    "rejects $category when code is used by $source records",
    async ({ category, code, source }) => {
      vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
      mockDb.referenceOption.findUnique.mockResolvedValue({ category, code, label: "Used" });
      mockDb[source].count.mockResolvedValue(2);
      const response = await deleteReference(request, params);
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: { code: "REFERENCE_IN_USE" } });
      expect(mockDb.referenceOption.delete).not.toHaveBeenCalled();
      expect(mockDb.auditLog.create).not.toHaveBeenCalled();
    },
  );

  it("protects the default organization code even with zero stakeholders", async () => {
    expect(isProtectedReferenceOption("organization_type", "organization")).toBe(true);
    expect(isProtectedReferenceOption("organization_type", "HOSPITAL")).toBe(false);
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    mockDb.referenceOption.findUnique.mockResolvedValue({
      category: "organization_type", code: "organization", label: "Organisasi (umum)",
    });
    const response = await deleteReference(request, params);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "REFERENCE_DEFAULT_PROTECTED" } });
    expect(mockDb.stakeholder.count).not.toHaveBeenCalled();
    expect(mockDb.referenceOption.delete).not.toHaveBeenCalled();
  });

  it("allows deletion of a new Pembina with no stakeholder or label relationships", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    mockDb.referenceOption.findUnique.mockResolvedValue({
      id: "ref-001", category: "sector_supervisor", code: "ID_TEST", label: "Pembina QA",
    });
    const response = await deleteReference(request, params);
    expect(response.status).toBe(200);
    expect(mockDb.stakeholder.count).toHaveBeenCalledWith({ where: { sectorSupervisorOptionId: "ref-001" } });
    expect(mockDb.referenceOption.count).toHaveBeenCalledWith({ where: { supervisorOptionId: "ref-001" } });
    expect(mockDb.referenceOption.delete).toHaveBeenCalledWith({ where: { id: "ref-001" } });
    expect(mockDb.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("maps a reference FK conflict to a safe 409", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    mockDb.referenceOption.delete.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("linked", { code: "P2003", clientVersion: "test" }));
    const response = await deleteReference(request, params);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "REFERENCE_IN_USE" } });
    expect(mockDb.auditLog.create).not.toHaveBeenCalled();
  });

  it("blocks deletion of a Pembina still linked to Labeling CTIS", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    mockDb.referenceOption.findUnique.mockResolvedValue({
      id: "ref-001", category: "sector_supervisor", code: "D34", label: "Pembina",
    });
    mockDb.referenceOption.count.mockResolvedValue(1);
    const response = await deleteReference(request, params);
    expect(response.status).toBe(409);
    expect(mockDb.referenceOption.count).toHaveBeenCalledWith({ where: { supervisorOptionId: "ref-001" } });
    expect(mockDb.referenceOption.delete).not.toHaveBeenCalled();
  });

  it("blocks deletion of a CTIS label assigned to a stakeholder", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    mockDb.referenceOption.findUnique.mockResolvedValue({
      id: "ref-001", category: "ctis_label", code: "PENDIDIKAN", label: "Pendidikan",
    });
    mockDb.stakeholder.count.mockResolvedValue(1);
    const response = await deleteReference(request, params);
    expect(response.status).toBe(409);
    expect(mockDb.referenceOption.delete).not.toHaveBeenCalled();
  });

  it("returns 404 when the reference is absent", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    mockDb.$queryRaw.mockResolvedValue([]);
    const response = await deleteReference(request, params);
    expect(response.status).toBe(404);
    expect(mockDb.referenceOption.delete).not.toHaveBeenCalled();
  });

  it("rejects malformed identifiers before running a transaction", async () => {
    await expect(deleteReferenceOption("../../bad", actor.id)).rejects.toMatchObject({
      code: "INVALID_ID", status: 400,
    });
    expect(mockDb.$transaction).not.toHaveBeenCalled();
  });
});

describe("reference usage badges and labels", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockDb.referenceOption.findMany.mockResolvedValue([
      { id: "ref-001", category: "organization_type", code: "organization",
        label: "Organisasi (umum)", sortOrder: 0, isActive: true },
      { id: "ref-002", category: "organization_type", code: "GOVERNMENT",
        label: "Instansi Pemerintah", sortOrder: 10, isActive: true },
    ]);
    mockDb.stakeholder.groupBy.mockResolvedValue([
      { stakeholderType: "GOVERNMENT", _count: { _all: 3 } },
    ]);
  });

  it("shows distinct stakeholder and CTIS-label counts, including unused Pembina", async () => {
    mockDb.referenceOption.findMany.mockResolvedValue([
      { id: "ref-1", code: "D34", label: "Pembina 1", _count: { stakeholderSupervisors: 0, supervisedLabels: 5 } },
      { id: "ref-2", code: "ID_TEST", label: "Pembina QA", _count: { stakeholderSupervisors: 0, supervisedLabels: 0 } },
    ]);
    const rows = await listReferenceOptionsAdmin("sector_supervisor");
    expect(rows[0]).toMatchObject({ usageCount: 5, supervisorUsage: { stakeholderSupervisors: 0, supervisedLabels: 5 } });
    expect(rows[1]).toMatchObject({ usageCount: 0, supervisorUsage: { stakeholderSupervisors: 0, supervisedLabels: 0 } });
    expect(mockDb.referenceOption.findMany).toHaveBeenCalledTimes(1);
    expect(mockDb.referenceOption.count).not.toHaveBeenCalled();
    expect(mockDb.stakeholder.count).not.toHaveBeenCalled();
  });

  it("shows usage counts without N+1 queries and guards the legacy default", async () => {
    const options = await listReferenceOptionsAdmin("organization_type");
    expect(options.map((row) => ({
      code: row.code, used: row.usageCount, protected: row.isProtected,
    }))).toEqual([
      { code: "organization", used: 0, protected: true },
      { code: "GOVERNMENT", used: 3, protected: false },
    ]);
    expect(mockDb.stakeholder.groupBy).toHaveBeenCalledTimes(1);
    expect(mockDb.stakeholder.groupBy).toHaveBeenCalledWith({
      by: ["stakeholderType"],
      where: { stakeholderType: { in: ["organization", "GOVERNMENT"] } },
      _count: { _all: true },
    });
  });

  it.each(scenarios)(
    "counts $category use in a single groupBy query",
    async ({ category, code, source }) => {
      mockDb.referenceOption.findMany.mockResolvedValue([{
        id: "ref-001", category, code, label: "Contoh", isActive: true, sortOrder: 0,
      }]);
      const groupKey: Record<ReferenceCategory, string> = {
        organization_type: "stakeholderType",
        ownership_type: "ownershipOptionId",
        industry_subsector: "subsectorOptionId",
        sector_supervisor: "sectorSupervisorOptionId",
        ctis_label: "ctisLabelOptionId",
        activity_type: "activityType",
        vm_environment: "environment",
        vm_operating_system: "operatingSystem",
        vm_hypervisor: "hypervisor",
      };
      mockDb[source].groupBy.mockResolvedValue([
        { [groupKey[category]]: code, _count: { _all: 1 } },
      ]);
      const result = await listReferenceOptionsAdmin(category);
      expect(result[0].usageCount).toBe(1);
      expect(mockDb[source].groupBy).toHaveBeenCalledTimes(1);
    },
  );
});
