import ExcelJS from "exceljs";
import { Readable } from "node:stream";

export type ImportKind = "activities" | "vm-assets";

export const importDefinitions = {
  activities: {
    title: "Kegiatan CTIS",
    headers: [
      "source_code", "title", "activity_type", "starts_at_wib", "ends_at_wib",
      "pic_name", "method", "status", "stakeholder_codes", "stakeholder_ids", "stakeholder_names",
      "description", "location", "meeting_url", "result_notes",
    ],
    required: [
      "title", "activity_type", "starts_at_wib", "ends_at_wib",
      "pic_name", "method", "status",
    ],
  },
  "vm-assets": {
    title: "Inventaris VM",
    headers: [
      "asset_code", "name", "hostname", "ip_address", "username",
      "operating_system", "hypervisor", "environment",
      "v_cpu", "ram_gb", "storage_gb", "status", "location", "owner", "notes",
    ],
    required: ["name"],
  },
} as const;

export const maxImportFileBytes = 2 * 1024 * 1024;
export const maxImportRows = 500;

export class SpreadsheetImportError extends Error {
  constructor(
    readonly status: 400 | 409 | 413 | 422 | 503,
    readonly code: string,
  ) {
    super(code);
  }
}

export type SpreadsheetRow = { row: number; values: Record<string, string> };
export type SpreadsheetRowResult = {
  row: number;
  code: string | null;
  name: string | null;
  errors: string[];
};

function formatCell(value: unknown, dateField: boolean, date1904: boolean): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    return dateField ? value.toISOString().slice(0, 16).replace("T", " ") : value.toISOString();
  }
  if (dateField && typeof value === "number") {
    if (!Number.isFinite(value) || value < 1 || value > 2958465) {
      throw new SpreadsheetImportError(400, "INVALID_CELL_VALUE");
    }
    const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
    return new Date(epoch + value * 86_400_000).toISOString().slice(0, 16).replace("T", " ");
  }
  if (typeof value === "object" || typeof value === "boolean") {
    throw new SpreadsheetImportError(400, "INVALID_CELL_VALUE");
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new SpreadsheetImportError(400, "INVALID_CELL_VALUE");
  }
  const text = String(value).trim();
  if (text.startsWith("=")) throw new SpreadsheetImportError(400, "FORMULAS_NOT_ALLOWED");
  return text;
}

export async function readImportSpreadsheet(
  bytes: Buffer,
  filename: string,
  kind: ImportKind,
): Promise<SpreadsheetRow[]> {
  if (bytes.length > maxImportFileBytes) throw new SpreadsheetImportError(413, "FILE_TOO_LARGE");
  const extension = filename.toLowerCase().split(".").pop();
  if (extension !== "xlsx" && extension !== "csv") {
    throw new SpreadsheetImportError(400, "UNSUPPORTED_FILE");
  }

  const workbook = new ExcelJS.Workbook();
  let sheet: ExcelJS.Worksheet | undefined;
  try {
    sheet = extension === "csv"
      ? await workbook.csv.read(Readable.from([bytes]))
      : (await workbook.xlsx.read(Readable.from([bytes]))).worksheets[0];
  } catch {
    throw new SpreadsheetImportError(400, "INVALID_FILE");
  }
  if (!sheet) throw new SpreadsheetImportError(400, "EMPTY_FILE");

  const definition = importDefinitions[kind];
  if (sheet.rowCount > maxImportRows + 1 || sheet.columnCount > definition.headers.length) {
    throw new SpreadsheetImportError(413, "IMPORT_DIMENSIONS_EXCEEDED");
  }
  const firstRow = sheet.getRow(1);
  const columns = firstRow.cellCount;
  if (columns === 0) throw new SpreadsheetImportError(400, "EMPTY_FILE");

  const headers: string[] = [];
  for (let i = 1; i <= columns; i += 1) {
    const cell = firstRow.getCell(i);
    if (cell.type === ExcelJS.ValueType.Formula) throw new SpreadsheetImportError(400, "FORMULAS_NOT_ALLOWED");
    const name = formatCell(cell.value, false, workbook.properties.date1904)
      .replace(/^\uFEFF/, "").toLowerCase().replace(/\s+/g, "_");
    if (!definition.headers.some((field) => field === name)) {
      throw new SpreadsheetImportError(400, "UNSUPPORTED_COLUMN");
    }
    if (headers.includes(name)) throw new SpreadsheetImportError(400, "DUPLICATE_COLUMN");
    headers.push(name);
  }
  if (definition.required.some((name) => !headers.includes(name))) {
    throw new SpreadsheetImportError(400, "REQUIRED_COLUMN_MISSING");
  }

  const dateFields = new Set<string>(["starts_at_wib", "ends_at_wib"]);
  const rows: SpreadsheetRow[] = [];
  for (let line = 2; line <= sheet.rowCount; line += 1) {
    const row = sheet.getRow(line);
    const values: Record<string, string> = {};
    for (let col = 1; col <= headers.length; col += 1) {
      const cell = row.getCell(col);
      if (cell.type === ExcelJS.ValueType.Formula) {
        throw new SpreadsheetImportError(400, "FORMULAS_NOT_ALLOWED");
      }
      values[headers[col - 1]] = formatCell(
        cell.value, dateFields.has(headers[col - 1]), workbook.properties.date1904,
      );
    }
    if (Object.values(values).every((value) => !value)) continue;
    rows.push({ row: line, values });
    if (rows.length > maxImportRows) throw new SpreadsheetImportError(413, "TOO_MANY_ROWS");
  }
  if (!rows.length) throw new SpreadsheetImportError(400, "EMPTY_FILE");
  return rows;
}

