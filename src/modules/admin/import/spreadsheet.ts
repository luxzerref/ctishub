import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { activityMethods, activityStatuses } from "@/modules/activities/contract";
import { resolveReferenceAlias, type ReferenceLookupChoice } from "@/modules/reference/resolve";

export type ImportKind = "activities" | "vm-assets";

export const importDefinitions = {
  activities: {
    title: "Kegiatan CTIS",
    headers: [
      "source_code", "title", "activity_type", "starts_at_wib", "ends_at_wib",
      "pic_name", "method", "status", "stakeholder_codes", "stakeholder_ids", "stakeholder_names",
      "description", "location", "meeting_url", "result_notes", "row_type",
    ],
    required: [
      "title", "activity_type", "starts_at_wib", "status",
    ],
  },
  "vm-assets": {
    title: "Inventaris VM",
    headers: [
      "asset_code", "name", "hostname", "ip_address", "username",
      "operating_system", "hypervisor", "environment",
      "v_cpu", "ram_gb", "storage_gb", "status", "location", "owner", "notes", "row_type",
    ],
    required: ["name"],
  },
} as const;

export const maxImportFileBytes = 2 * 1024 * 1024;
export const maxImportRows = 500;
export const vmImportStatuses = ["running", "maintenance", "stopped", "active"] as const;
export const exampleNames: Record<ImportKind, string> = {
  activities: "[CONTOH - DIABAIKAN] Koordinasi CTIS",
  "vm-assets": "[CONTOH - DIABAIKAN] VM CTIS",
};
export type TemplateReference = ReferenceLookupChoice & { category: string };

// Prefer a unique human-readable name; use a preferred alias or canonical
// reference only when necessary to resolve an ambiguous name.
function templateChoices(references: readonly TemplateReference[], category: string): string[] {
  const choices = references.filter(row => row.category === category && row.isActive !== false);
  return choices.flatMap(row => {
    const value = [row.label, row.importAlias, row.code, row.id]
      .find(candidate => candidate && resolveReferenceAlias(candidate, choices) === row.code);
    return value ? [value] : [];
  }).sort((a, b) => a.localeCompare(b, "id-ID"));
}

function exampleRow(kind: ImportKind, choices: Record<string, string[]>): Record<string, string> {
  const exampleType = { row_type: "CONTOH" };
  return kind === "activities" ? {
    ...exampleType, title: exampleNames[kind], activity_type: choices.activity_type?.[0] ?? "",
    starts_at_wib: "15-12-2026 09.00 WIB", ends_at_wib: "15-12-2026 10.30 WIB",
    pic_name: "PIC Contoh", method: "OFFLINE", status: "SCHEDULED",
    description: "Contoh pengisian; baris ini tidak diimpor.", location: "Ruang Rapat Contoh",
  } : {
    ...exampleType, name: exampleNames[kind], hostname: "vm-contoh-01",
    ip_address: "192.0.2.10", username: "demo-user",
    operating_system: choices.operating_system?.[0] ?? "",
    hypervisor: choices.hypervisor?.[0] ?? "", environment: choices.environment?.[0] ?? "",
    v_cpu: "4", ram_gb: "8", storage_gb: "100", status: "running",
    location: "Lokasi Contoh", owner: "Tim Contoh", notes: "Contoh pengisian; baris ini tidak diimpor.",
  };
}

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
  if (sheet.rowCount > maxImportRows + 2 || sheet.columnCount > definition.headers.length) {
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
  let examples = 0;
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
    // Never use the row number alone: sorting or deleting the example must
    // not discard a genuine record. Both markers must agree.
    const marker = (values.row_type || "").toUpperCase();
    const name = values[kind === "activities" ? "title" : "name"];
    const exampleName = name?.toLowerCase() === exampleNames[kind].toLowerCase();
    if (marker === "CONTOH" && exampleName) {
      examples += 1;
      continue;
    }
    if (marker === "CONTOH" || exampleName) {
      throw new SpreadsheetImportError(400, "EXAMPLE_MARKER_MISMATCH");
    }
    if (marker && marker !== "DATA") {
      throw new SpreadsheetImportError(400, "INVALID_ROW_TYPE");
    }
    rows.push({ row: line, values });
    if (rows.length > maxImportRows) throw new SpreadsheetImportError(413, "TOO_MANY_ROWS");
  }
  if (!rows.length) throw new SpreadsheetImportError(400, examples ? "ONLY_EXAMPLE_ROWS" : "EMPTY_FILE");
  return rows;
}

