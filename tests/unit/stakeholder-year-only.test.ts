import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  isStakeholderYear, stakeholderYearInput, stakeholderYearDisplay,
} from "@/modules/stakeholders/year";

const source = (name: string) => readFileSync(name, "utf8");

describe("Stakeholder years are year-only UI values", () => {
  it("renders historical ISO dates only as years", () => {
    expect(stakeholderYearDisplay("2023-09-27T00:00:00.000Z")).toBe("2023");
    expect(stakeholderYearInput("2023-09-27T00:00:00.000Z")).toBe("2023");
    expect(stakeholderYearDisplay(null)).toBe("—");
    expect(stakeholderYearInput(null)).toBe("");
    expect(isStakeholderYear("2023")).toBe(true);
    expect(isStakeholderYear("2023-09-27")).toBe(false);
    expect(isStakeholderYear("999")).toBe(false);
  });

  it("accepts year-only values in add, edit and summary forms", () => {
    const create = source("src/components/stakeholders/stakeholder-create-form.tsx");
    const edit = source("src/components/stakeholders/stakeholder-edit-form.tsx");
    const summary = source("src/components/stakeholders/stakeholder-related-forms.tsx");
    for (const [label, code] of [
      ["Tahun Pengajuan", "submitted_at"],
      ["Tahun Mulai Implementasi", "implemented_at"],
    ]) {
      for (const file of [create, edit, summary]) {
        expect(file).toContain(label);
        expect(file).toContain(`name="${code}"`);
      }
    }
    expect(create).toContain('name="submitted_at" type="number"');
    expect(edit).toContain('stakeholderYearInput(stakeholder.submitted_at)');
    expect(edit).toContain('submittedYear !== stakeholderYearInput(stakeholder.submitted_at)');
    expect(summary).toContain('type="number" inputMode="numeric"');
    expect(summary).not.toContain('shortDate(stakeholder.submitted_at)');
  });

  it("shows only years on the list and profile, without changing other calendar dates", () => {
    const list = source("src/components/stakeholders/stakeholder-list.tsx");
    const detail = source("src/components/stakeholders/stakeholder-detail.tsx");
    for (const field of ["submitted_at", "implemented_at"]) {
      expect(list).toContain(`stakeholderYearDisplay(stakeholder.${field})`);
      expect(detail).toContain(`stakeholderYearDisplay(stakeholder.${field})`);
      expect(detail).not.toContain(`formatDate(stakeholder.${field})`);
    }
    expect(detail).toContain("formatDate(nda.expires_at)");
    expect(detail).toContain("formatDate(stakeholder.csirt.last_verified_at)");
  });

  it("keeps legacy import column keys but explains numeric years", () => {
    const importer = source("src/modules/stakeholders/import.ts");
    const ui = source("src/components/stakeholders/stakeholder-import-form.tsx");
    expect(importer).toContain('"submitted_at"');
    expect(importer).toContain('"implemented_at"');
    expect(importer).toContain("value >= 1000 && value <= 9999");
    expect(importer).toContain('worksheet.getColumn(11).numFmt = "0"');
    expect(ui).toContain("Kolom submitted_at dan implemented_at diisi tahun saja");
  });
});
