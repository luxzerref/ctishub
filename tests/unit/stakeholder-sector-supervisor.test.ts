import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  isSectorSupervisorCode,
  sectorSupervisorLabel,
  sectorSupervisorOptions,
} from "@/modules/stakeholders/sector-supervisors";
import { parseStakeholderMutation } from "@/modules/stakeholders/mutations";

describe("CTIS Pembina Sektor classification", () => {
  it("has five directorates plus Internal Uker BSSN, independent of SKT sectors", () => {
    expect(sectorSupervisorOptions.map(item => item.code))
      .toEqual(["D34", "D41", "D42", "D43", "D44", "INT"]);
    expect(sectorSupervisorLabel("D41")).toContain("Direktorat Keamanan Siber");
    expect(sectorSupervisorLabel("INT")).toBe("Internal Uker BSSN");
    expect(sectorSupervisorLabel(null)).toBe("Belum ditetapkan");
  });

  it("accepts code, unset and a nullable update without changing sector_id", () => {
    expect(isSectorSupervisorCode("D34")).toBe(true);
    expect(isSectorSupervisorCode("INT")).toBe(true);
    expect(parseStakeholderMutation({ pembina_sektor: "INT" }, true)).toEqual({
      sectorSupervisorCode: "INT",
    });
    expect(parseStakeholderMutation({ pembina_sektor: "D34" }, true)).toEqual({
      sectorSupervisorCode: "D34",
    });
    expect(parseStakeholderMutation({ pembina_sektor: null }, true)).toEqual({
      sectorSupervisorCode: null,
    });
  });

  it("rejects non-existing directorate codes and synthetic sector values", () => {
    for (const value of ["D45", "SKT001", "d34", "int", "D30", 34]) {
      expect(() => parseStakeholderMutation({ pembina_sektor: value }, true))
        .toThrowError(expect.objectContaining({ field: "pembina_sektor" }));
    }
  });
});
