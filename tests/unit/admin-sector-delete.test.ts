import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const db = vi.hoisted(() => ({
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
  sector: { findUnique: vi.fn(), delete: vi.fn() },
  stakeholder: { count: vi.fn() },
  referenceOption: { count: vi.fn() },
  auditLog: { create: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));

import { requireServerPermission } from "@/modules/auth/authorization";
import { deleteSectorAdmin } from "@/modules/admin/sectors";
import { DELETE as deleteSectorRoute } from "@/app/api/v1/admin/sectors/[id]/route";

const actor = {
  id: "qa-admin", email: "admin@example.invalid", fullName: "QA Administrator",
  permissions: new Set<string>(),
};
const request = new Request("http://localhost/api/v1/admin/sectors/sector-001", { method: "DELETE" });
const params = { params: Promise.resolve({ id: "sector-001" }) };

describe("audited deletion of unassigned sectors", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation(async (callback: (client: typeof db) => Promise<unknown>) => callback(db));
    db.$queryRaw.mockResolvedValue([{ id: "sector-001" }]);
    db.sector.findUnique.mockResolvedValue({ code: "QA_TEST_001", name: "Sector QA" });
    db.stakeholder.count.mockResolvedValue(0);
    db.referenceOption.count.mockResolvedValue(0);
    db.sector.delete.mockResolvedValue({ id: "sector-001" });
    db.auditLog.create.mockResolvedValue({ id: "log-001" });
  });

  it("rejects anonymous users before touching the database", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const response = await deleteSectorRoute(request, params);
    expect(response.status).toBe(401);
    expect(requireServerPermission).toHaveBeenCalledWith("administration:manage-master-data");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects users without Master Data permission with HTTP 403", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const response = await deleteSectorRoute(request, params);
    expect(response.status).toBe(403);
    expect(db.sector.delete).not.toHaveBeenCalled();
  });

  it("permanently removes an unlinked sector in one transaction and writes audit history", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await deleteSectorRoute(request, params);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: "sector-001" } });
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
    expect(db.stakeholder.count).toHaveBeenCalledWith({ where: { sectorId: "sector-001" } });
    expect(db.referenceOption.count).toHaveBeenCalledWith({ where: { sectorId: "sector-001" } });
    expect(db.sector.delete).toHaveBeenCalledWith({ where: { id: "sector-001" } });
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "qa-admin", action: "administration.sector.deleted",
        entityType: "sector", entityId: "sector-001",
        details: { code: "QA_TEST_001", name: "Sector QA", stakeholder_count: 0 },
      }),
    });
    expect(db.$queryRaw.mock.invocationCallOrder[0])
      .toBeLessThan(db.stakeholder.count.mock.invocationCallOrder[0]);
    expect(db.stakeholder.count.mock.invocationCallOrder[0])
      .toBeLessThan(db.sector.delete.mock.invocationCallOrder[0]);
  });

  it("returns 409 and never deletes a sector that is used by stakeholders", async () => {
    db.stakeholder.count.mockResolvedValue(1);
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await deleteSectorRoute(request, params);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "SECTOR_IN_USE" } });
    expect(db.sector.delete).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("returns a clear conflict when only subsectors reference the sector", async () => {
    db.referenceOption.count.mockResolvedValue(2);
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await deleteSectorRoute(request, params);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "SECTOR_SUBSECTOR_IN_USE" } });
    expect(db.sector.delete).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("maps an FK constraint refusal to a conflict rather than a generic 500", async () => {
    db.sector.delete.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("linked", { code: "P2003", clientVersion: "test" }));
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await deleteSectorRoute(request, params);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "SECTOR_IN_USE" } });
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("returns 404 for a sector that no longer exists", async () => {
    db.$queryRaw.mockResolvedValue([]);
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await deleteSectorRoute(request, params);
    expect(response.status).toBe(404);
    expect(db.stakeholder.count).not.toHaveBeenCalled();
    expect(db.sector.delete).not.toHaveBeenCalled();
  });

  it("rejects malformed identifiers before opening a transaction", async () => {
    await expect(deleteSectorAdmin("../../etc/passwd", actor.id)).rejects.toMatchObject({
      code: "INVALID_ID", status: 400,
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
