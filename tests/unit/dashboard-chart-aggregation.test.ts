import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { getDashboardSummary, type DashboardFilters } from "@/modules/dashboard/summary";

const bySector = [
  { sectorId: "sector-qa", _count: { _all: 3 } },
];
const byStatus = [
  { status: "active", _count: { _all: 2 } },
  { status: "queued", _count: { _all: 1 } },
];
const bySectorStatus = [
  { sectorId: "sector-qa", status: "active", _count: { _all: 2 } },
  { sectorId: "sector-qa", status: "queued", _count: { _all: 1 } },
];
const byLabelStatus = [
  { ctisLabelCode: "KL_PUSAT", status: "active", _count: { _all: 1 } },
  { ctisLabelCode: "TIK", status: "active", _count: { _all: 1 } },
  { ctisLabelCode: null, status: "queued", _count: { _all: 1 } },
];
const byDateStatus = [
  { implementedAt: new Date("2023-01-01T00:00:00.000Z"), status: "active", _count: { _all: 1 } },
  { implementedAt: new Date("2023-10-06T00:00:00.000Z"), status: "active", _count: { _all: 1 } },
  { implementedAt: null, status: "queued", _count: { _all: 1 } },
];
const byDateSectorLabelStatus = [
  { implementedAt: new Date("2023-01-01T00:00:00.000Z"), sectorId: "sector-qa",
    ctisLabelCode: "KL_PUSAT", status: "active", _count: { _all: 1 } },
  { implementedAt: new Date("2023-10-06T00:00:00.000Z"), sectorId: "sector-qa",
    ctisLabelCode: "TIK", status: "active", _count: { _all: 1 } },
  { implementedAt: null, sectorId: "sector-qa", ctisLabelCode: null,
    status: "queued", _count: { _all: 1 } },
];

function mockDashboardClient() {
  const groupByCalls: Array<{ by: string[]; where: Record<string, unknown> }> = [];
  const client = {
    stakeholder: {
      count: async () => 3,
      groupBy: async (arg: { by: string[]; where: Record<string, unknown> }) => {
        groupByCalls.push(arg);
        switch (arg.by.join(",")) {
          case "sectorId": return bySector;
          case "status": return byStatus;
          case "sectorId,status": return bySectorStatus;
          case "ctisLabelCode,status": return byLabelStatus;
          case "implementedAt,status": return byDateStatus;
          case "implementedAt,sectorId,ctisLabelCode,status": return byDateSectorLabelStatus;
          default: throw new Error("Unexpected groupBy " + arg.by.join(","));
        }
      },
      aggregate: async () => ({ _max: { updatedAt: new Date("2026-11-28T00:00:00Z") } }),
    },
    sector: { findMany: async () => [{ id: "sector-qa", code: "SKT001", name: "Administrasi Pemerintahan" }] },
    workflowDefinition: { findMany: async () => [] },
    referenceOption: { findMany: async () => [
      { code: "KL_PUSAT", label: "K/L Pusat" },
      { code: "TIK", label: "TIK" },
      { code: "ID_CUSTOM", label: "Kategori Dinamis" },
    ] },
    $transaction: async (operations: Array<Promise<unknown>>) => Promise.all(operations),
  };
  return { client: client as unknown as PrismaClient, groupByCalls };
}

const filters: DashboardFilters = {
  sectorId: "sector-qa", sectorUnassigned: false,
  stakeholderId: null, stakeholderStatus: null,
  stageId: null, workflowVersionId: null,
};

describe("Dashboard live chart aggregates", () => {
  it("reconciles all labels and implementation years with the same filtered total", async () => {
    const { client, groupByCalls } = mockDashboardClient();
    const result = await getDashboardSummary(filters, client);
    const stakeholders = result.stakeholders;
    expect(stakeholders).not.toBeNull();
    expect(stakeholders?.total).toBe(3);
    expect(stakeholders?.by_sector.map(({ count }) => count)).toContain(3);
    expect(stakeholders?.by_ctis_label.find(({ label_code }) => label_code === "KL_PUSAT")?.count).toBe(1);
    expect(stakeholders?.by_ctis_label.find(({ label_code }) => label_code === null)?.count).toBe(1);
    expect(stakeholders?.by_ctis_label.find(({ label_code }) => label_code === "ID_CUSTOM")).toMatchObject({ label_name: "Kategori Dinamis", count: 0 });
    expect(stakeholders?.by_ctis_label.reduce((sum, row) => sum + row.count, 0)).toBe(3);
    expect(stakeholders?.by_implementation_year).toEqual([
      { year: 2023, count: 2, by_status: [{ status: "active", count: 2 }] },
      { year: null, count: 1, by_status: [{ status: "queued", count: 1 }] },
    ]);
    expect(stakeholders?.by_implementation_year.reduce((sum, row) => sum + row.count, 0)).toBe(3);
    expect(stakeholders?.by_implementation_year_sector).toEqual([
      { year: 2023, category_code: "sector-qa", status: "active", count: 2 },
      { year: null, category_code: "sector-qa", status: "queued", count: 1 },
    ]);
    expect(stakeholders?.by_implementation_year_ctis_label).toEqual([
      { year: 2023, category_code: "KL_PUSAT", status: "active", count: 1 },
      { year: 2023, category_code: "TIK", status: "active", count: 1 },
      { year: null, category_code: null, status: "queued", count: 1 },
    ]);
    expect(stakeholders?.by_implementation_year_sector.reduce((sum, row) => sum + row.count, 0)).toBe(3);
    expect(stakeholders?.by_implementation_year_ctis_label.reduce((sum, row) => sum + row.count, 0)).toBe(3);
    expect(result.unavailable_metrics).not.toContain("Tahun implementasi");
    expect(groupByCalls).toHaveLength(6);
    for (const call of groupByCalls) {
      expect(call.where).toMatchObject({ archivedAt: null, sectorId: "sector-qa" });
    }
  });
});
