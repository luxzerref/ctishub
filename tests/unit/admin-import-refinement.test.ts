import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const center = readFileSync(resolve("src/components/admin/spreadsheet-migration-center.tsx"), "utf8");
const admin = readFileSync(resolve("src/components/admin/admin-console.tsx"), "utf8");
const css = readFileSync(resolve("src/app/globals.css"), "utf8");

describe("Administration and migration UI polish", () => {
  it("keeps the three authorized import modules as compact horizontal tabs", () => {
    expect(center).toContain('className="admin-import-tabs"');
    expect(center).toContain('tabs.filter((tab) => enabled.includes(tab.key))');
    expect(center).toContain("aria-pressed={module === tab.key}");
    expect(center).toContain('label: "Stakeholder"');
    expect(center).toContain('label: "Kegiatan"');
    expect(center).toContain('label: "Inventaris VM"');
    expect(css).toContain(".admin-import-tabs{");
    expect(css).toContain("grid-template-columns:repeat(3,minmax(0,1fr))");
  });

  it("keeps preview as a prerequisite for imports and the server validations untouched", () => {
    expect(center).toContain('className="admin-import-flow"');
    expect(center).toContain("<li>Template</li><li>Pilih File</li><li>Preview</li><li>Impor</li>");
    expect(center).toContain('className="admin-import-help admin-import-center-help"');
    expect(center).toContain('!report || report.invalid > 0 || !approvedToken');
    expect(center).toContain('form.set("dry_run", preview ? "true" : "false")');
    expect(center).toContain('form.set("preview_token", approvedToken)');
    expect(center).toContain("Impor Kegiatan dan VM memerlukan aktivasi eksplisit operator server.");
    expect(center).toContain('className="admin-import-result-counts"');
  });

  it("adds icons to admin tabs without bypassing permission-selected menu entries", () => {
    expect(admin).toContain("adminSectionIcons: Record<Section, IconName>");
    expect(admin).toContain("available.map((item) => (");
    expect(admin).toContain("<Icon name={adminSectionIcons[item.id]} />");
    expect(css).toContain(".admin-console>.admin-menu{");
    expect(css).toContain("repeat(auto-fit,minmax(min(100%,165px),1fr))");
  });
});