export async function createImportSpreadsheetTemplate(
  kind: ImportKind,
  format: "csv" | "xlsx",
  references: readonly TemplateReference[] = [],
): Promise<Buffer> {
  // New templates have no manually assigned identity codes. Old files remain valid.
  const headers = importDefinitions[kind].headers.filter(header => header !== "source_code" && header !== "asset_code" && header !== "stakeholder_codes");
  // CSV remains a plain legacy-compatible template; only XLSX has the example
  // and Excel validation lists.
  if (format === "csv") return Buffer.from(headers.filter(header => header !== "row_type").join(",") + "\r\n", "utf8");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(importDefinitions[kind].title);
  sheet.addRow([...headers]);
  const choices: Record<string, string[]> = kind === "activities" ? {
    activity_type: templateChoices(references, "activity_type"),
    method: [...activityMethods], status: [...activityStatuses],
  } : {
    operating_system: templateChoices(references, "vm_operating_system"),
    hypervisor: templateChoices(references, "vm_hypervisor"),
    environment: templateChoices(references, "vm_environment"),
    status: [...vmImportStatuses],
  };
  const example = exampleRow(kind, choices);
  const dummy = sheet.addRow(headers.map(header => example[header] ?? ""));
  dummy.height = 32;
  for (let col = 1; col <= headers.length; col++) {
    const cell = dummy.getCell(col);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF1CE" } };
    cell.font = { italic: true, color: { argb: "FF835D21" }, bold: col === 1 || headers[col - 1] === "row_type" };
    cell.alignment = { vertical: "middle", wrapText: true };
  }
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const [index, header] of headers.entries()) {
    const column = sheet.getColumn(index + 1);
    column.width = header === "title" || header === "name" ? 46 :
      ["activity_type", "operating_system", "hypervisor", "environment", "stakeholder_names", "description", "notes"].includes(header)
        ? 29 : Math.max(19, header.length + 4);
    if (["starts_at_wib", "ends_at_wib", "ip_address", "hostname", "row_type"].includes(header)) column.numFmt = "@";
    const mandatory = importDefinitions[kind].required.some(field => field === header);
    const cell = sheet.getCell(1, index + 1);
    cell.fill = {
      type: "pattern", pattern: "solid", fgColor: { argb: mandatory ? "FFF5DCE0" : "FFDBE9E4" },
    };
    cell.font = { bold: true, color: { argb: mandatory ? "FF9A4054" : "FF254536" } };
    cell.note = (mandatory ? "WAJIB DIISI. " : "Opsional. ") +
      (["starts_at_wib", "ends_at_wib"].includes(header) ? "Format: DD-MM-YYYY HH.mm WIB. Contoh: 15-12-2026 09.00 WIB." :
        header === "row_type" ? "Kosongkan untuk data asli; CONTOH hanya untuk baris dummy." : "Lihat sheet Panduan.");
  }
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

  // Named ranges avoid Excel's 255-character inline list limit. The source
  // sheet contains a snapshot of the active choices at download time.
  const lists = workbook.addWorksheet("Pilihan Master Data");
  for (const [index, [field, values]] of Object.entries(choices).entries()) {
    const sourceColumn = lists.getColumn(index + 1);
    sourceColumn.width = 32;
    lists.getCell(1, index + 1).value = field;
    lists.getCell(1, index + 1).font = { bold: true, color: { argb: "FF254536" } };
    lists.getCell(1, index + 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBE9E4" } };
    if (!values.length) continue;
    for (const [valueIndex, value] of values.entries()) lists.getCell(valueIndex + 2, index + 1).value = value;
    const rangeName = "CTIS_" + field;
    const letter = sourceColumn.letter;
    workbook.definedNames.add("'Pilihan Master Data'!$" + letter + "$2:$" + letter + "$" + (values.length + 1), rangeName);
    const inputColumn = headers.findIndex(header => header === field) + 1;
    if (!inputColumn) continue;
    // Apply to all 500 possible data rows, without restricting the example row.
    for (let row = 3; row <= maxImportRows + 2; row++) {
      sheet.getCell(row, inputColumn).dataValidation = {
        type: "list", allowBlank: !importDefinitions[kind].required.some(header => header === field),
        formulae: [rangeName], showErrorMessage: true, errorStyle: "stop",
        errorTitle: "Pilihan tidak valid", error: "Pilih nilai dari daftar yang tersedia.",
      };
    }
  }
  lists.views = [{ state: "frozen", ySplit: 1 }];

  const readme = workbook.addWorksheet("Panduan");
  const messages = kind === "activities"
    ? [
      "Wajib: title (Nama Kegiatan), activity_type (Jenis Kegiatan), starts_at_wib (Waktu Mulai), status (Status).",
      "Opsional: ends_at_wib, pic_name, method, stakeholder_ids, stakeholder_names, description, location, meeting_url, result_notes.",
      "Waktu WIB: DD-MM-YYYY HH.mm WIB. Contoh: 15-12-2026 09.00 WIB. Format lama YYYY-MM-DD HH:mm tetap diterima.",
      "Waktu selesai boleh kosong; jika diisi harus setelah waktu mulai. Jika kosong, Kalender menampilkan kegiatan pada tanggal mulai saja.",
      "PIC dan metode boleh kosong. Sistem tidak menetapkan PIC atau metode secara otomatis.",
      "activity_type: gunakan nama unik atau ID pilihan aktif pada Administrasi > Master Data.",
      "method: ONLINE = daring; OFFLINE = tatap muka; HYBRID = gabungan daring dan tatap muka.",
      "status: SCHEDULED (Terjadwal) — kegiatan sudah direncanakan dan belum dimulai.",
      "status: ONGOING (Berlangsung) — kegiatan sedang dilaksanakan dan belum selesai.",
      "status: COMPLETED (Selesai) — kegiatan sudah selesai dilaksanakan.",
      "status: CANCELLED (Dibatalkan) — kegiatan dibatalkan atau tidak jadi dilaksanakan.",
      "Status dipilih sesuai kondisi kegiatan, bukan otomatis ditentukan dari tanggal.",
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
  for (const line of [
    "Header merah muda = wajib; header hijau muda = opsional.",
    "Baris 2 (kuning) adalah CONTOH: tidak dihitung dalam preview dan tidak masuk database.",
    "Isi data asli mulai baris 3. Biarkan row_type kosong (atau DATA). Jangan mengubah sebagian penanda contoh.",
    "Jika memakai baris contoh untuk data asli, ganti nama/judul contoh DAN kosongkan row_type.",
    "Dropdown berasal dari Master Data aktif saat template diunduh. Unduh ulang setelah Master Data berubah.",
    "Jika daftar kosong, lengkapi Master Data terlebih dahulu. Server tetap memvalidasi semua data saat preview dan impor.",
    ...messages,
    ...(kind === "vm-assets" ? ["status: running / maintenance / stopped / active. Jika kosong, default impor tetap active."] : []),
  ]) {
    const row = readme.addRow([line]);
    row.getCell(1).alignment = { wrapText: true, vertical: "middle" };
    row.height = 30;
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
