import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("Labeling CTIS end-to-end wiring", () => {
  it("is an additive nullable column with a restrictive hierarchy CHECK", () => {
    const schema = read("prisma/schema.prisma");
    const sql = read("prisma/migrations/20261127060000_stakeholder_ctis_labeling/migration.sql");
    expect(schema).toContain('ctisLabelCode String? @map("ctis_label_code")');
    expect(schema).toContain("@@index([ctisLabelCode])");
    expect(sql).toContain('ADD COLUMN "ctis_label_code" TEXT');
    expect(sql).toContain('"sector_supervisor_code" = \'D34\'');
    expect(sql).toContain('"sector_supervisor_code" = \'INT\'');
    expect(sql).toContain("'INTERNASIONAL','LAINNYA'");
    // Prevent SQL CHECK UNKNOWN from allowing mismatched parent NULL.
    expect(sql).toContain("IS TRUE");
    const forward = read("prisma/migrations/20261128010000_ctis_label_without_supervisor/migration.sql");
    expect(forward).toContain('"sector_supervisor_code" IS NULL');
    expect(forward).toContain('"ctis_label_code" IN (');
    expect(forward).toContain('DROP CONSTRAINT "stakeholders_ctis_label_supervisor_check"');
    expect(forward).toContain("IS TRUE");
    expect(forward).not.toMatch(/\bUPDATE\s+"stakeholders"/i);
    expect(forward).not.toMatch(/\bDELETE\s+FROM\s+"stakeholders"/i);
    expect(sql).not.toMatch(/\bUPDATE\s+"stakeholders"/i);
    expect(sql).not.toMatch(/\bDELETE\s+FROM\s+"stakeholders"/i);
  });

  it("shows a dependent dropdown in add/edit and a readable field in profile/list", () => {
    const fields = read("src/components/stakeholders/stakeholder-profile-fields.tsx");
    const create = read("src/components/stakeholders/stakeholder-create-form.tsx");
    const edit = read("src/components/stakeholders/stakeholder-edit-form.tsx");
    const detail = read("src/components/stakeholders/stakeholder-detail.tsx");
    const list = read("src/components/stakeholders/stakeholder-list.tsx");
    expect(fields).toContain('name="labeling_ctis"');
    expect(fields).toContain('useReferenceOptions("ctis_label", undefined, true)');
    expect(fields).toContain("classificationPairError(");
    expect(fields).toContain("option.supervisorOption?.code === supervisor");
    expect(fields).toContain("Pembina belum ditetapkan: semua Labeling CTIS dapat dipilih.");
    expect(create).toContain('labeling_ctis: String(form.get("labeling_ctis")');
    expect(edit).toContain('initialLabel={stakeholder.labeling_ctis}');
    expect(detail).toContain("<dt>Labeling CTIS</dt>");
    expect(list).toContain('id: "ctis_label", label: "Labeling CTIS"');
  });

  it("validates associations for direct POST/PATCH, import and XLSX updates", () => {
    const mutations = read("src/modules/stakeholders/mutations.ts");
    const readDto = read("src/modules/stakeholders/read.ts");
    const importer = read("src/modules/stakeholders/import.ts");
    const bulk = read("src/modules/stakeholders/bulk-update.ts");
    const contract = read("src/modules/stakeholders/bulk-update-contract.ts");
    expect(mutations).toContain('"INVALID_CTIS_LABEL_PARENT"');
    expect(mutations).toContain("nextCtisLabel");
    expect(mutations).toContain("data.ctisLabelCode = input.ctisLabelCode");
    expect(mutations).toContain("ctisLabelCode: input.ctisLabelCode ?? null");
    expect(readDto).toContain("labeling_ctis: record.ctisLabelCode ?? null");
    expect(importer).toContain("ctisLabelCode: input.ctisLabelCode ?? null");
    expect(contract).toContain('"labeling_ctis"');
    expect(bulk).toContain('row.getCell(exportHeaders.indexOf("labeling_ctis") + 1).dataValidation');
    expect(bulk).toContain('row.getCell(exportHeaders.indexOf("pembina_sektor") + 1).dataValidation');
    expect(bulk).toContain('const exportHeaders = bulkUpdateHeaders.filter(header => header !== "code")');
    expect(bulk).toContain("LABEL_SUPERVISOR_MISMATCH");
    expect(bulk).toContain("classificationPairError");
    expect(mutations).toContain("await assertManagedClassification(transaction");
    expect(importer).toContain("await assertManagedClassification(transaction");
  });

  it("allows only the new migration (or previous supervisor migrations) on isolated QA", () => {
    const script = read("src/scripts/qa-sector-supervisor-migrate.ts");
    expect(script).toContain("20261127060000_stakeholder_ctis_labeling");
    expect(script).toContain("20261127053000_stakeholder_supervisor_internal_uker");
    expect(script).toContain("20261128010000_ctis_label_without_supervisor");
    expect(script).toContain("pending.join(\"|\") !== expectedPending.join(\"|\")");
    expect(script).toContain('basename(process.cwd()) !== "ctishub-masterdata-qa"');
    expect(script).toContain("ctis_management_qa");
  });
});
