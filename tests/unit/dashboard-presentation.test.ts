import { describe, expect, it } from "vitest";

import {
  isUnassignedDashboardSector,
  visibleDashboardSectorOptions,
  visibleDashboardSectors,
  visibleDashboardSectorStatusRows,
} from "@/modules/dashboard/presentation";

const sectors = [
  { sector_id: "a", sector_code: "SKT001", sector_name: "Administrasi Pemerintahan", count: 40 },
  { sector_id: "b", sector_code: "SKT004", sector_name: "Keuangan", count: 0 },
  { sector_id: null, sector_code: "UNASSIGNED", sector_name: "Belum ditetapkan", count: 3 },
  { sector_id: "c", sector_code: "SKT009", sector_name: " ", count: 0 },
];

const options = sectors.map(({ sector_id, sector_name }) => ({ sector_id, sector_name }));

describe("dashboard visual visibility (never changes API totals)", () => {
  it("defaults to sectors with positive counts and valid assigned names", () => {
    expect(visibleDashboardSectors(sectors, { showUnassigned: false, showZero: false })
      .map((sector) => sector.sector_code)).toEqual(["SKT001"]);
  });

  it("shows the unassigned bucket only when explicitly enabled", () => {
    expect(visibleDashboardSectors(sectors, { showUnassigned: true, showZero: false })
      .map((sector) => sector.sector_code)).toEqual(["SKT001", "UNASSIGNED"]);
    expect(isUnassignedDashboardSector(options[2])).toBe(true);
  });

  it("allows showing zero-count assigned sectors without leaking blank labels", () => {
    expect(visibleDashboardSectors(sectors, { showUnassigned: false, showZero: true })
      .map((sector) => sector.sector_code)).toEqual(["SKT001", "SKT004"]);
  });

  it("keeps sector dropdown consistent with visible counts", () => {
    expect(visibleDashboardSectorOptions(options, sectors, { showUnassigned: false, showZero: false })
      .map((sector) => sector.sector_id)).toEqual(["a"]);
    expect(visibleDashboardSectorOptions(options, sectors, { showUnassigned: true, showZero: true })
      .map((sector) => sector.sector_id)).toEqual(["a", "b", null]);
    expect(visibleDashboardSectorOptions(options, sectors, { showUnassigned: false, showZero: false }, "b")
      .map((sector) => sector.sector_id)).toEqual(["a", "b"]);
  });

  it("filters monitoring rows separately by status without changing sector totals", () => {
    const counts = new Map([["a:active", 30], ["a:queued", 0], ["b:active", 0], ["__unassigned__:active", 2]]);
    const visible = visibleDashboardSectors(sectors, { showUnassigned: true, showZero: true });
    expect(visibleDashboardSectorStatusRows(visible, counts, "active", false)
      .map((row) => [row.sector_code, row.statusCount]))
      .toEqual([["SKT001", 30], ["UNASSIGNED", 2]]);
    expect(visibleDashboardSectorStatusRows(visible, counts, "queued", false)).toEqual([]);
    expect(visibleDashboardSectorStatusRows(visible, counts, "queued", true)).toHaveLength(3);
    expect(sectors[0].count).toBe(40);
  });
});
