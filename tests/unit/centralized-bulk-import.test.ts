import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync("src/" + path, "utf8");

describe("Administration is the single UI for new-record bulk imports", () => {
  it("keeps the three bulk creation modules in the permission-filtered migration center", () => {
    const center = source("components/admin/spreadsheet-migration-center.tsx");
    const page = source("app/admin/page.tsx");
    expect(center).toContain("<StakeholderImportForm");
    expect(center).toContain('<SpreadsheetImportPanel kind="activities"');
    expect(center).toContain('<SpreadsheetImportPanel kind="vm-assets"');
    expect(center).toContain('tabs.filter((tab) => enabled.includes(tab.key))');
    expect(page).toContain('canImportStakeholders={stakeholderImport.ok}');
    expect(page).toContain('canImportActivities={activityImport.ok && activityCreate.ok}');
    expect(page).toContain('canImportVmAssets={vmImport.ok && vmCreate.ok}');
    expect(page).toContain('<PermissionPage permission="administration:read">');
  });

  it("removes duplicate import controls without removing manual create or update-only tools", () => {
    const stakeholder = source("components/stakeholders/stakeholder-list.tsx");
    const vm = source("components/infrastructure/vm-inventory.tsx");
    const activity = source("components/activities/activity-list.tsx");
    expect(stakeholder).not.toContain("StakeholderImportForm");
    expect(stakeholder).not.toContain("importOpen");
    expect(stakeholder).toContain("Tambah Stakeholder");
    expect(stakeholder).toContain("<StakeholderBulkUpdateForm");
    expect(vm).not.toContain("VmCsvImport");
    expect(vm).toContain('href="/infrastructure/new"');
    expect(activity).not.toContain("SpreadsheetImportPanel");
    expect(activity).toContain("Tambah Kegiatan");
  });

  it("retains preview confirmation and links to operational lists after a successful write", () => {
    const center = source("components/admin/spreadsheet-migration-center.tsx");
    const stakeholder = source("components/stakeholders/stakeholder-import-form.tsx");
    expect(center).toContain('form.set("preview_token", approvedToken)');
    expect(center).toContain("!report || report.invalid > 0 || !approvedToken");
    expect(center).toContain('(report.created ?? 0) > 0');
    expect(center).toContain('isActivity ? "/activities" : "/infrastructure"');
    expect(stakeholder).toContain('(report.created ?? 0) > 0');
    expect(stakeholder).toContain('href="/stakeholders"');
    expect(stakeholder).toContain('setFile(null)');
  });
});
