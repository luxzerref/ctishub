import { describe, expect, it } from "vitest";
import {
  selectedDashboardStatusCount,
  visibleDashboardStatusItems,
} from "@/modules/dashboard/presentation";

const counts = new Map<string, number>([
  ["active", 98], ["in_progress", 22], ["queued", 14],
  ["interested", 4], ["expired", 0],
]);
const candidates = [
  { status: "active", label: "Aktif" },
  { status: "in_progress", label: "Proses" },
  { status: "queued", label: "Antrian" },
  { status: "interested", label: "Minat" },
  { status: "expired", label: "Kedaluwarsa" },
];

describe("Dashboard Progress multi-status display selection", () => {
  it("shows only the default operational statuses", () => {
    const selected = new Set(["active", "in_progress", "queued"]);
    expect(visibleDashboardStatusItems(candidates, selected, counts, false)
      .map(({ status }) => status)).toEqual(["active", "in_progress", "queued"]);
    expect(selectedDashboardStatusCount(counts, [...selected])).toBe(134);
  });

  it("allows switching to interested and expired while respecting zero visibility", () => {
    const selected = new Set(["interested", "expired"]);
    expect(visibleDashboardStatusItems(candidates, selected, counts, false)
      .map(({ status }) => status)).toEqual(["interested"]);
    expect(visibleDashboardStatusItems(candidates, selected, counts, true)
      .map(({ status }) => status)).toEqual(["interested", "expired"]);
  });

  it("allows an empty selection without mutating source aggregates", () => {
    expect(visibleDashboardStatusItems(candidates, new Set(), counts, false)).toEqual([]);
    expect(selectedDashboardStatusCount(counts, [])).toBe(0);
    expect(counts.get("active")).toBe(98);
    expect([...counts.values()].reduce((a, b) => a + b, 0)).toBe(138);
  });

  it("never invents a status when a selected code is absent from the response", () => {
    expect(selectedDashboardStatusCount(counts, ["unsupported"])).toBe(0);
    expect(visibleDashboardStatusItems(candidates, new Set(["unsupported"]), counts, true)).toEqual([]);
  });
});
