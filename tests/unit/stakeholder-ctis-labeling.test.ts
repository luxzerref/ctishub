import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  ctisLabelAllowedForSupervisor,
  ctisLabelName,
  ctisLabelOptions,
  ctisLabelsForSupervisor,
  isCtisLabelCode,
} from "@/modules/stakeholders/ctis-labeling";
import { classificationPairError } from "@/modules/stakeholders/managed-classification";
import { sectorSupervisorOptions } from "@/modules/stakeholders/sector-supervisors";
import { parseStakeholderMutation } from "@/modules/stakeholders/mutations";

describe("Labeling CTIS as a child of Pembina Sektor", () => {
  it("maps D34 to five categories, D43 to two and other directors to one", () => {
    expect(ctisLabelsForSupervisor("D34").map(row => row.name)).toEqual([
      "K/L Pusat", "Pemerintah Daerah", "Kesehatan", "Pendidikan", "Pertahanan",
    ]);
    expect(ctisLabelsForSupervisor("D41").map(row => row.name)).toEqual(["Keuangan"]);
    expect(ctisLabelsForSupervisor("D42").map(row => row.name)).toEqual(["ESDM"]);
    expect(ctisLabelsForSupervisor("D43").map(row => row.name)).toEqual(["Transportasi", "TIK"]);
    expect(ctisLabelsForSupervisor("D44").map(row => row.name)).toEqual(["Industri"]);
    expect(ctisLabelsForSupervisor("INT").map(row => row.name)).toEqual(["Internal Uker BSSN"]);
  });

  it("allows every known label without Pembina while assigned Pembina remains restrictive", () => {
    expect(ctisLabelsForSupervisor(null).map(row => row.code))
      .toEqual(ctisLabelOptions.map(row => row.code));
    expect(ctisLabelsForSupervisor("").map(row => row.code))
      .toEqual(ctisLabelOptions.map(row => row.code));
    for (const option of ctisLabelOptions) {
      expect(ctisLabelAllowedForSupervisor(option.code, null)).toBe(true);
      expect(ctisLabelAllowedForSupervisor(option.code, "")).toBe(true);
    }
    expect(ctisLabelAllowedForSupervisor("INTERNASIONAL", null)).toBe(true);
    expect(ctisLabelAllowedForSupervisor("LAINNYA", null)).toBe(true);
    expect(ctisLabelAllowedForSupervisor("LAINNYA", "D34")).toBe(false);
    expect(ctisLabelAllowedForSupervisor("KESEHATAN", null)).toBe(true);
    expect(ctisLabelAllowedForSupervisor("PENDIDIKAN", "D41")).toBe(false);
    expect(ctisLabelAllowedForSupervisor("INVALID_LABEL", null)).toBe(false);
  });

  it("accepts only known labels and the correct parent", () => {
    expect(ctisLabelOptions).toHaveLength(13);
    expect(isCtisLabelCode("KL_PUSAT")).toBe(true);
    expect(isCtisLabelCode("INTERNASIONAL")).toBe(true);
    expect(isCtisLabelCode("KELAUTAN")).toBe(false);
    expect(ctisLabelAllowedForSupervisor("PENDIDIKAN", "D34")).toBe(true);
    expect(ctisLabelAllowedForSupervisor("PENDIDIKAN", "D41")).toBe(false);
    expect(ctisLabelAllowedForSupervisor("TRANSPORTASI", "D43")).toBe(true);
    expect(ctisLabelAllowedForSupervisor("TRANSPORTASI", "D42")).toBe(false);
    expect(ctisLabelAllowedForSupervisor("UKER_BSSN", "INT")).toBe(true);
    expect(ctisLabelName(null)).toBe("Belum ditetapkan");
    expect(ctisLabelName("PEMDA")).toBe("Pemerintah Daerah");
  });

  it("accepts valid create inputs and rejects unknown/incompatible labeling", () => {
    expect(parseStakeholderMutation({
      pembina_sektor: "D34", labeling_ctis: "KL_PUSAT",
    }, true)).toEqual({
      sectorSupervisorCode: "D34",
      ctisLabelCode: "KL_PUSAT",
    });
    expect(parseStakeholderMutation({
      pembina_sektor: null, labeling_ctis: "INTERNASIONAL",
    }, true)).toEqual({
      sectorSupervisorCode: null,
      ctisLabelCode: "INTERNASIONAL",
    });
    expect(parseStakeholderMutation({
      pembina_sektor: null, labeling_ctis: "PENDIDIKAN",
    }, true)).toEqual({
      sectorSupervisorCode: null,
      ctisLabelCode: "PENDIDIKAN",
    });
    expect(parseStakeholderMutation({
      pembina_sektor: "", labeling_ctis: "KL_PUSAT",
    }, true)).toEqual({
      sectorSupervisorCode: null,
      ctisLabelCode: "KL_PUSAT",
    });
    expect(parseStakeholderMutation({ labeling_ctis: null }, true))
      .toEqual({ ctisLabelCode: null });

    // Parsing validates the shape; the live catalog validates the effective
    // pair in the write transaction so an admin can change a mapping safely.
    expect(parseStakeholderMutation({ pembina_sektor: "D41", labeling_ctis: "PENDIDIKAN" }, true))
      .toEqual({ sectorSupervisorCode: "D41", ctisLabelCode: "PENDIDIKAN" });
    const catalog = {
      supervisors: sectorSupervisorOptions.map(option => ({ code: option.code, label: option.name })),
      labels: ctisLabelOptions.map(option => ({ code: option.code, label: option.name,
        supervisorOption: option.supervisor ? { code: option.supervisor } : null })),
    };
    expect(classificationPairError(catalog, "D41", "PENDIDIKAN")).toBe("pair");
    expect(classificationPairError(catalog, "D34", "PENDIDIKAN")).toBeNull();
    expect(classificationPairError(catalog, null, "PENDIDIKAN")).toBeNull();
    expect(classificationPairError(catalog, null, "INVALID")).toBe("labeling_ctis");
    expect(() => parseStakeholderMutation({ labeling_ctis: "INVALID" }, true))
      .toThrowError(expect.objectContaining({ field: "labeling_ctis" }));
  });
});
