import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    stakeholder: { findMany: vi.fn() },
    sector: { findMany: vi.fn() },
    referenceOption: { findMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { sectorSupervisorOptions } from "@/modules/stakeholders/sector-supervisors";
import { ctisLabelOptions } from "@/modules/stakeholders/ctis-labeling";
import {
  exportStakeholdersForBulkUpdate,
  prepareStakeholderBulkUpdate,
} from "@/modules/stakeholders/bulk-update";

const record = {
  id: "stakeholder-1", code: "SH0001", version: 3,
  name: "Contoh Organisasi", legalName: "Contoh Organisasi Resmi",
  sectorSupervisorCode: null, ctisLabelCode: null, status: "active", stakeholderType: "ORG001",
  picName: "PIC Dummy", submittedAt: new Date("2023-01-01T00:00:00.000Z"),
  submittedAtPrecision: "year", implementedAt: new Date("2024-09-17T00:00:00.000Z"),
  implementedAtPrecision: "day", notes: null,
  primaryContact: null, email: null, phone: null, website: null,
  sector: { id: "sector-1", code: "SKT001" },
  ownershipOption: null, subsectorOption: null, parentStakeholder: null,
};

async function workbookWithChange(column: number, value: string | number,
  profile: Record<string, unknown> = record) {
  vi.mocked(prisma.stakeholder.findMany).mockResolvedValueOnce([profile] as never);
  const exported = await exportStakeholdersForBulkUpdate(1);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(exported as never);
  const sheet = book.getWorksheet("Update Stakeholder");
  if (!sheet) throw new Error("Missing sheet");
  sheet.getRow(2).getCell(column).value = value;
  return Buffer.from(await book.xlsx.writeBuffer());
}

async function prepare(bytes: Buffer, profile: Record<string, unknown> = record) {
  vi.mocked(prisma.stakeholder.findMany)
    .mockResolvedValueOnce([profile] as never)
    .mockResolvedValueOnce([] as never);
  vi.mocked(prisma.sector.findMany).mockResolvedValueOnce([record.sector] as never);
  return prepareStakeholderBulkUpdate(bytes, "ctis-update.xlsx");
}

describe("Update-only Stakeholder XLSX", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma.referenceOption.findMany).mockResolvedValue([
      ...sectorSupervisorOptions.map(option => ({ category: "sector_supervisor", code: option.code, label: option.name, isActive: true, supervisorOption: null })),
      ...ctisLabelOptions.map(option => ({ category: "ctis_label", code: option.code, label: option.name, isActive: true,
        supervisorOption: option.supervisor ? { code: option.supervisor } : null })),
    ] as never);
  });

  it("exports current data with stable identity, version, directions and dropdown options", async () => {
    vi.mocked(prisma.stakeholder.findMany).mockResolvedValueOnce([record] as never);
    const buffer = await exportStakeholdersForBulkUpdate(1);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never);
    const sheet = workbook.getWorksheet("Update Stakeholder");
    expect(sheet).toBeDefined();
    expect(sheet?.getCell("A2").value).toBe("stakeholder-1");
    expect(sheet?.getCell("B1").value).toBe("version");
    expect(sheet?.getCell("B2").value).toBe(3);
    expect(sheet?.getCell("L2").value).toBe("2023");
    expect(sheet?.getCell("M2").value).toBe("2024-09-17");
    expect(String(sheet?.getCell("O2").value ?? "")).toBe("");
    expect(workbook.getWorksheet("Petunjuk")).toBeDefined();
    expect(sheet?.getCell("O2").dataValidation.formulae).toEqual(["PembinaPilihan"]);
    const choices = workbook.getWorksheet("Pilihan Master Data")!;
    expect(choices.getColumn(1).values).toEqual(expect.arrayContaining(["D34", "D41", "INT"]));
    expect(String(sheet?.getCell("T1").value)).toBe("labeling_ctis");
    expect(sheet?.getCell("T2").dataValidation.formulae).toEqual(["LabelCtisPilihan"]);
    expect(choices.getColumn(2).values).toEqual(expect.arrayContaining(["INTERNASIONAL", "KL_PUSAT"]));
  });

  it("previews a single Pembina Sektor change without recreating records", async () => {
    const bytes = await workbookWithChange(15, "D41");
    const result = await prepare(bytes);
    expect(result.preview).toMatchObject({ changed: 1, unchanged: 0, invalid: 0 });
    expect(result.preview.rows[0].changes).toEqual([
      { field: "pembina_sektor", from: "", to: "D41" },
    ]);
    expect(result.updates).toMatchObject([{ id: "stakeholder-1", version: 3,
      input: { sectorSupervisorCode: "D41" } }]);
  });

  it("resolves current and historical supervisor import aliases without changing identity", async () => {
    const choices = [
      { category: "sector_supervisor", code: "D41", label: "Pembina Keuangan", isActive: true,
        importAlias: "FIN_QA", importAliases: [{ alias: "OLD_FIN_QA" }] },
    ];
    vi.mocked(prisma.referenceOption.findMany).mockResolvedValue(choices as never);
    for (const value of ["FIN_QA", "old_fin_qa"]) {
      const result = await prepare(await workbookWithChange(15, value));
      expect(result.preview).toMatchObject({ invalid: 0, changed: 1 });
      expect(result.updates[0].input.sectorSupervisorCode).toBe("D41");
    }
    const existing = { ...record, sectorSupervisorCode: "D41" };
    const same = await prepare(await workbookWithChange(15, "OLD_FIN_QA", existing), existing);
    expect(same.preview).toMatchObject({ invalid: 0, unchanged: 1 });
    expect(same.updates).toHaveLength(0);
  });

  it("previews Internal Uker BSSN as an update-only supervisor change", async () => {
    const bytes = await workbookWithChange(15, "INT");
    const result = await prepare(bytes);
    expect(result.preview).toMatchObject({ changed: 1, unchanged: 0, invalid: 0 });
    expect(result.preview.rows[0].changes).toEqual([
      { field: "pembina_sektor", from: "", to: "INT" },
    ]);
    expect(result.updates[0].input.sectorSupervisorCode).toBe("INT");
  });

  it("supports Internasional without a supervisor", async () => {
    const bytes = await workbookWithChange(20, "INTERNASIONAL");
    const result = await prepare(bytes);
    expect(result.preview).toMatchObject({ changed: 1, unchanged: 0, invalid: 0 });
    expect(result.updates[0].input).toMatchObject({ ctisLabelCode: "INTERNASIONAL" });
  });

  it("previews D34 and Pendidikan as a valid parent-child update", async () => {
    const bytes = await workbookWithChange(15, "D34");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes as never);
    workbook.getWorksheet("Update Stakeholder")!.getCell("T2").value = "PENDIDIKAN";
    const prepared = await prepare(Buffer.from(await workbook.xlsx.writeBuffer()));
    expect(prepared.preview).toMatchObject({ changed: 1, unchanged: 0, invalid: 0 });
    expect(prepared.updates[0].input).toMatchObject({
      sectorSupervisorCode: "D34", ctisLabelCode: "PENDIDIKAN",
    });
  });

  it("accepts a CTIS label with no Pembina and does not force a directorate", async () => {
    const independent = await prepare(await workbookWithChange(20, "PENDIDIKAN"));
    expect(independent.preview).toMatchObject({ invalid: 0, changed: 1 });
    expect(independent.updates[0].input).toMatchObject({ ctisLabelCode: "PENDIDIKAN" });
    expect(independent.updates[0].input.sectorSupervisorCode).toBeUndefined();

    const oldProfile = { ...record, sectorSupervisorCode: "D34", ctisLabelCode: "PEMDA" };
    const noPembina = await prepare(await workbookWithChange(15, "__CLEAR__", oldProfile), oldProfile);
    expect(noPembina.preview).toMatchObject({ invalid: 0, changed: 1 });
    expect(noPembina.updates[0].input.sectorSupervisorCode).toBeNull();
    expect(noPembina.updates[0].input.ctisLabelCode).toBeUndefined();
  });

  it("blocks mismatched labels only when Pembina Sektor is assigned", async () => {
    const financeProfile = { ...record, sectorSupervisorCode: "D41" };
    const wrong = await prepare(await workbookWithChange(20, "PENDIDIKAN", financeProfile), financeProfile);
    expect(wrong.preview).toMatchObject({ invalid: 1, changed: 0 });
    expect(wrong.preview.rows[0].errors).toContain("LABEL_SUPERVISOR_MISMATCH");
    expect(wrong.updates).toHaveLength(0);

    const oldProfile = { ...record, sectorSupervisorCode: "D34", ctisLabelCode: "PEMDA" };
    const changedSupervisor = await prepare(await workbookWithChange(15, "D41", oldProfile), oldProfile);
    expect(changedSupervisor.preview).toMatchObject({ invalid: 1 });
    expect(changedSupervisor.preview.rows[0].errors).toContain("LABEL_SUPERVISOR_MISMATCH");
    expect(changedSupervisor.updates).toHaveLength(0);
  });

  it("rejects extra Excel helper columns outside the supported template instead of silently ignoring edits", async () => {
    const bytes = await workbookWithChange(22, "Sektor Keuangan");
    await expect(prepareStakeholderBulkUpdate(bytes, "ctis-update.xlsx")).rejects.toMatchObject({
      status: 400,
      code: "EXTRA_XLSX_COLUMNS",
    });
  });

  it("rejects unknown directorates, stale versions and codes that do not match IDs", async () => {
    const invalid = await prepare(await workbookWithChange(15, "D99"));
    expect(invalid.preview).toMatchObject({ invalid: 1, changed: 0 });
    const stale = await prepare(await workbookWithChange(2, 2));
    expect(stale.preview.rows[0].errors).toContain("VERSION_CONFLICT");
    vi.mocked(prisma.stakeholder.findMany).mockResolvedValueOnce([record] as never);
    const legacyBook = new ExcelJS.Workbook();
    await legacyBook.xlsx.load(await exportStakeholdersForBulkUpdate(1) as never);
    const legacySheet = legacyBook.getWorksheet("Update Stakeholder")!;
    legacySheet.getCell("U1").value = "code";
    legacySheet.getCell("U2").value = "SH7777";
    const renamed = await prepare(Buffer.from(await legacyBook.xlsx.writeBuffer()));
    expect(renamed.preview.rows[0].errors).toContain("CODE_MISMATCH");
  });

  it("never silently deletes a previously populated value when an Excel cell is blank", async () => {
    const blanked = await prepare(await workbookWithChange(10, ""));
    expect(blanked.preview).toMatchObject({ changed: 0, unchanged: 1, invalid: 0 });
    expect(blanked.updates).toHaveLength(0);
  });

  it("allows an explicit __CLEAR__ for optional fields", async () => {
    const cleared = await prepare(await workbookWithChange(10, "__CLEAR__"));
    expect(cleared.preview).toMatchObject({ changed: 1, invalid: 0 });
    expect(cleared.updates[0].input.picName).toBeNull();
  });
});
