import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    stakeholder: { findMany: vi.fn() },
    sector: { findMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  exportStakeholdersForBulkUpdate,
  prepareStakeholderBulkUpdate,
} from "@/modules/stakeholders/bulk-update";

const record = {
  id: "stakeholder-1", code: "SH0001", version: 3,
  name: "Contoh Organisasi", legalName: "Contoh Organisasi Resmi",
  sectorSupervisorCode: null, status: "active", stakeholderType: "ORG001",
  picName: "PIC Dummy", submittedAt: new Date("2023-01-01T00:00:00.000Z"),
  submittedAtPrecision: "year", implementedAt: new Date("2024-09-17T00:00:00.000Z"),
  implementedAtPrecision: "day", notes: null,
  primaryContact: null, email: null, phone: null, website: null,
  sector: { id: "sector-1", code: "SKT001" },
  ownershipOption: null, subsectorOption: null, parentStakeholder: null,
};

async function workbookWithChange(column: number, value: string | number) {
  vi.mocked(prisma.stakeholder.findMany).mockResolvedValueOnce([record] as never);
  const exported = await exportStakeholdersForBulkUpdate(1);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(exported as never);
  const sheet = book.getWorksheet("Update Stakeholder");
  if (!sheet) throw new Error("Missing sheet");
  sheet.getRow(2).getCell(column).value = value;
  return Buffer.from(await book.xlsx.writeBuffer());
}

async function prepare(bytes: Buffer) {
  vi.mocked(prisma.stakeholder.findMany)
    .mockResolvedValueOnce([record] as never)
    .mockResolvedValueOnce([] as never);
  vi.mocked(prisma.sector.findMany).mockResolvedValueOnce([record.sector] as never);
  return prepareStakeholderBulkUpdate(bytes, "ctis-update.xlsx");
}

describe("Update-only Stakeholder XLSX", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exports current data with stable identity, version, directions and dropdown options", async () => {
    vi.mocked(prisma.stakeholder.findMany).mockResolvedValueOnce([record] as never);
    const buffer = await exportStakeholdersForBulkUpdate(1);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never);
    const sheet = workbook.getWorksheet("Update Stakeholder");
    expect(sheet).toBeDefined();
    expect(sheet?.getCell("A2").value).toBe("stakeholder-1");
    expect(sheet?.getCell("B2").value).toBe("SH0001");
    expect(sheet?.getCell("C2").value).toBe(3);
    expect(sheet?.getCell("M2").value).toBe("2023");
    expect(sheet?.getCell("N2").value).toBe("2024-09-17");
    expect(String(sheet?.getCell("P2").value ?? "")).toBe("");
    expect(workbook.getWorksheet("Petunjuk")).toBeDefined();
    expect(sheet?.getCell("P2").dataValidation.formulae)
      .toEqual(['"D34,D41,D42,D43,D44,INT"']);
  });

  it("previews a single Pembina Sektor change without recreating records", async () => {
    const bytes = await workbookWithChange(16, "D41");
    const result = await prepare(bytes);
    expect(result.preview).toMatchObject({ changed: 1, unchanged: 0, invalid: 0 });
    expect(result.preview.rows[0].changes).toEqual([
      { field: "pembina_sektor", from: "", to: "D41" },
    ]);
    expect(result.updates).toMatchObject([{ id: "stakeholder-1", version: 3,
      input: { sectorSupervisorCode: "D41" } }]);
  });

  it("previews Internal Uker BSSN as an update-only supervisor change", async () => {
    const bytes = await workbookWithChange(16, "INT");
    const result = await prepare(bytes);
    expect(result.preview).toMatchObject({ changed: 1, unchanged: 0, invalid: 0 });
    expect(result.preview.rows[0].changes).toEqual([
      { field: "pembina_sektor", from: "", to: "INT" },
    ]);
    expect(result.updates[0].input.sectorSupervisorCode).toBe("INT");
  });

  it("rejects unknown directorates, stale versions and codes that do not match IDs", async () => {
    const invalid = await prepare(await workbookWithChange(16, "D99"));
    expect(invalid.preview).toMatchObject({ invalid: 1, changed: 0 });
    const stale = await prepare(await workbookWithChange(3, 2));
    expect(stale.preview.rows[0].errors).toContain("VERSION_CONFLICT");
    const renamed = await prepare(await workbookWithChange(2, "SH7777"));
    expect(renamed.preview.rows[0].errors).toContain("CODE_MISMATCH");
  });

  it("never silently deletes a previously populated value when an Excel cell is blank", async () => {
    const blanked = await prepare(await workbookWithChange(11, ""));
    expect(blanked.preview).toMatchObject({ changed: 0, unchanged: 1, invalid: 0 });
    expect(blanked.updates).toHaveLength(0);
  });

  it("allows an explicit __CLEAR__ for optional fields", async () => {
    const cleared = await prepare(await workbookWithChange(11, "__CLEAR__"));
    expect(cleared.preview).toMatchObject({ changed: 1, invalid: 0 });
    expect(cleared.updates[0].input.picName).toBeNull();
  });
});
