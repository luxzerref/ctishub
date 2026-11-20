import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { formatStakeholderDisplayName, resolveStakeholderTypeLabel } from "@/modules/stakeholders/display";

describe("Stakeholder-friendly UI display", () => {
  it("shows alias and official name without duplicating identical values", () => {
    expect(formatStakeholderDisplayName("KEMENKEU", "Kementerian Keuangan"))
      .toBe("KEMENKEU (Kementerian Keuangan)");
    expect(formatStakeholderDisplayName("KEMENKEU", null)).toBe("KEMENKEU");
    expect(formatStakeholderDisplayName("KEMENKEU", "kemenkeu")).toBe("KEMENKEU");
    expect(formatStakeholderDisplayName(" KEMENKEU ", " Kementerian Keuangan "))
      .toBe("KEMENKEU (Kementerian Keuangan)");
  });

  it("maps technical organization type codes to Master Data labels", () => {
    const choices = [{ code: "ORG001", label: "Organisasi" }];
    expect(resolveStakeholderTypeLabel("ORG001", choices, false, false)).toBe("Organisasi");
    expect(resolveStakeholderTypeLabel(null, choices, false, false)).toBe("Belum ditetapkan");
    expect(resolveStakeholderTypeLabel("ORG002", choices, true, false)).toBe("Memuat jenis organisasi…");
    expect(resolveStakeholderTypeLabel("ORG002", choices, false, false))
      .toBe("Nama jenis organisasi belum tersedia di Master Data");
    expect(resolveStakeholderTypeLabel("ORG002", choices, false, true))
      .toBe("Jenis organisasi tidak dapat dimuat");
  });

  it("hides codes from list and profile while preserving form code fields and audit-safe archive semantics", () => {
    const list = readFileSync(resolve("src/components/stakeholders/stakeholder-list.tsx"), "utf8");
    const detail = readFileSync(resolve("src/components/stakeholders/stakeholder-detail.tsx"), "utf8");
    const create = readFileSync(resolve("src/components/stakeholders/stakeholder-create-form.tsx"), "utf8");
    const edit = readFileSync(resolve("src/components/stakeholders/stakeholder-edit-form.tsx"), "utf8");
    const icons = readFileSync(resolve("src/components/ui/icon.tsx"), "utf8");
    expect(list).toContain("formatStakeholderDisplayName(stakeholder.name, stakeholder.legal_name)");
    expect(detail).toContain("formatStakeholderDisplayName(stakeholder.name, stakeholder.legal_name)");
    expect(list).not.toContain("{stakeholder.stakeholder_code}");
    expect(detail).not.toContain("{stakeholder.stakeholder_code}");
    expect(detail).toContain('useReferenceOptions("organization_type")');
    expect(detail).toContain("resolveStakeholderTypeLabel(");
    for (const source of [create, edit]) {
      expect(source).toContain('name="legal_name"');
      expect(source).toContain('legal_name: String(form.get("legal_name") ?? "") || null');
      expect(source).toContain("Nama singkat / alias");
      expect(source).toContain("Kode internal");
    }
    expect(list).toContain('<Icon name="eye" />');
    expect(list).toContain('<Icon name="trash" />');
    expect(list).toContain("Arsipkan (bukan hapus permanen)");
    expect(icons).toContain('eye: "M2 12');
  });
});
