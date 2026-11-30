import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  referenceOption: { findMany: vi.fn() },
  stakeholder: { groupBy: vi.fn() },
  ctisActivity: { groupBy: vi.fn() },
  vmAsset: { groupBy: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));

import {
  listActiveReferenceOptions,
  listReferenceOptionsAdmin,
} from "@/modules/admin/reference-options";
import { referenceCategories } from "@/modules/reference/catalog";

const alphabeticalOrder = [{ label: "asc" }, { code: "asc" }];

describe("automatic A-Z reference choice ordering", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.referenceOption.findMany.mockResolvedValue([]);
  });

  it.each(referenceCategories)(
    "sorts $label dropdown choices by visible name, not legacy sortOrder",
    async ({ code }) => {
      await listActiveReferenceOptions(code, code === "industry_subsector" ? "sector-test" : undefined);
      expect(db.referenceOption.findMany).toHaveBeenCalledWith({
        where: {
          category: code,
          isActive: true,
          ...(code === "industry_subsector" ? { sectorId: "sector-test" } : {}),
          ...(code === "organization_type" ? { code: { not: "organization" } } : {}),
        },
        select: {
          code: true, label: true, badgeTone: true,
          ...(code === "sector_supervisor" || code === "ctis_label" ? {
            id: true, isActive: true,
            supervisorOption: { select: { code: true } },
          } : {}),
        },
        orderBy: alphabeticalOrder,
        take: 500,
      });
    },
  );

  it.each(referenceCategories)(
    "sorts $label admin records by visible name, not legacy sortOrder",
    async ({ code }) => {
      await listReferenceOptionsAdmin(code);
      expect(db.referenceOption.findMany).toHaveBeenCalledWith({
        where: { category: code },
        select: {
          id: true, category: true, code: true, label: true,
          description: true, sectorId: true, sortOrder: true, isActive: true, importAlias: true, badgeTone: true,
          ...(code === "ctis_label" ? {
            supervisorOptionId: true,
            supervisorOption: { select: { label: true } },
          } : {}),
          ...(code === "sector_supervisor" ? {
            _count: { select: { stakeholderSupervisors: true, supervisedLabels: true } },
          } : {}),
        },
        orderBy: alphabeticalOrder,
        take: 500,
      });
    },
  );

  it("removes manual ordering UI without removing search, filters or delete", () => {
    const source = readFileSync(
      resolve("src/components/admin/reference-management.tsx"), "utf8",
    );
    expect(source).not.toContain("sortOrder");
    expect(source).not.toContain("sort_order");
    expect(source).not.toContain("Urutan");
    expect(source).not.toContain('value: "order"');
    expect(source).toContain('value: "label"');
    expect(source).toContain("search={search}");
    expect(source).toContain("filters={adminStatusFilters}");
    expect(source).toContain("<AdminTableToolbar");
    expect(source).toContain('onClick={() => void remove(row)}');
    expect(source).toContain("Nama (A–Z)");
    expect(source).not.toContain('<th scope="col">Kode</th>');
    expect(source).not.toContain('required value={code}');
    expect(source).toContain('colSpan={category === "industry_subsector" ? 6 : 5}');
  });
});
