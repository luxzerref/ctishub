import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { getStakeholderDisplayParts, getStakeholderMonogram, resolveStakeholderTypeLabel } from "@/modules/stakeholders/display";

describe("Stakeholder-friendly UI display", () => {
  it("keeps alias and official name as separate fields, not parentheses", () => {
    expect(getStakeholderDisplayParts("KEMENKEU", "Kementerian Keuangan"))
      .toEqual({ alias: "KEMENKEU", officialName: "Kementerian Keuangan" });
    expect(getStakeholderDisplayParts("KEMENKEU", null))
      .toEqual({ alias: "KEMENKEU", officialName: null });
    expect(getStakeholderDisplayParts("KEMENKEU", "kemenkeu"))
      .toEqual({ alias: "KEMENKEU", officialName: null });
    expect(getStakeholderDisplayParts(" KEMENKEU ", " Kementerian Keuangan "))
      .toEqual({ alias: "KEMENKEU", officialName: "Kementerian Keuangan" });
    expect(getStakeholderMonogram("KEMENKEU")).toBe("KE");
    expect(getStakeholderMonogram("ADM PEMERINTAH")).toBe("AP");
    expect(getStakeholderMonogram("")).toBe("CT");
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

  it("hides internal codes from list, profile and forms while preserving audit-safe archive semantics", () => {
    const list = readFileSync(resolve("src/components/stakeholders/stakeholder-list.tsx"), "utf8");
    const detail = readFileSync(resolve("src/components/stakeholders/stakeholder-detail.tsx"), "utf8");
    const create = readFileSync(resolve("src/components/stakeholders/stakeholder-create-form.tsx"), "utf8");
    const edit = readFileSync(resolve("src/components/stakeholders/stakeholder-edit-form.tsx"), "utf8");
    const icons = readFileSync(resolve("src/components/ui/icon.tsx"), "utf8");
    expect(list).toContain("getStakeholderDisplayParts(name, legalName)");
    expect(detail).toContain("getStakeholderDisplayParts(stakeholder.name, stakeholder.legal_name)");
    expect(list).toContain("<StakeholderAvatar name={name} logoUrl={logoUrl} />");
    expect(detail).toContain("<StakeholderAvatar large name={stakeholder.name} logoUrl={stakeholder.logo_url} />");
    expect(list).toContain("<SectorBadge sector={stakeholder.sector} />");
    expect(detail).toContain("<SectorBadge sector={stakeholder.sector} />");
    expect(list).not.toContain("{stakeholder.stakeholder_code}");
    expect(detail).not.toContain("{stakeholder.stakeholder_code}");
    expect(detail).toContain('useReferenceOptions("organization_type")');
    expect(detail).toContain("resolveStakeholderTypeLabel(");
    for (const source of [create, edit]) {
      expect(source).toContain('name="legal_name"');
      expect(source).toContain('legal_name: String(form.get("legal_name") ?? "") || null');
      expect(source).toContain("Nama singkat / alias");
      expect(source).not.toContain("Kode internal");
      expect(source).not.toContain('name="code"');
      expect(source).not.toContain('form.get("code")');
      expect(source).toContain('name="name"');
    }
    expect(list).toContain('icon="eye" intent="view"');
    expect(list).toContain('icon="archive" intent="archive"');
    expect(list).toContain("Arsipkan (bukan hapus permanen)");
    expect(icons).toContain('eye: "M2 12');
  });
});
