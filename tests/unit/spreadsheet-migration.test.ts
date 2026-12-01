import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  vmAsset: { findMany: vi.fn() },
  ctisActivity: { findMany: vi.fn() },
  stakeholder: { findMany: vi.fn() },
  referenceOption: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  createImportSpreadsheetTemplate, readImportSpreadsheet, SpreadsheetImportError, exampleNames, maxImportRows,
} from "@/modules/admin/import/spreadsheet";
import { createImportPreviewTicket, assertImportPreviewTicket } from "@/modules/admin/import/preview-ticket";
import { wibDateTimeToIso, prepareSpreadsheetImport, commitSpreadsheetImport } from "@/modules/admin/import/service";
import { GET, POST } from "@/app/api/v1/admin/import/[kind]/route";

const migrationPath = fileURLToPath(new URL(
  "../../prisma/migrations/20261119093000_activity_import_code/migration.sql",
  import.meta.url,
));

const activityHeaders = [
  "source_code", "title", "activity_type", "starts_at_wib", "ends_at_wib",
  "pic_name", "method", "status", "stakeholder_codes", "description",
  "location", "meeting_url", "result_notes",
];

describe("CTIS secure bulk import", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXTAUTH_SECRET", "strong-preview-signing-secret-test-only-123");
    db.vmAsset.findMany.mockResolvedValue([]);
    db.ctisActivity.findMany.mockResolvedValue([]);
    db.stakeholder.findMany.mockResolvedValue([]);
    db.referenceOption.findMany.mockResolvedValue([]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("adds only a nullable unique code to prevent accidental duplicate activities", () => {
    const sql = readFileSync(migrationPath, "utf8");
    expect(sql).toContain('ADD COLUMN "importCode" TEXT');
    expect(sql).toContain('CREATE UNIQUE INDEX "ctis_activities_importCode_key"');
    expect(sql).not.toMatch(/\b(DROP|TRUNCATE|DELETE|UPDATE)\b/i);
  });

  it("converts strict WIB date-times to UTC, including date boundaries", () => {
    expect(wibDateTimeToIso("2026-11-19 09:30")).toBe("2026-11-19T02:30:00.000Z");
    expect(wibDateTimeToIso("15-12-2026 09.00 WIB")).toBe("2026-12-15T02:00:00.000Z");
    expect(wibDateTimeToIso("15-12-2026 02.00 WIB")).toBe("2026-12-14T19:00:00.000Z");
    expect(() => wibDateTimeToIso("30-02-2026 09.00 WIB")).toThrow(SpreadsheetImportError);
    expect(() => wibDateTimeToIso("15-12-2026 25.00 WIB")).toThrow(SpreadsheetImportError);
    expect(() => wibDateTimeToIso("15-12-2026 09.00 WITA")).toThrow(SpreadsheetImportError);
    expect(wibDateTimeToIso("2026-11-19 02:00")).toBe("2026-11-18T19:00:00.000Z");
    expect(() => wibDateTimeToIso("2026-02-30 09:00")).toThrow(SpreadsheetImportError);
    expect(() => wibDateTimeToIso("19/11/2026 09:00")).toThrow(SpreadsheetImportError);
  });

  it("parses CSV with required columns and stable source row numbers", async () => {
    const csv = activityHeaders.join(",") + "\n" +
      "ACT-0001,Koordinasi,BIMTEK,2026-11-19 09:00,2026-11-19 10:00,CTIS,OFFLINE,SCHEDULED,,,,,\n";
    const rows = await readImportSpreadsheet(Buffer.from(csv), "kegiatan.csv", "activities");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ row: 2, values: {
      source_code: "ACT-0001", starts_at_wib: "2026-11-19 09:00",
    } });
  });

  it("rejects unexpected columns, formulas and missing required headers", async () => {
    const badColumn = Buffer.from("asset_code,name,password\nVM-01,VM,secret");
    await expect(readImportSpreadsheet(badColumn, "vm.csv", "vm-assets"))
      .rejects.toMatchObject({ code: "UNSUPPORTED_COLUMN" });

    const missing = Buffer.from("asset_code\nVM-01\n");
    await expect(readImportSpreadsheet(missing, "vm.csv", "vm-assets"))
      .rejects.toMatchObject({ code: "REQUIRED_COLUMN_MISSING" });

    const formula = Buffer.from("asset_code,name\nVM-01,=1+2\n");
    await expect(readImportSpreadsheet(formula, "vm.csv", "vm-assets"))
      .rejects.toMatchObject({ code: "FORMULAS_NOT_ALLOWED" });
  });

  it("exports Excel templates with machine-readable fields and a separate guide", async () => {
    const bytes = await createImportSpreadsheetTemplate("vm-assets", "xlsx");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.read(Readable.from([bytes]));
    const sheet = wb.worksheets[0];
    expect(sheet.getCell("A1").value).toBe("name");
    expect(sheet.getCell("B1").value).toBe("hostname");
    expect(wb.getWorksheet("Panduan")).toBeTruthy();
  });

  it("downloads live Master Data dropdowns, fixed enums, and a marked example in both XLSX templates", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor: {
      id: "admin-1", email: "admin@example.invalid", fullName: "Admin", permissions: new Set<string>(),
    } });
    for (const kind of ["activities", "vm-assets"] as const) {
      db.referenceOption.findMany.mockResolvedValue(kind === "activities" ? [
        { category: "activity_type", id: "activity-1", code: "BIMTEK", label: "Bimbingan Teknis" },
      ] : [
        { category: "vm_operating_system", id: "os-1", code: "LINUX", label: "Linux" },
        { category: "vm_hypervisor", id: "hv-1", code: "PROXMOX", label: "Proxmox" },
        { category: "vm_environment", id: "env-1", code: "PRODUCTION", label: "Production" },
      ]);
      const response = await GET(new Request("http://localhost/api/v1/admin/import/" + kind + "?format=xlsx"),
        { params: Promise.resolve({ kind }) });
      expect(response.status).toBe(200);
      const bytes = Buffer.from(await response.arrayBuffer());
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.read(Readable.from([bytes]));
      const sheet = wb.worksheets[0];
      const column = (field: string) => {
        for (let i = 1; i <= sheet.getRow(1).cellCount; i++) {
          if (sheet.getCell(1, i).value === field) return i;
        }
        throw new Error("Missing column: " + field);
      };
      expect(sheet.getCell("A2").value).toBe(exampleNames[kind]);
      if (kind === "activities") {
        expect(sheet.getCell(2, column("starts_at_wib")).value).toBe("15-12-2026 09.00 WIB");
        expect(sheet.getCell(3, column("method")).dataValidation.allowBlank).toBe(true);
        // XLSX round-tripping may omit false-valued allowBlank attributes.
        // An omitted flag is equivalent to false; true must still fail.
        for (const field of ["activity_type", "status"]) {
          expect(sheet.getCell(3, column(field)).dataValidation.allowBlank ?? false).toBe(false);
        }
        const guide = wb.getWorksheet("Panduan");
        const guidance = (guide?.getColumn(1).values ?? []).toString();
        for (const status of ["SCHEDULED (Terjadwal)", "ONGOING (Berlangsung)", "COMPLETED (Selesai)", "CANCELLED (Dibatalkan)"]) expect(guidance).toContain(status);
      }
      expect(sheet.getCell(2, column("row_type")).value).toBe("CONTOH");
      const fields = kind === "activities" ? ["activity_type", "method", "status"] :
        ["operating_system", "hypervisor", "environment", "status"];
      for (const field of fields) {
        expect(sheet.getCell(3, column(field)).dataValidation).toMatchObject({ type: "list", formulae: ["CTIS_" + field], showErrorMessage: true });
        expect(sheet.getCell(maxImportRows + 2, column(field)).dataValidation.type).toBe("list");
      }
      expect(wb.getWorksheet("Pilihan Master Data")?.getCell("A2").value)
        .toBe(kind === "activities" ? "Bimbingan Teknis" : "Linux");
      await expect(readImportSpreadsheet(bytes, "template.xlsx", kind)).rejects.toMatchObject({ code: "ONLY_EXAMPLE_ROWS" });
      // Fill an actual row without touching the sample. The parser keeps the
      // genuine row number, and the service never receives the sample.
      sheet.getCell("A3").value = "Data nyata";
      if (kind === "activities") {
        for (const field of ["activity_type", "starts_at_wib", "ends_at_wib", "pic_name", "method", "status"]) {
          sheet.getCell(3, column(field)).value = sheet.getCell(2, column(field)).value;
        }
      }
      const filled = Buffer.from(await wb.xlsx.writeBuffer());
      const rows = await readImportSpreadsheet(filled, "filled.xlsx", kind);
      expect(rows).toHaveLength(1);
      expect(rows[0].row).toBe(3);
      expect(rows[0].values[kind === "activities" ? "title" : "name"]).toBe("Data nyata");
      const prepared = await prepareSpreadsheetImport(kind, rows);
      expect(prepared).toMatchObject({ valid: 1, invalid: 0 });
      expect(prepared.candidates).toHaveLength(1);
      expect(prepared.rows[0].row).toBe(3);

      sheet.getCell("A2").value = "Edited example";
      await expect(readImportSpreadsheet(Buffer.from(await wb.xlsx.writeBuffer()), "edited.xlsx", kind))
        .rejects.toMatchObject({ code: "EXAMPLE_MARKER_MISMATCH" });
    }
  });

  it("keeps real data on row 2 of old templates and ignores examples moved by sorting", async () => {
    const legacy = await readImportSpreadsheet(Buffer.from("name,hostname\nReal VM,real-host\n"), "vm.csv", "vm-assets");
    expect(legacy).toMatchObject([{ row: 2, values: { name: "Real VM" } }]);
    const marked = Buffer.from("name,hostname,row_type\nReal VM,real-host,\n" + exampleNames["vm-assets"] + ",vm-contoh-01,CONTOH\n");
    const rows = await readImportSpreadsheet(marked, "vm.csv", "vm-assets");
    expect(rows).toHaveLength(1);
    expect(rows[0].row).toBe(2);
    await expect(readImportSpreadsheet(Buffer.from("name,row_type\nReal VM,CONTOH\n"), "vm.csv", "vm-assets"))
      .rejects.toMatchObject({ code: "EXAMPLE_MARKER_MISMATCH" });
    await expect(readImportSpreadsheet(Buffer.from("name,row_type\n" + exampleNames["vm-assets"] + ",\n"), "vm.csv", "vm-assets"))
      .rejects.toMatchObject({ code: "EXAMPLE_MARKER_MISMATCH" });
  });

  it("allows 500 actual data rows plus the example, not 501 actual records", async () => {
    const header = "name,row_type\n" + exampleNames["vm-assets"] + ",CONTOH\n";
    const real = Array.from({ length: maxImportRows }, (_, i) => "VM " + (i + 1) + ",").join("\n") + "\n";
    expect(await readImportSpreadsheet(Buffer.from(header + real), "vm.csv", "vm-assets")).toHaveLength(maxImportRows);
    await expect(readImportSpreadsheet(Buffer.from(header + real + "Extra,\n"), "vm.csv", "vm-assets"))
      .rejects.toMatchObject({ status: 413 });
  });

  it("revalidates pasted VM statuses on the server", async () => {
    const report = await prepareSpreadsheetImport("vm-assets", [{ row: 3, values: { name: "VM A", status: "invalid-status" } }]);
    expect(report).toMatchObject({ valid: 0, invalid: 1 });
    expect(report.rows[0].errors).toContain("INVALID_VM_STATUS");
  });

  it("signs preview for the exact file, module and actor with an expiration", () => {
    const bytes = Buffer.from("asset_code,name\nVM-01,VM CTIS\n");
    const token = createImportPreviewTicket("vm-assets", "admin-1", bytes);
    expect(() => assertImportPreviewTicket(token, "vm-assets", "admin-1", bytes)).not.toThrow();
    expect(() => assertImportPreviewTicket(token, "vm-assets", "admin-2", bytes))
      .toThrowError("PREVIEW_EXPIRED_OR_CHANGED");
    expect(() => assertImportPreviewTicket(token, "activities", "admin-1", bytes))
      .toThrowError("PREVIEW_EXPIRED_OR_CHANGED");
    expect(() => assertImportPreviewTicket(token, "vm-assets", "admin-1", Buffer.from("tampered")))
      .toThrowError("PREVIEW_EXPIRED_OR_CHANGED");
    expect(() => assertImportPreviewTicket(token + "x", "vm-assets", "admin-1", bytes))
      .toThrowError("INVALID_PREVIEW_TOKEN");
  });

  it("denies unauthenticated template and import before parsing any spreadsheet", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const context = { params: Promise.resolve({ kind: "activities" }) };
    const template = await GET(new Request("http://localhost/api/v1/admin/import/activities"), context);
    expect(template.status).toBe(401);
    const response = await POST(new Request("http://localhost/api/v1/admin/import/activities", {
      method: "POST", body: "fake",
    }), context);
    expect(response.status).toBe(401);
    expect(requireServerPermission).toHaveBeenCalledWith("activities:import");
    expect(requireServerPermission).toHaveBeenCalledWith("activities:create");
  });

  it("does not permit import when user can create but cannot import", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: false, status: 403 })
      .mockResolvedValueOnce({
        ok: true, actor: {
          id: "operator", email: "operator@example.invalid", fullName: "Operator",
          permissions: new Set<string>(),
        },
      });
    const response = await POST(new Request("http://localhost", {
      method: "POST", body: "{}",
    }), { params: Promise.resolve({ kind: "vm-assets" }) });
    expect(response.status).toBe(403);
  });
  it("previews valid VM inventory without mutating the database", async () => {
    db.referenceOption.findMany.mockResolvedValue([
      { category: "vm_environment", code: "PRODUCTION" },
      { category: "vm_hypervisor", code: "PROXMOX" },
      { category: "vm_operating_system", code: "LINUX" },
    ]);
    const result = await prepareSpreadsheetImport("vm-assets", [{
      row: 2, values: {
        asset_code: "VM-001", name: "VM CTIS",
        environment: "PRODUCTION", hypervisor: "PROXMOX", operating_system: "LINUX",
      },
    }]);
    expect(result).toMatchObject({ valid: 1, invalid: 0 });
    expect(result.candidates).toHaveLength(1);
  });

  it("rejects duplicates and unregistered master data before the import", async () => {
    db.vmAsset.findMany.mockResolvedValue([{ assetCode: "VM-001" }]);
    db.referenceOption.findMany.mockResolvedValue([
      { category: "vm_environment", code: "PRODUCTION" },
    ]);
    const result = await prepareSpreadsheetImport("vm-assets", [
      { row: 2, values: { asset_code: "VM-001", name: "VM A", environment: "PRODUCTION" } },
      { row: 3, values: { asset_code: "VM-001", name: "VM B", environment: "NOT_REGISTERED" } },
    ]);
    expect(result.valid).toBe(0);
    expect(result.invalid).toBe(2);
    expect(result.rows[0].errors).toContain("DUPLICATE_CODE");
    expect(result.rows[1].errors).toContain("DUPLICATE_FILE_CODE");
    expect(result.rows[1].errors).toContain("UNKNOWN_REFERENCE");
  });

  it("requires only the four activity fields and preserves absent planning details as null", async () => {
    db.referenceOption.findMany.mockResolvedValue([{ category: "activity_type", code: "BIMTEK", label: "Bimbingan Teknis" }]);
    const bytes = Buffer.from("title,activity_type,starts_at_wib,status\nKoordinasi,Bimbingan Teknis,15-12-2026 09.00 WIB,SCHEDULED\n");
    const rows = await readImportSpreadsheet(bytes, "minimum.csv", "activities");
    const report = await prepareSpreadsheetImport("activities", rows);
    expect(report).toMatchObject({ valid: 1, invalid: 0 });
    expect(report.candidates[0]).toMatchObject({ input: {
      title: "Koordinasi", activityType: "BIMTEK", startsAt: new Date("2026-12-15T02:00:00Z"),
      endsAt: null, picName: null, method: null, status: "SCHEDULED",
    } });
    const oldFormat = await prepareSpreadsheetImport("activities", [{ row: 2, values: {
      ...rows[0].values, starts_at_wib: "2026-12-15 09:00",
    } }]);
    expect(oldFormat.candidates[0].code).toBe(report.candidates[0].code);
    db.ctisActivity.findMany.mockResolvedValue([{ importCode: null, title: "Koordinasi",
      startsAt: new Date("2026-12-15T02:00:00Z"), endsAt: null, picName: null }]);
    const duplicate = await prepareSpreadsheetImport("activities", rows);
    expect(duplicate.rows[0].errors).toContain("DUPLICATE_CODE");
    db.ctisActivity.findMany.mockResolvedValue([]);
    const invalidOverrides: Array<Record<string, string>> = [
      { status: "" }, { title: "" }, { activity_type: "" }, { starts_at_wib: "" },
      { ends_at_wib: "15-12-2026 08.00 WIB" }, { method: "OTHER" },
    ];
    for (const override of invalidOverrides) {
      const invalid = await prepareSpreadsheetImport("activities", [{ row: 2, values: { ...rows[0].values, ...override } }]);
      expect(invalid).toMatchObject({ valid: 0, invalid: 1 });
    }
    await expect(readImportSpreadsheet(Buffer.from("title,activity_type,starts_at_wib\nKoordinasi,BIMTEK,15-12-2026 09.00 WIB\n"), "missing.csv", "activities"))
      .rejects.toMatchObject({ code: "REQUIRED_COLUMN_MISSING" });
  });

  it("resolves activity stakeholder codes to existing active IDs", async () => {
    db.stakeholder.findMany.mockResolvedValue([
      { id: "stakeholder-1", code: "STK-001" },
      { id: "stakeholder-2", code: "STK-002" },
    ]);
    db.referenceOption.findMany.mockResolvedValue([
      { category: "activity_type", code: "BIMTEK" },
    ]);
    const result = await prepareSpreadsheetImport("activities", [{
      row: 2, values: {
        source_code: "KEG-001", title: "Koordinasi",
        activity_type: "BIMTEK", starts_at_wib: "2026-11-19 09:00",
        ends_at_wib: "2026-11-19 10:00", pic_name: "Operator",
        method: "OFFLINE", status: "SCHEDULED",
        stakeholder_codes: "STK-001;STK-002",
      },
    }]);
    expect(result).toMatchObject({ valid: 1, invalid: 0 });
    const item = result.candidates[0];
    expect(item.kind).toBe("activities");
    if (item.kind === "activities") {
      expect(item.input.stakeholderIds).toEqual(["stakeholder-1", "stakeholder-2"]);
    }
  });

  it("accepts VM names and Master Data labels without manually assigned codes", async () => {
    db.referenceOption.findMany.mockResolvedValue([
      { id: "env-1", category: "vm_environment", code: "PRODUCTION", label: "Production" },
    ]);
    const rows = [{ row: 2, values: { name: "VM CTIS", hostname: "ctis01", environment: "Production" } }];
    const result = await prepareSpreadsheetImport("vm-assets", rows);
    expect(result).toMatchObject({ valid: 1, invalid: 0 });
    expect(result.candidates[0]).toMatchObject({ autoIdentity: true, input: { environment: "PRODUCTION" } });
    const replay = await prepareSpreadsheetImport("vm-assets", [...rows, { ...rows[0], row: 3 }]);
    expect(replay.rows[1].errors).toContain("DUPLICATE_FILE_CODE");
  });

  it("keeps commit disabled until the staging operator opts in", async () => {
    vi.stubEnv("CTIS_IMPORT_WRITES_ENABLED", "false");
    await expect(commitSpreadsheetImport("vm-assets", [], "operator"))
      .rejects.toMatchObject({ code: "IMPORT_WRITES_DISABLED", status: 503 });
  });

});