export async function createImportSpreadsheetTemplate(
  kind: ImportKind,
  format: "csv" | "xlsx",
): Promise<Buffer> {
  // New templates have no manually assigned identity codes. Old files remain valid.
  const headers = importDefinitions[kind].headers.filter(header => header !== "source_code" && header !== "asset_code" && header !== "stakeholder_codes");
  if (format === "csv") return Buffer.from(headers.join(",") + "\r\n", "utf8");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(importDefinitions[kind].title);
  sheet.addRow([...headers]);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const [index, header] of headers.entries()) {
    const column = sheet.getColumn(index + 1);
    column.width = Math.max(19, header.length + 4);
    sheet.getCell(1, index + 1).fill = {
      type: "pattern", pattern: "solid", fgColor: { argb: "FFDBE9E4" },
    };
    sheet.getCell(1, index + 1).font = {
      bold: true, color: { argb: "FF254536" },
    };
  }
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

  const readme = workbook.addWorksheet("Panduan");
  const messages = kind === "activities"
    ? [
      "Wajib: title, activity_type, starts_at_wib, ends_at_wib, pic_name, method, status.",
      "Waktu WIB: YYYY-MM-DD HH:mm. Contoh: 2026-11-19 09:30.",
      "activity_type: gunakan nama unik atau ID pilihan aktif pada Administrasi > Master Data.",
      "method: ONLINE / OFFLINE / HYBRID; status: SCHEDULED / ONGOING / COMPLETED / CANCELLED.",
      "stakeholder_ids atau stakeholder_names: pilih salah satu kolom; pisahkan beberapa nilai dengan titik koma (;).",
      "Identitas sumber otomatis dari judul, waktu mulai/selesai dan PIC. source_code eksternal pada file lama tetap didukung.",
    ] : [
      "Wajib: name. Hostname disarankan agar identitas VM lebih jelas.",
      "Tanpa asset_code, impor menolak hostname yang sudah ada (atau nama jika hostname kosong). Kode inventaris eksternal lama tetap didukung.",
      "operating_system, hypervisor, environment: pakai nama unik atau ID pilihan aktif dari Master Data.",
      "Jangan memasukkan password, token API, private key, atau kredensial rahasia.",
      "v_cpu harus bilangan bulat; ram_gb dan storage_gb menggunakan angka desimal dengan titik.",
    ];
  readme.getColumn(1).width = 112;
  readme.addRow(["Petunjuk Pengisian Template JUSTCTIS HUB"]);
  readme.getCell("A1").font = { bold: true, size: 15 };
  for (const line of messages) readme.addRow([line]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
