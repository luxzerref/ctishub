import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(path), "utf8");
const avatar = read("src/components/stakeholders/stakeholder-avatar.tsx");
const sidebar = read("src/components/layout/sidebar.tsx");
const edit = read("src/components/stakeholders/stakeholder-edit-form.tsx");

describe("CTIS stakeholder QA corrections", () => {
  it("uses a generic image instead of a generated two-letter monogram", () => {
    expect(avatar).toContain('"/assets/stakeholder-default.svg"');
    expect(avatar).toContain("<Image");
    expect(avatar).not.toContain("getStakeholderMonogram(name)");
    expect(read("public/assets/stakeholder-default.svg")).toContain("Gambar default instansi");
  });

  it("does not show a decorative 01 alongside Dashboard", () => {
    expect(sidebar).not.toContain('className="nav-hotkey"');
    expect(sidebar).not.toContain('>01</span>');
    expect(sidebar).toContain('<span className="nav-text">{label}</span>');
  });

  it("preserves sector selection during delayed option loading", () => {
    expect(edit).toContain('stakeholder.sector_id ?? stakeholder.sector?.id ?? ""');
    expect(edit).toContain('value={selectedSectorId}');
    expect(edit).toContain('onChange={(event) => setSelectedSectorId(event.target.value)}');
    expect(edit).not.toContain('defaultValue={stakeholder.sector_id ?? ""}');
    expect(edit).toContain('setSectorsLoading(false)');
    expect(edit).toContain('busy={saving}');
    expect(edit).toContain('disabled={logoSaving || sectorsLoading || sectorLoadError}');
    expect(edit).toContain('name: stakeholder.sector.name + " (nonaktif)"');
    expect(edit).toContain('sector_id: String(form.get("sector_id") ?? "") || null');
  });
});
