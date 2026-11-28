import { describe, expect, it } from "vitest";

import {
  buildDashboardPeriodAchievement,
  groupDashboardYearClassifications,
} from "@/modules/dashboard/year-composition";

// The distribution below mirrors the shape of a historical annual recap.
// Counts are test fixtures, not values shown in the application.
const sample2023: Array<[string, number]> = [
  ["KEUANGAN", 32],
  ["KL_PUSAT", 20],
  ["PEMDA", 5],
  ["UKER_BSSN", 4],
  ["TRANSPORTASI", 3],
  ["TIK", 2],
  ["PERTAHANAN", 2],
  ["PENDIDIKAN", 1],
  ["INDUSTRI", 1],
  ["ESDM", 1],
];
const raw = [
  ...sample2023.map(([ctisLabelCode, count]) => ({
    implementedAt: new Date("2023-09-17T00:00:00.000Z"),
    sectorId: "SKT-GOV",
    ctisLabelCode, status: "active", count,
  })),
  { implementedAt: new Date("2022-01-01T00:00:00.000Z"),
    sectorId: "SKT-ICT", ctisLabelCode: "TIK", status: "active", count: 9 },
  { implementedAt: new Date("2024-05-05T00:00:00.000Z"),
    sectorId: "SKT-ICT", ctisLabelCode: "TIK", status: "queued", count: 4 },
  { implementedAt: null, sectorId: "SKT-GOV", ctisLabelCode: null,
    status: "active", count: 7 },
];
const grouped = groupDashboardYearClassifications(raw);
const inputs = {
  bySector: grouped.by_sector,
  byLabel: grouped.by_ctis_label,
  sectors: [
    { sector_id: "SKT-GOV", sector_name: "Administrasi Pemerintahan" },
    { sector_id: "SKT-ICT", sector_name: "Teknologi Informasi dan Komunikasi" },
  ],
  selectedStatuses: new Set(["active", "queued"]),
  showUnassigned: false,
  showZero: false,
};

describe("Dashboard Capaian YYYY — horizontal annual category recap", () => {
  it("matches the reference layout math: total 71 and descending horizontal category values for 2023", () => {
    const actual = buildDashboardPeriodAchievement({
      ...inputs, mode: "ctis", yearFrom: 2023, yearTo: 2023,
    });
    expect(actual.total).toBe(71);
    expect(actual.categories.map((row) => [row.name, row.count])).toEqual([
      ["Keuangan", 32],
      ["K/L Pusat", 20],
      ["Pemerintah Daerah", 5],
      ["Internal Uker BSSN", 4],
      ["Transportasi", 3],
      ["Pertahanan", 2],
      ["TIK", 2],
      ["ESDM", 1],
      ["Industri", 1],
      ["Pendidikan", 1],
    ]);
    expect(actual.categories.reduce((sum, row) => sum + row.count, 0)).toBe(71);
    expect(actual.withoutYearCount).toBe(7);
  });

  it("supports cumulative recap through the chosen year without inventing dates", () => {
    const cumulative = buildDashboardPeriodAchievement({
      ...inputs, mode: "ctis", yearFrom: 2022, yearTo: 2023,
    });
    expect(cumulative.total).toBe(80);
    expect(cumulative.categories.find((row) => row.code === "TIK")?.count).toBe(11);

    const annual2024 = buildDashboardPeriodAchievement({
      ...inputs, mode: "ctis", yearFrom: 2024, yearTo: 2024,
    });
    expect(annual2024.total).toBe(4);
    expect(annual2024.categories).toEqual([{ code: "TIK", name: "TIK", count: 4 }]);
    expect(annual2024.withoutYearCount).toBe(7);
  });

  it("uses actual sector IIV instead of inferring it from a CTIS label", () => {
    const actual = buildDashboardPeriodAchievement({
      ...inputs, mode: "iiv", yearFrom: 2023, yearTo: 2023,
    });
    expect(actual.total).toBe(71);
    expect(actual.categories).toEqual([{
      code: "SKT-GOV", name: "Administrasi Pemerintahan", count: 71,
    }]);
  });

  it("does not hide unclassified stakeholders from the year KPI total", () => {
    const extra = groupDashboardYearClassifications([
      ...raw, { implementedAt: new Date("2023-01-01T00:00:00.000Z"),
        sectorId: null, ctisLabelCode: null, status: "active", count: 2 },
    ]);
    const hidden = buildDashboardPeriodAchievement({
      ...inputs, mode: "ctis", byLabel: extra.by_ctis_label,
      yearFrom: 2023, yearTo: 2023, showUnassigned: false,
    });
    expect(hidden.total).toBe(73);
    expect(hidden.unclassifiedCount).toBe(2);
    expect(hidden.categories.reduce((sum, row) => sum + row.count, 0)).toBe(71);
    const shown = buildDashboardPeriodAchievement({
      ...inputs, mode: "ctis", byLabel: extra.by_ctis_label,
      yearFrom: 2023, yearTo: 2023, showUnassigned: true,
    });
    expect(shown.categories.find((row) => row.code === null)?.count).toBe(2);
    expect(shown.categories.reduce((sum, row) => sum + row.count, 0)).toBe(73);
  });

  it("follows the status checkbox and zero-value setting", () => {
    const onlyQueued = buildDashboardPeriodAchievement({
      ...inputs, mode: "ctis", yearFrom: 2023, yearTo: 2023,
      selectedStatuses: new Set(["queued"]),
    });
    expect(onlyQueued.total).toBe(0);
    expect(onlyQueued.categories).toEqual([]);
    const zeros = buildDashboardPeriodAchievement({
      ...inputs, mode: "ctis", yearFrom: 2023, yearTo: 2023,
      showZero: true,
    });
    expect(zeros.categories).toHaveLength(13);
    expect(zeros.categories.find((row) => row.code === "LAINNYA")?.count).toBe(0);
  });
});
