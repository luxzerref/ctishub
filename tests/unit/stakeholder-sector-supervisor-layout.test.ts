import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(path, "utf8");

describe("Pembina Sektor end-to-end and safe bulk editing", () => {
  it("keeps sector taxonomy intact and adds only nullable validated supervisor metadata", () => {
    const schema = source("prisma/schema.prisma");
    const sql = source("prisma/migrations/20261127040000_stakeholder_sector_supervisor/migration.sql");
    expect(schema).toContain('sectorSupervisorCode String? @map("sector_supervisor_code")');
    expect(sql).toContain('ADD COLUMN "sector_supervisor_code" TEXT');
    expect(sql).toContain("'D34','D41','D42','D43','D44'");
    const expansion = source("prisma/migrations/20261127053000_stakeholder_supervisor_internal_uker/migration.sql");
    expect(expansion).toContain("'D34','D41','D42','D43','D44','INT'");
    expect(expansion).toContain('DROP CONSTRAINT "stakeholders_sector_supervisor_code_check"');
    expect(expansion).not.toMatch(/\bUPDATE\s+"stakeholders"/i);
    expect(expansion).not.toMatch(/\bDELETE\s+FROM\s+"stakeholders"/i);
    expect(sql).not.toMatch(/\bUPDATE\s+"stakeholders"/i);
    expect(sql).not.toMatch(/\bDELETE\s+FROM\s+"stakeholders"/i);
  });

  it("shows the dropdown in both registration and edit, and shows classification on profile", () => {
    const shared = source("src/components/stakeholders/stakeholder-profile-fields.tsx");
    const create = source("src/components/stakeholders/stakeholder-create-form.tsx");
    const edit = source("src/components/stakeholders/stakeholder-edit-form.tsx");
    const profile = source("src/components/stakeholders/stakeholder-detail.tsx");
    const read = source("src/modules/stakeholders/read.ts");
    expect(shared).toContain('name="pembina_sektor"');
    expect(shared).toContain('useReferenceOptions("sector_supervisor", undefined, true)');
    expect(create).toContain('pembina_sektor: String(form.get("pembina_sektor")');
    expect(edit).toContain('initialSupervisor={stakeholder.pembina_sektor}');
    expect(profile).toContain('<dt>Pembina Sektor</dt>');
    expect(read).toContain("sectorSupervisorCode: true");
    expect(read).toContain("pembina_sektor: record.sectorSupervisorCode ?? null");
    expect(shared).toContain('option.label');
    expect(shared).toContain('option.isActive !== false');
  });

  it("provides update-only XLSX tool alongside create-only importer", () => {
    const list = source("src/components/stakeholders/stakeholder-list.tsx");
    const form = source("src/components/stakeholders/stakeholder-bulk-update-form.tsx");
    const service = source("src/modules/stakeholders/bulk-update.ts");
    const route = source("src/app/api/v1/stakeholders/bulk-update/route.ts");
    expect(list).toContain('Update Massal XLSX');
    expect(list).toContain("<StakeholderBulkUpdateForm");
    expect(form).toContain("Pratinjau Update");
    expect(form).toContain("Update ${preview?.changed");
    expect(service).toContain("updateStakeholder(");
    expect(service).not.toContain("transaction.stakeholder.create(");
    expect(service).not.toContain("transaction.stakeholder.delete(");
    expect(service).toContain("TransactionIsolationLevel.Serializable");
    expect(service).toContain('expectedVersion: row.version');
    expect(service).toContain("if (prepared.preview.invalid)");
    expect(route).toContain('"stakeholders:update", "stakeholders:import"');
    expect(route).toContain('requireServerPermission(permission)');
    expect(source("src/components/stakeholders/stakeholder-import-form.tsx"))
      .toContain("Import stakeholder");
  });

  it("has interactive QA migration protections for only this additive migration", () => {
    const script = source("src/scripts/qa-sector-supervisor-migrate.ts");
    expect(script).toContain("20261127040000_stakeholder_sector_supervisor");
    expect(script).toContain("20261127053000_stakeholder_supervisor_internal_uker");
    expect(script).toContain("MIGRATE ctis_management_qa PEMBINA");
    expect(script).toContain('basename(process.cwd()) !== "ctishub-masterdata-qa"');
    expect(script).toContain('pending.join("|") !== expectedPending.join("|")');
    expect(source("package.json")).toContain("qa:sector-supervisor-migrate");
  });
});
