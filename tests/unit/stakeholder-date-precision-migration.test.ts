import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (name: string) => readFileSync(name, "utf8");

describe("Stakeholder date precision migration safety", () => {
  it("adds nullable precision columns without rewriting legacy dates", () => {
    const sql = source("prisma/migrations/20261126100000_stakeholder_date_precision/migration.sql");
    expect(sql).toContain('ADD COLUMN "submitted_at_precision" TEXT');
    expect(sql).toContain('ADD COLUMN "implemented_at_precision" TEXT');
    expect(sql).toContain('"submitted_at_precision" IS NULL');
    expect(sql).toContain('"implemented_at_precision" IS NULL');
    expect(sql).not.toMatch(/\bUPDATE\s+"stakeholders"\b/i);
    expect(sql).not.toMatch(/\bDELETE\s+FROM\s+"stakeholders"\b/i);
    const schema = source("prisma/schema.prisma");
    expect(schema).toContain('String? @map("submitted_at_precision")');
    expect(schema).toContain('String? @map("implemented_at_precision")');
  });

  it("requires an interactive QA-only operator-approved migration", () => {
    const script = source("src/scripts/qa-stakeholder-dates-migrate.ts");
    expect(script).toContain('basename(process.cwd()) !== "ctishub-masterdata-qa"');
    expect(script).toContain('"ctis_management_qa"');
    expect(script).toContain('"ctis_app_qa"');
    expect(script).toContain('pending.length !== 1 || pending[0] !== migration');
    expect(script).toContain("stdin.isTTY");
    expect(script).toContain('["--no-install", "prisma", "migrate", "deploy"]');
    expect(source("package.json")).toContain('"qa:stakeholder-dates-migrate"');
  });

  it("persists precision across direct registration, edits and CSV/XLSX import", () => {
    const mutations = source("src/modules/stakeholders/mutations.ts");
    const importer = source("src/modules/stakeholders/import.ts");
    const read = source("src/modules/stakeholders/read.ts");
    expect(mutations).toContain("submittedAtPrecision: precisionForInput");
    expect(mutations).toContain("implementedAtPrecision: precisionForInput");
    expect(mutations).toContain("data.submittedAtPrecision = submittedPrecision");
    expect(mutations).toContain("data.implementedAtPrecision = implementedPrecision");
    expect(importer).toContain("submittedAtPrecision: input.submittedAt");
    expect(importer).toContain("implementedAtPrecision: input.implementedAt");
    expect(read).toContain("submittedAtPrecision: true");
    expect(read).toContain("implementedAtPrecision: true");
  });
});
