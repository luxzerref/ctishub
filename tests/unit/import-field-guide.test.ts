import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { createStakeholderImportTemplate } from "@/modules/stakeholders/import";
import { createImportSpreadsheetTemplate, readImportSpreadsheet, type ImportKind } from "@/modules/admin/import/spreadsheet";

async function load(bytes: Buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.read(Readable.from([bytes]));
  return workbook;
}

describe("XLSX import field dictionary", () => {
  it.each([
    ["stakeholders", ["name", "status", "sector_code", "stakeholder_type"], 14],
    ["activities", ["title", "activity_type", "starts_at_wib", "status"], 14],
    ["vm-assets", ["name"], 15],
  ] as const)("documents every emitted header in %s, with required and optional colors", async (kind, required, count) => {
    const workbook = await load(kind === "stakeholders" ? await createStakeholderImportTemplate("xlsx") : await createImportSpreadsheetTemplate(kind, "xlsx"));
    const data = workbook.worksheets[0];
    const guide = workbook.getWorksheet("Panduan")!;
    const headers = Array.from({ length: data.getRow(1).cellCount }, (_, i) => String(data.getCell(1, i + 1).value));
    expect(headers).toHaveLength(count);
    const titleRow = guide.getColumn(1).values.findIndex(value => value === "Kolom (header Excel)");
    expect(titleRow).toBeGreaterThan(0);
    const mandatory: readonly string[] = required;
    for (const [i, field] of headers.entries()) {
      const row = guide.getRow(titleRow + i + 1);
      expect(row.getCell(1).value).toBe(field);
      expect(String(row.getCell(2).value).length).toBeGreaterThan(2);
      expect(row.getCell(3).value).toBe(mandatory.includes(field) ? "WAJIB" : "Opsional");
      expect(String(row.getCell(4).value).length).toBeGreaterThan(12);
      expect(String(row.getCell(5).value)).toContain("Contoh:");
      expect(row.getCell(5).alignment.wrapText).toBe(true);
      expect(row.height).toBeGreaterThanOrEqual(42);
      const color = data.getCell(1, i + 1).fill;
      expect(color).toMatchObject({ fgColor: { argb: mandatory.includes(field) ? "FFF5DCE0" : "FFDBE9E4" } });
      expect(data.getCell(1, i + 1).note).toBeTruthy();
    }
    expect(guide.getColumn(1).values.toString()).toContain(kind === "stakeholders" ? "Data asli dimulai pada baris 2" : "Isi data asli mulai baris 3");
    if (kind === "stakeholders") {
      expect(data.rowCount).toBe(1);
      expect(data.getColumn(headers.indexOf("implemented_at") + 1).numFmt).toBe("0");
      expect(guide.getColumn(4).values.toString()).toContain("Infrastruktur Informasi Vital (IIV)");
    }
  });
  it("uses a live reference example when the dropdown has choices", async () => {
    const bytes = await createImportSpreadsheetTemplate("vm-assets", "xlsx", [
      { category: "vm_environment", id: "env1", code: "QA", label: "QA Custom" },
    ]);
    const wb = await load(bytes);
    expect(wb.getWorksheet("Panduan")!.getColumn(5).values.toString()).toContain("Contoh: QA Custom");
    await expect(readImportSpreadsheet(bytes, "template.xlsx", "vm-assets")).rejects.toMatchObject({ code: "ONLY_EXAMPLE_ROWS" });
  });
  it.each(["activities", "vm-assets"] as ImportKind[])("keeps CSV free of guide and example markers: %s", async kind => {
    const csv = (await createImportSpreadsheetTemplate(kind, "csv")).toString();
    expect(csv.split("\r\n").filter(Boolean)).toHaveLength(1);
    expect(csv).not.toContain("row_type");
    expect(csv).not.toContain("Panduan");
  });
  it("keeps stakeholder CSV free of instructions", async () => {
    const csv = (await createStakeholderImportTemplate("csv")).toString();
    expect(csv.split("\r\n").filter(Boolean)).toHaveLength(1);
    expect(csv).toContain("name,status,sector_code");
    expect(csv).not.toContain("Panduan");
  });
});
