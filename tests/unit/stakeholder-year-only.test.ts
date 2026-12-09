import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  isStakeholderYear, stakeholderYearInput, stakeholderYearDisplay,
  stakeholderDateMode, stakeholderDateInput, stakeholderExactDate,
  stakeholderDatePrecisionUnknown,
} from "@/modules/stakeholders/year";

const source = (name: string) => readFileSync(name, "utf8");

describe("Stakeholder submission and implementation date precision", () => {
  it("keeps yearly recap independent of exact day/month", () => {
    expect(stakeholderYearDisplay("2023-09-27T00:00:00.000Z")).toBe("2023");
    expect(stakeholderYearInput("2023-09-27T00:00:00.000Z")).toBe("2023");
    expect(stakeholderYearDisplay(null)).toBe("—");
    expect(stakeholderYearInput(null)).toBe("");
    expect(isStakeholderYear("2023")).toBe(true);
    expect(isStakeholderYear("2023-09-27")).toBe(false);
    expect(isStakeholderYear("999")).toBe(false);
  });

  it("distinguishes real January 1 from a placeholder year-only date", () => {
    const stored = "2023-01-01T00:00:00.000Z";
    expect(stakeholderDateMode(stored, "year")).toBe("year");
    expect(stakeholderDateInput(stored, "year")).toBe("2023");
    expect(stakeholderExactDate(stored, "year")).toBeNull();
    expect(stakeholderDateMode(stored, "day")).toBe("day");
    expect(stakeholderDateInput(stored, "day")).toBe("2023-01-01");
    expect(stakeholderExactDate(stored, "day")).toContain("2023");
    expect(stakeholderDatePrecisionUnknown(stored, null)).toBe(true);
    expect(stakeholderExactDate(stored, null)).toBeNull();
    expect(stakeholderExactDate("2023-09-27T00:00:00.000Z", null)).toContain("September");
  });

  it("treats legacy January 1 ISO dates as year-only until precision is confirmed", () => {
    for (const value of ["2023-01-01", "2023-01-01T00:00:00.000Z"]) {
      expect(stakeholderDateMode(value, null)).toBe("year");
      expect(stakeholderDateInput(value, null)).toBe("2023");
      expect(stakeholderDatePrecisionUnknown(value, null)).toBe(true);
      expect(stakeholderExactDate(value, null)).toBeNull();

      // Explicit precision flags override legacy heuristic.
      expect(stakeholderDatePrecisionUnknown(value, "day")).toBe(false);
      expect(stakeholderDateMode(value, "day")).toBe("day");
      expect(stakeholderExactDate(value, "day")).toContain("2023");
      expect(stakeholderDatePrecisionUnknown(value, "year")).toBe(false);
      expect(stakeholderDateMode(value, "year")).toBe("year");
    }
    expect(stakeholderDateMode("2023-01-02T00:00:00.000Z", null)).toBe("day");
    expect(stakeholderDatePrecisionUnknown("2023-01-02T00:00:00.000Z", null)).toBe(false);
    expect(stakeholderDateMode(null, null)).toBe("year");
    expect(stakeholderDatePrecisionUnknown(null, null)).toBe(false);
  });

  it("provides both year and date picker modes on every stakeholder form", () => {
    const create = source("src/components/stakeholders/stakeholder-create-form.tsx");
    const edit = source("src/components/stakeholders/stakeholder-edit-form.tsx");
    const summary = source("src/components/stakeholders/stakeholder-related-forms.tsx");
    const picker = source("src/components/stakeholders/stakeholder-flexible-date-field.tsx");
    for (const file of [create, edit, summary]) {
      expect(file).toContain('name="submitted_at"');
      expect(file).toContain('name="implemented_at"');
      expect(file).toContain("<StakeholderFlexibleDateField");
    }
    expect(picker).toContain("Tahun saja");
    expect(picker).toContain("Tanggal lengkap");
    expect(picker).toContain('type="date"');
    expect(picker).toContain('type="number"');
    expect(edit).toContain("submittedValue !== stakeholderDateInput");
    expect(summary).toContain("unchangedFields");
  });

  it("shows year for recap and a known full date on stakeholder detail", () => {
    const list = source("src/components/stakeholders/stakeholder-list.tsx");
    const detail = source("src/components/stakeholders/stakeholder-detail.tsx");
    const read = source("src/modules/stakeholders/read.ts");
    for (const field of ["submitted", "implemented"]) {
      expect(list).toContain(`stakeholderYearDisplay(stakeholder.${field}_at)`);
      expect(detail).toContain(`precision={stakeholder.${field}_at_precision ?? null}`);
      expect(read).toContain(`${field}_at_precision:`);
    }
    expect(detail).toContain("Tanggal lengkap:");
    // NDA dates now render in the dedicated selection panel, not the profile shell.
    const ndaSelection = source("src/components/stakeholders/stakeholder-nda-selection.tsx");
    expect(detail).toContain("<StakeholderNdaSelection");
    expect(ndaSelection).toContain("<dt>Berlaku hingga</dt>");
    expect(ndaSelection).toContain('record.validity_type === "indefinite" ? "Tanpa batas waktu" : record.validity_type === "unknown" ? "Belum diketahui" : date(record.expires_at)');
    expect(ndaSelection).toContain('value.slice(0, 10).split("-").reverse().join("-")');
    expect(detail).toContain("formatDate(stakeholder.csirt.last_verified_at)");
  });

  it("accepts year or exact date in CSV and Excel without discarding exact dates", () => {
    const importer = source("src/modules/stakeholders/import.ts");
    const ui = source("src/components/stakeholders/stakeholder-import-form.tsx");
    expect(importer).toContain('"submitted_at"');
    expect(importer).toContain('"implemented_at"');
    expect(importer).toContain("value >= 1000 && value <= 9999");
    expect(importer).toContain('worksheet.getColumn(newTemplateHeaders.indexOf("submitted_at") + 1).numFmt = "0"');
    expect(importer).toContain("date.toISOString().slice(0, 10)");
    expect(ui).toContain("Kolom submitted_at dan implemented_at");
  });
});
