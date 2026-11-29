import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
  sector: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  stakeholder: { updateMany: vi.fn(), count: vi.fn() },
  ctisActivity: { updateMany: vi.fn() },
  vmAsset: { updateMany: vi.fn() },
  referenceOption: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { parseSectorUpdate, updateSectorAdmin } from "@/modules/admin/sectors";
import {
  parseReferenceUpdate, updateReferenceOption,
} from "@/modules/admin/reference-options";
import { isProtectedReferenceOption } from "@/modules/reference/catalog";

const categoryTests = [
  { category: "organization_type", old: "HOSPITAL", model: "stakeholder", field: "stakeholderType" },
  { category: "activity_type", old: "BIMTEK", model: "ctisActivity", field: "activityType" },
  { category: "vm_environment", old: "STAGING", model: "vmAsset", field: "environment" },
  { category: "vm_operating_system", old: "LINUX", model: "vmAsset", field: "operatingSystem" },
  { category: "vm_hypervisor", old: "VMWARE", model: "vmAsset", field: "hypervisor" },
] as const;

describe("safe edit of technical codes, not deletion", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation(async (fn: (tx: typeof db) => Promise<unknown>) => fn(db));
    db.$queryRaw.mockResolvedValue([{ id: "record-1" }]);
    db.sector.findUnique.mockImplementation(async (params: { where: { id?: string } }) =>
      params.where.id
        ? { id: "sector-1", code: "SKT001", name: "Sektor Pemerintah", isActive: true }
        : null,
    );
    db.sector.findFirst.mockResolvedValue(null);
    db.sector.update.mockResolvedValue({ id: "sector-1" });
    db.referenceOption.findUnique.mockImplementation(async (params: {
      where: { id?: string };
    }) => params.where.id
      ? {
          category: "activity_type", code: "BIMTEK", label: "Bimbingan Teknis",
          sortOrder: 10, isActive: true,
        }
      : null);
    db.referenceOption.findFirst.mockResolvedValue(null);
    db.referenceOption.update.mockResolvedValue({ id: "record-1" });
    db.stakeholder.updateMany.mockResolvedValue({ count: 3 });
    db.ctisActivity.updateMany.mockResolvedValue({ count: 3 });
    db.vmAsset.updateMany.mockResolvedValue({ count: 3 });
    db.auditLog.create.mockResolvedValue({ id: "audit-1" });
  });

  it("normalizes valid codes and rejects malformed codes", () => {
    expect(parseSectorUpdate({ code: "skt004", expected_code: "SKT003", confirm_code_change: true }))
      .toMatchObject({ code: "SKT004", expected_code: "SKT003", confirm_code_change: true });
    expect(parseReferenceUpdate({ code: "qa_type", expected_code: "OLD", confirm_code_change: true }))
      .toMatchObject({ code: "QA_TYPE", expected_code: "OLD", confirm_code_change: true });
    expect(() => parseSectorUpdate({ code: "x" })).toThrow("INVALID_SECTOR_CODE");
    expect(() => parseReferenceUpdate({ code: "BAD SPACE" })).toThrow("INVALID_REFERENCE_CODE");
    expect(() => parseReferenceUpdate({ confirm_code_change: "yes" })).toThrow("INVALID_FIELD");
  });

  it("changes a used sector code while preserving the stable sector ID and stakeholder relations", async () => {
    const id = await updateSectorAdmin("sector-1", {
      code: "SKT011", expected_code: "SKT001", confirm_code_change: true,
      name: "Administrasi Pemerintahan",
    }, "admin-1");
    expect(id).toBe("sector-1");
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
    expect(db.sector.update).toHaveBeenCalledWith({
      where: { id: "sector-1" },
      data: expect.objectContaining({ code: "SKT011", name: "Administrasi Pemerintahan" }),
      select: { id: true },
    });
    expect(db.stakeholder.updateMany).not.toHaveBeenCalled();
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "admin-1", action: "administration.sector.code_changed",
        details: expect.objectContaining({
          before: expect.objectContaining({ code: "SKT001" }),
          after: expect.objectContaining({ code: "SKT011" }),
        }),
      }),
    });
  });

  it("rejects stale, unconfirmed, and duplicate sector renames", async () => {
    await expect(updateSectorAdmin("sector-1", {
      code: "SKT011", expected_code: "SKT999", confirm_code_change: true,
    }, "admin-1")).rejects.toMatchObject({ code: "SECTOR_CODE_CHANGED", status: 409 });
    await expect(updateSectorAdmin("sector-1", {
      code: "SKT011", expected_code: "SKT001",
    }, "admin-1")).rejects.toMatchObject({ code: "CODE_CHANGE_CONFIRMATION_REQUIRED" });
    db.sector.findUnique.mockImplementation(async (params: { where: { id?: string } }) =>
      params.where.id ? { id: "sector-1", code: "SKT001", name: "Old", isActive: true }
        : { id: "another-sector", code: "SKT011" },
    );
    await expect(updateSectorAdmin("sector-1", {
      code: "SKT011", expected_code: "SKT001", confirm_code_change: true,
    }, "admin-1")).rejects.toMatchObject({ code: "SECTOR_CODE_EXISTS", status: 409 });
    expect(db.sector.update).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it.each(categoryTests)("migrates $category codes on all $model rows in one transaction", async (entry) => {
    db.referenceOption.findUnique.mockImplementation(async (params: { where: { id?: string } }) =>
      params.where.id
        ? {
            category: entry.category, code: entry.old, label: "Old display label",
            sortOrder: 10, isActive: true,
          }
        : null,
    );
    const newCode = "QA_RENAMED";
    const id = await updateReferenceOption("record-1", {
      code: newCode, expected_code: entry.old,
      confirm_code_change: true, label: "Corrected label",
    }, "admin-1");
    expect(id).toBe("record-1");
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
    expect(db[entry.model].updateMany).toHaveBeenCalledWith({
      where: { [entry.field]: entry.old },
      data: { [entry.field]: newCode, version: { increment: 1 } },
    });
    expect(db.referenceOption.update).toHaveBeenCalledWith({
      where: { id: "record-1" },
      data: expect.objectContaining({ code: newCode, label: "Corrected label" }),
    });
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "admin-1", action: "administration.reference.code_changed",
        details: expect.objectContaining({
          category: entry.category, migrated_records: 3,
          before: expect.objectContaining({ code: entry.old }),
          after: expect.objectContaining({ code: newCode }),
        }),
      }),
    });
    // The FK synchronization trigger resolves the NEW alias, so update the
    // catalog first inside the same transaction before rewriting aliases.
    expect(db.referenceOption.update.mock.invocationCallOrder[0])
      .toBeLessThan(db[entry.model].updateMany.mock.invocationCallOrder[0]);
  });

  it("does not rewrite operational records on a normal label/order change", async () => {
    await updateReferenceOption("record-1", { label: "Pelatihan", sort_order: 15 }, "admin-1");
    expect(db.referenceOption.update).toHaveBeenCalled();
    expect(db.stakeholder.updateMany).not.toHaveBeenCalled();
    expect(db.ctisActivity.updateMany).not.toHaveBeenCalled();
    expect(db.vmAsset.updateMany).not.toHaveBeenCalled();
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "administration.reference.updated" }),
    });
  });

  it("protects default organization and rejects stale and unconfirmed reference code edits", async () => {
    expect(isProtectedReferenceOption("organization_type", "organization")).toBe(true);
    db.referenceOption.findUnique.mockImplementation(async (params: { where: { id?: string } }) =>
      params.where.id
        ? { category: "organization_type", code: "organization", label: "Organisasi (umum)" }
        : null,
    );
    await expect(updateReferenceOption("record-1", {
      code: "GENERAL", expected_code: "organization", confirm_code_change: true,
    }, "admin-1")).rejects.toMatchObject({ code: "REFERENCE_DEFAULT_PROTECTED", status: 409 });

    db.referenceOption.findUnique.mockImplementation(async (params: { where: { id?: string } }) =>
      params.where.id
        ? { category: "organization_type", code: "HOSPITAL", label: "Rumah Sakit" }
        : null,
    );
    await expect(updateReferenceOption("record-1", {
      code: "HOSPITAL_NEW", expected_code: "STALE", confirm_code_change: true,
    }, "admin-1")).rejects.toMatchObject({ code: "REFERENCE_CODE_CHANGED", status: 409 });
    await expect(updateReferenceOption("record-1", {
      code: "HOSPITAL_NEW", expected_code: "HOSPITAL",
    }, "admin-1")).rejects.toMatchObject({ code: "CODE_CHANGE_CONFIRMATION_REQUIRED" });
    expect(db.stakeholder.updateMany).not.toHaveBeenCalled();
    expect(db.referenceOption.update).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("rejects codes that already exist in the same reference category", async () => {
    db.referenceOption.findUnique.mockImplementation(async (params: { where: { id?: string } }) =>
      params.where.id
        ? { category: "activity_type", code: "BIMTEK", label: "Bimtek" }
        : { id: "another-option" },
    );
    await expect(updateReferenceOption("record-1", {
      code: "DUPLICATE", expected_code: "BIMTEK", confirm_code_change: true,
    }, "admin-1")).rejects.toMatchObject({ code: "REFERENCE_CODE_EXISTS", status: 409 });
    expect(db.ctisActivity.updateMany).not.toHaveBeenCalled();
  });

  it("rejects a failed dependent-record update before audit/transaction completion", async () => {
    db.ctisActivity.updateMany.mockRejectedValue(new Error("database write failed"));
    await expect(updateReferenceOption("record-1", {
      code: "NEW_CODE", expected_code: "BIMTEK", confirm_code_change: true,
    }, "admin-1")).rejects.toThrow("database write failed");
    expect(db.referenceOption.update).toHaveBeenCalledTimes(1);
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });
});
