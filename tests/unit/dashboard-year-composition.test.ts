import { describe, expect, it } from "vitest";

import {
  buildDashboardYearComposition,
  groupDashboardYearClassifications,
} from "@/modules/dashboard/year-composition";

const raw = [
  // Year-only input (Jan 1 storage) and exact day within same year.
  { implementedAt: new Date("2023-01-01T00:00:00.000Z"), sectorId: "iiv-gov",
    ctisLabelCode: "PENDIDIKAN", status: "active", count: 2 },
  { implementedAt: new Date("2023-06-15T00:00:00.000Z"), sectorId: "iiv-gov",
    ctisLabelCode: "KL_PUSAT", status: "queued", count: 1 },
  { implementedAt: new Date("2024-02-15T00:00:00.000Z"), sectorId: "iiv-ict",
    ctisLabelCode: "TIK", status: "active", count: 3 },
  { implementedAt: new Date("2024-11-20T00:00:00.000Z"), sectorId: null,
    ctisLabelCode: "PENDIDIKAN", status: "active", count: 1 },
  { implementedAt: null, sectorId: "iiv-gov",
    ctisLabelCode: null, status: "active", count: 1 },
  { implementedAt: null, sectorId: null,
    ctisLabelCode: "LAINNYA", status: "queued", count: 2 },
];

const sectors = [
  { sector_id: "iiv-gov", sector_name: "Administrasi Pemerintahan" },
  { sector_id: "iiv-ict", sector_name: "Teknologi Informasi dan Komunikasi" },
  { sector_id: null, sector_name: "Belum ditetapkan" },
];

describe("Dashboard implementation year comparison — IIV and Labeling CTIS", () => {
  const aggregated = groupDashboardYearClassifications(raw);
  const base = {
    bySector: aggregated.by_sector,
    byLabel: aggregated.by_ctis_label,
    sectors,
    selectedStatuses: new Set(["active", "queued"]),
    showZero: false,
    showUnassigned: true,
  };

  it("creates both distributions from the same six grouped records", () => {
    expect(aggregated.by_sector.reduce((sum, row) => sum + row.count, 0)).toBe(10);
    expect(aggregated.by_ctis_label.reduce((sum, row) => sum + row.count, 0)).toBe(10);
    expect(aggregated.by_sector).toContainEqual({
      year: 2023, category_code: "iiv-gov", status: "active", count: 2,
    });
    expect(aggregated.by_ctis_label).toContainEqual({
      year: 2023, category_code: "PENDIDIKAN", status: "active", count: 2,
    });
    expect(aggregated.by_ctis_label).toContainEqual({
      year: 2024, category_code: "PENDIDIKAN", status: "active", count: 1,
    });
    expect(aggregated.by_sector.some((row) => row.year === null)).toBe(true);
  });

  it("shows year-by-sector stacks without using the CTIS label as a sector", () => {
    const result = buildDashboardYearComposition({ mode: "iiv", ...base });
    expect(result.years.map(({ year, total }) => [year, total]))
      .toEqual([[2023, 3], [2024, 4]]);
    expect(result.years[0].segments).toEqual([{
      code: "iiv-gov", name: "Administrasi Pemerintahan", count: 3,
    }]);
    expect(result.years[1].segments.find((row) => row.code === "iiv-ict")?.count).toBe(3);
    expect(result.years[1].segments.find((row) => row.code === null)?.count).toBe(1);
    expect(result.missingYearCount).toBe(3);
    expect(result.countedInYears).toBe(7);
  });

  it("switches to label composition, including label-only stakeholder with null Pembina", () => {
    const result = buildDashboardYearComposition({ mode: "ctis", ...base });
    expect(result.years.map(({ year, total }) => [year, total]))
      .toEqual([[2023, 3], [2024, 4]]);
    expect(result.years[0].segments.find((row) => row.code === "PENDIDIKAN")?.count).toBe(2);
    expect(result.years[1].segments.find((row) => row.code === "PENDIDIKAN")?.count).toBe(1);
    expect(result.years[1].segments.find((row) => row.code === "TIK")?.count).toBe(3);
    expect(result.missingYearCount).toBe(3);
  });

  it("keeps only selected statuses and does not assign a year to missing dates", () => {
    const result = buildDashboardYearComposition({
      mode: "ctis", ...base, selectedStatuses: new Set(["queued"]),
    });
    expect(result.years).toEqual([{
      year: 2023, total: 1, segments: [{
        code: "KL_PUSAT", name: "K/L Pusat", count: 1,
      }],
    }]);
    expect(result.missingYearCount).toBe(2);
    expect(result.years.every(({ year }) => year !== null)).toBe(true);
  });

  it("hides unassigned categories without changing missing-year totals", () => {
    const result = buildDashboardYearComposition({
      mode: "iiv", ...base, showUnassigned: false,
    });
    expect(result.years.map(({ total }) => total)).toEqual([3, 3]);
    expect(result.categories.some((row) => row.code === null)).toBe(false);
    expect(result.countedInYears).toBe(6);
    expect(result.missingYearCount).toBe(3);
  });

  it("does not fabricate empty years and shows zero-count categories only on request", () => {
    const withZeros = buildDashboardYearComposition({
      mode: "ctis", ...base, showZero: true,
      selectedStatuses: new Set(["active"]),
    });
    expect(withZeros.years.map((year) => year.year)).toEqual([2023, 2024]);
    expect(withZeros.categories.find((row) => row.code === "INTERNASIONAL")?.count).toBe(0);
    const none = buildDashboardYearComposition({
      mode: "ctis", ...base, selectedStatuses: new Set(), showZero: false,
    });
    expect(none.years).toEqual([]);
    expect(none.categories).toEqual([]);
    expect(none.missingYearCount).toBe(0);
  });
});
