import { describe, expect, it } from "vitest";

import {
  groupDashboardCtisLabels,
  groupDashboardImplementationYears,
  selectedDashboardBreakdownRows,
} from "@/modules/dashboard/implementation-series";

const withLabels = [
  { ctisLabelCode: "KL_PUSAT", status: "active", count: 2 },
  { ctisLabelCode: "KL_PUSAT", status: "queued", count: 1 },
  { ctisLabelCode: "TIK", status: "active", count: 1 },
  { ctisLabelCode: null, status: "queued", count: 2 },
];

const withDates = [
  { implementedAt: new Date("2023-01-01T00:00:00Z"), status: "active", count: 2 },
  { implementedAt: new Date("2023-09-27T00:00:00Z"), status: "active", count: 1 },
  { implementedAt: new Date("2023-06-10T00:00:00Z"), status: "queued", count: 1 },
  { implementedAt: new Date("2024-05-12T00:00:00Z"), status: "active", count: 1 },
  { implementedAt: null, status: "queued", count: 1 },
];

describe("Dashboard CTIS labeling and year of implementation charts", () => {
  it("groups canonical labels without inferring a Pembina Sektor", () => {
    const chart = groupDashboardCtisLabels(withLabels);
    expect(chart.find((row) => row.label_code === "KL_PUSAT")).toEqual({
      label_code: "KL_PUSAT",
      label_name: "K/L Pusat",
      count: 3,
      by_status: [{ status: "active", count: 2 }, { status: "queued", count: 1 }],
    });
    expect(chart.find((row) => row.label_code === "TIK")?.count).toBe(1);
    expect(chart.find((row) => row.label_code === null)?.count).toBe(2);
    expect(chart.find((row) => row.label_code === "KEUANGAN")?.count).toBe(0);
    expect(chart.reduce((sum, row) => sum + row.count, 0)).toBe(6);
  });

  it("groups YYYY sentinel and exact date into one year with missing year distinct", () => {
    const chart = groupDashboardImplementationYears(withDates);
    expect(chart).toEqual([
      { year: 2023, count: 4, by_status: [
        { status: "active", count: 3 },
        { status: "queued", count: 1 },
      ] },
      { year: 2024, count: 1, by_status: [{ status: "active", count: 1 }] },
      { year: null, count: 1, by_status: [{ status: "queued", count: 1 }] },
    ]);
    expect(chart.reduce((sum, row) => sum + row.count, 0)).toBe(6);
  });

  it("applies selected statuses and the missing/zero toggles without changing raw totals", () => {
    const chart = groupDashboardCtisLabels(withLabels);
    const onlyQueued = new Set(["queued"]);
    const filtered = selectedDashboardBreakdownRows(chart, onlyQueued,
      { showUnassigned: false, showZero: false }, (row) => row.label_code === null);
    expect(filtered.map((row) => [row.label_code, row.selectedCount]))
      .toEqual([["KL_PUSAT", 1]]);
    const withMissing = selectedDashboardBreakdownRows(chart, onlyQueued,
      { showUnassigned: true, showZero: false }, (row) => row.label_code === null);
    expect(withMissing.map((row) => [row.label_code, row.selectedCount]))
      .toEqual([["KL_PUSAT", 1], [null, 2]]);
    expect(selectedDashboardBreakdownRows(chart, onlyQueued,
      { showUnassigned: false, showZero: true }, (row) => row.label_code === null))
      .toHaveLength(13);
    expect(chart.find((row) => row.label_code === "KL_PUSAT")?.count).toBe(3);
  });

  it("does not create invented years for a missing implementation date", () => {
    expect(groupDashboardImplementationYears([
      { implementedAt: null, status: "active", count: 3 },
    ])).toEqual([{ year: null, count: 3, by_status: [{ status: "active", count: 3 }] }]);
    expect(groupDashboardImplementationYears([])).toEqual([]);
  });
});
