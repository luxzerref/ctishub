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
  createImportSpreadsheetTemplate, readImportSpreadsheet, SpreadsheetImportError,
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
