import ExcelJS from "exceljs";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { parseStakeholderMutation, updateStakeholder, type StakeholderMutationInput } from "@/modules/stakeholders/mutations";
import { resolveReferenceAlias } from "@/modules/reference/resolve";
import { loadClassificationCatalog } from "@/modules/stakeholders/managed-classification-db";
import { classificationPairError, resolveClassificationAlias } from "@/modules/stakeholders/managed-classification";
import { stakeholderDateInput, type StakeholderDatePrecision } from "@/modules/stakeholders/year";

import {
  BULK_UPDATE_MAX_ROWS, BULK_UPDATE_MAX_BYTES, BULK_UPDATE_CLEAR, bulkUpdateHeaders,
  type BulkUpdateEditableColumn, type BulkUpdateRow, type BulkUpdatePreview,
} from "@/modules/stakeholders/bulk-update-contract";

export { BULK_UPDATE_MAX_BYTES } from "@/modules/stakeholders/bulk-update-contract";
type Editable = BulkUpdateEditableColumn;
const exportHeaders = bulkUpdateHeaders.filter(header => header !== "code");
type PreparedRow = { id: string; version: number; input: StakeholderMutationInput };
export type PreparedBulkUpdate = { preview: BulkUpdatePreview; updates: PreparedRow[] };

export class BulkUpdateError extends Error {
  constructor(readonly status: 400 | 409 | 413 | 422, readonly code: string) {
    super(code);
  }
}

function stringifyCell(value: ExcelJS.CellValue, dateColumn: boolean, date1904 = false): string {
  if (value == null) return "";
  if (value instanceof Date) return dateColumn ? value.toISOString().slice(0, 10) : value.toISOString();
  if (typeof value === "number") {
    if (dateColumn) {
      if (Number.isInteger(value) && value >= 1000 && value <= 9999) return String(value);
      const origin = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
      const date = new Date(origin + value * 86_400_000);
      if (Number.isNaN(date.getTime())) throw new BulkUpdateError(400, "INVALID_DATE_CELL");
      return date.toISOString().slice(0, 10);
    }
    return String(value);
  }
  if (typeof value === "string") return value.trim();
  // Do not evaluate formulas, hyperlinks, rich text, or any other embedded objects.
  throw new BulkUpdateError(400, "FORMULA_OR_OBJECT_NOT_ALLOWED");
}

async function readUpdateSheet(bytes: Buffer, filename: string) {
  if (bytes.length > BULK_UPDATE_MAX_BYTES) throw new BulkUpdateError(413, "FILE_TOO_LARGE");
  if (!filename.toLowerCase().endsWith(".xlsx")) throw new BulkUpdateError(400, "XLSX_REQUIRED");
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.read(Readable.from([bytes]));
  } catch {
    throw new BulkUpdateError(400, "INVALID_XLSX");
  }
  const sheet = workbook.getWorksheet("Update Stakeholder");
  if (!sheet) throw new BulkUpdateError(400, "WRONG_TEMPLATE");
  if (sheet.rowCount > BULK_UPDATE_MAX_ROWS + 1) {
    throw new BulkUpdateError(413, "TOO_MANY_ROWS_OR_COLUMNS");
  }
  // Do not silently discard an extra helper column from Excel. Users need to
  // remove it or explicitly map it before the data can be updated.
  if (sheet.columnCount > bulkUpdateHeaders.length) {
    throw new BulkUpdateError(400, "EXTRA_XLSX_COLUMNS");
  }
  const header = sheet.getRow(1);
  const headers = Array.from({ length: header.cellCount }, (_, i) =>
    stringifyCell(header.getCell(i + 1).value, false).replace(/^\uFEFF/, "").toLowerCase());
  if (new Set(headers).size !== headers.length ||
      headers.some(h => !(bulkUpdateHeaders as readonly string[]).includes(h)) ||
      !["stakeholder_id", "version"].every(h => headers.includes(h))) {
    throw new BulkUpdateError(400, "INVALID_HEADERS");
  }
  const rows: Array<{ row: number; values: Record<string, string> }> = [];
  for (let i = 2; i <= sheet.rowCount; i++) {
    const source = sheet.getRow(i);
    if (source.cellCount > headers.length) throw new BulkUpdateError(400, "UNEXPECTED_CELL");
    const values: Record<string, string> = {};
    headers.forEach((header, index) => {
      values[header] = stringifyCell(source.getCell(index + 1).value,
        header === "submitted_at" || header === "implemented_at",
        workbook.properties.date1904);
    });
    if (Object.values(values).every(v => !v)) continue;
    rows.push({ row: i, values });
  }
  if (!rows.length) throw new BulkUpdateError(400, "EMPTY_FILE");
  return rows;
}

type Profile = Awaited<ReturnType<typeof listProfiles>>[number];

function dateText(value: Date | null, precision: string | null) {
  const parsed = precision === "year" || precision === "day" ? precision as StakeholderDatePrecision : null;
  return stakeholderDateInput(value?.toISOString() ?? null, parsed);
}

function exportValues(row: Profile): Record<Editable, string> {
  return {
    name: row.name,
    legal_name: row.legalName ?? "",
    sector_code: row.sector?.code ?? "",
    stakeholder_type: row.stakeholderType ?? "",
    ownership_type: row.ownershipOption?.code ?? "",
    industry_subsector: row.subsectorOption?.code ?? "",
    parent_stakeholder_code: row.parentStakeholder?.code ?? "",
    pic_name: row.picName ?? "",
    status: row.status,
    submitted_at: dateText(row.submittedAt, row.submittedAtPrecision),
    implemented_at: dateText(row.implementedAt, row.implementedAtPrecision),
    notes: row.notes ?? "",
    pembina_sektor: row.sectorSupervisorCode ?? "",
    primary_contact: row.primaryContact ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    website: row.website ?? "",
    labeling_ctis: row.ctisLabelCode ?? "",
  };
}

function listProfiles() {
  return prisma.stakeholder.findMany({
    where: { archivedAt: null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: BULK_UPDATE_MAX_ROWS,
    select: {
      id: true, code: true, version: true, name: true, legalName: true,
      stakeholderType: true, sectorSupervisorCode: true, ctisLabelCode: true, status: true,
      picName: true, submittedAt: true, submittedAtPrecision: true,
      implementedAt: true, implementedAtPrecision: true, notes: true,
      primaryContact: true, email: true, phone: true, website: true,
      sector: { select: { id: true, code: true } },
      ownershipOption: { select: { code: true } },
      subsectorOption: { select: { code: true } },
      parentStakeholder: { select: { code: true } },
    },
  });
}

/** Download one bounded batch of existing, non-archived records. */
export async function exportStakeholdersForBulkUpdate(page: number): Promise<Buffer> {
  const records = await prisma.stakeholder.findMany({
    where: { archivedAt: null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * BULK_UPDATE_MAX_ROWS,
    take: BULK_UPDATE_MAX_ROWS,
    select: {
      id: true, code: true, version: true, name: true, legalName: true,
      stakeholderType: true, sectorSupervisorCode: true, ctisLabelCode: true, status: true,
      picName: true, submittedAt: true, submittedAtPrecision: true,
      implementedAt: true, implementedAtPrecision: true, notes: true,
      primaryContact: true, email: true, phone: true, website: true,
      sector: { select: { id: true, code: true } },
      ownershipOption: { select: { code: true } },
      subsectorOption: { select: { code: true } },
      parentStakeholder: { select: { code: true } },
    },
  });
  if (!records.length) throw new BulkUpdateError(400, "EMPTY_EXPORT_PAGE");
  const catalog = await loadClassificationCatalog();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "JUSTCTIS HUB";
  const sheet = workbook.addWorksheet("Update Stakeholder");
  sheet.addRow([...exportHeaders]);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: "A1", to: "T1" };
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF283257" } };
  sheet.columns.forEach((column, index) => {
    column.width = index === 0 ? 31 : index === 4 || index === 14 ? 30 : 19;
    column.numFmt = "@";
  });
  // Range-based lists avoid Excel's 255-character inline validation limit.
  // Keep canonical values in existing exported cells for safe no-op updates.
  // Dropdowns use the preferred import alias, and historical aliases remain valid.
  const choices = workbook.addWorksheet("Pilihan Master Data");
  choices.addRow(["Pembina Sektor", "Labeling CTIS"]);
  const supervisors = catalog.supervisors.filter(row => row.isActive !== false);
  const labels = catalog.labels.filter(row => row.isActive !== false);
  for (let i = 0; i < Math.max(supervisors.length, labels.length); i++) {
    choices.addRow([supervisors[i]?.importAlias ?? supervisors[i]?.code ?? "", labels[i]?.importAlias ?? labels[i]?.code ?? ""]);
  }
  if (supervisors.length) workbook.definedNames.add("'Pilihan Master Data'!$A$2:$A$" + (supervisors.length + 1), "PembinaPilihan");
  if (labels.length) workbook.definedNames.add("'Pilihan Master Data'!$B$2:$B$" + (labels.length + 1), "LabelCtisPilihan");
  for (const record of records) {
    const values = exportValues(record);
    const row = sheet.addRow([record.id, record.version,
      ...bulkUpdateHeaders.slice(3).map(key => values[key as Editable])]);
    row.getCell(exportHeaders.indexOf("version") + 1).numFmt = "0";
    if (supervisors.length) row.getCell(exportHeaders.indexOf("pembina_sektor") + 1).dataValidation = {
      type: "list", allowBlank: true,
      formulae: ["PembinaPilihan"],
    };
    // Excel lists all codes; the server validates the parent-label match at
    // preview time, including files edited by programs that ignore dropdowns.
    if (labels.length) row.getCell(exportHeaders.indexOf("labeling_ctis") + 1).dataValidation = {
      type: "list", allowBlank: true,
      formulae: ["LabelCtisPilihan"],
    };
  }
  const instruction = workbook.addWorksheet("Petunjuk");
  instruction.addRow(["UPDATE STAKEHOLDER SAJA — TIDAK MEMBUAT RECORD BARU"]);
  instruction.addRow(["1. Edit sel pada sheet 'Update Stakeholder'. Jangan ubah stakeholder_id dan version. Kolom code pada template lama bersifat kompatibilitas."]);
  instruction.addRow(["2. Kolom yang dibiarkan kosong TIDAK menghapus nilai lama."]);
  instruction.addRow(["3. Gunakan __CLEAR__ pada kolom opsional untuk menghapus isian."]);
  instruction.addRow(["4. Gunakan pilihan Pembina Sektor dan Labeling CTIS dari Master Data pada sheet Petunjuk."]);
  instruction.addRow(["5. Tahun gunakan YYYY atau tanggal lengkap YYYY-MM-DD."]);
  instruction.addRow(["6. Unggah → Pratinjau → Konfirmasi update; cek konflik versi."]);
  instruction.addRow(["7. Jika data sudah berubah sejak diekspor, unduh file baru."]);
  instruction.addRow(["8. Labeling CTIS mengikuti relasi Master Data. Isikan nama unik atau referensi dari dropdown."]);
  instruction.addRow(["9. Pembina Sektor boleh kosong meski Labeling CTIS diisi (label apa pun)."]);
  instruction.addRow(["10. Jika Pembina Sektor diisi, label harus sesuai pemetaan terbaru di Master Data."]);
  instruction.addRow([]);
  instruction.addRow(["PEMBINA", "NAMA PEMBINA"]);
  for (const choice of supervisors) {
    instruction.addRow([choice.importAlias ?? choice.code, choice.label]);
  }
  instruction.addRow([]);
  instruction.addRow(["KODE LABEL", "LABELING CTIS", "PEMBINA"]);
  for (const label of labels) {
    instruction.addRow([label.importAlias ?? label.code, label.label,
      label.supervisorOption?.code ? (catalog.supervisors.find(row => row.code === label.supervisorOption?.code)?.importAlias ?? label.supervisorOption.code) + " (atau kosong)" : "Pembina harus kosong"]);
  }
  instruction.getColumn(1).width = 72;
  instruction.getColumn(2).width = 100;
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

const nullableFields = new Set<Editable>([
  "legal_name", "ownership_type", "industry_subsector", "parent_stakeholder_code",
  "pic_name", "submitted_at", "implemented_at", "notes", "pembina_sektor",
  "primary_contact", "email", "phone", "website", "labeling_ctis",
]);

export async function prepareStakeholderBulkUpdate(
  bytes: Buffer, filename: string,
): Promise<PreparedBulkUpdate> {
  const rows = await readUpdateSheet(bytes, filename);
  const catalog = await loadClassificationCatalog();
  const digest = createHash("sha256").update(bytes).digest("hex");
  const ids = rows.map(row => row.values.stakeholder_id);
  const records = await prisma.stakeholder.findMany({
    where: { id: { in: ids }, archivedAt: null },
    select: {
      id: true, code: true, version: true, name: true, legalName: true,
      stakeholderType: true, sectorSupervisorCode: true, ctisLabelCode: true, status: true,
      picName: true, submittedAt: true, submittedAtPrecision: true,
      implementedAt: true, implementedAtPrecision: true, notes: true,
      primaryContact: true, email: true, phone: true, website: true,
      sector: { select: { id: true, code: true } },
      ownershipOption: { select: { code: true } },
      subsectorOption: { select: { code: true } },
      parentStakeholder: { select: { code: true } },
    },
  });
  const byId = new Map(records.map(record => [record.id, record]));
  const parentCodes = [...new Set(rows.map(row => row.values.parent_stakeholder_code)
    .filter(code => !!code && code !== BULK_UPDATE_CLEAR))];
  const [sectors, parents, referenceChoices] = await Promise.all([
    prisma.sector.findMany({ where: { isActive: true }, select: { id: true, code: true, name: true, importAlias: true, importAliases: { select: { alias: true } } } }),
    prisma.stakeholder.findMany({
      where: { archivedAt: null, code: { in: parentCodes } },
      select: { id: true, code: true },
    }),
    prisma.referenceOption.findMany({ where: { isActive: true, category: { in: ["organization_type", "ownership_type", "industry_subsector"] } },
      select: { id: true, category: true, code: true, label: true, sectorId: true, importAlias: true, importAliases: { select: { alias: true } } } }),
  ]);
  const sectorChoices = sectors.map(sector => ({ ...sector, label: sector.name }));
  const sectorByCode = new Map(sectors.map(item => [item.code, item.id]));
  const parentByCode = new Map(parents.map(item => [item.code, item.id]));
  const seen = new Set<string>();
  const results: BulkUpdateRow[] = [];
  const updates: PreparedRow[] = [];
  for (const source of rows) {
    const values = source.values;
    const id = values.stakeholder_id ?? "";
    const code = values.code ?? "";
    const profile = byId.get(id);
    const errors: string[] = [];
    const changes: BulkUpdateRow["changes"] = [];
    if (seen.has(id)) errors.push("ID_DUPLICATE");
    seen.add(id);
    if (!profile || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) errors.push("ID_NOT_FOUND");
    if (profile && "code" in values && code !== profile.code) errors.push("CODE_MISMATCH");
    const version = Number(values.version);
    if (!Number.isSafeInteger(version) || version < 1 ||
        (profile && version !== profile.version)) errors.push("VERSION_CONFLICT");
    const original = profile ? exportValues(profile) : null;
    const mutation: Record<string, string | null> = {};
    if (original && profile) {
      // Resolve the proposed sector first so subsector names are scoped correctly.
      const proposedSector = values.sector_code;
      const proposedSectorCode = proposedSector && proposedSector !== BULK_UPDATE_CLEAR && proposedSector !== original.sector_code
        ? resolveReferenceAlias(proposedSector, sectorChoices) : original.sector_code;
      const effectiveSectorId = proposedSectorCode === original.sector_code ? profile.sector?.id : sectorByCode.get(proposedSectorCode ?? "");
      for (const field of bulkUpdateHeaders.slice(3) as readonly Editable[]) {
        if (!(field in values)) continue;
        const proposed = values[field];
        if (!proposed) continue; // blank means leave unchanged, never erase.
        if (proposed === BULK_UPDATE_CLEAR && !nullableFields.has(field)) {
          errors.push("CANNOT_CLEAR_" + field);
          continue;
        }
        let next = proposed === BULK_UPDATE_CLEAR ? "" : proposed;
        if (next === original[field]) continue;
        if (next && (field === "pembina_sektor" || field === "labeling_ctis")) {
          const choices = field === "pembina_sektor" ? catalog.supervisors : catalog.labels;
          const resolved = resolveClassificationAlias(next, choices);
          if (resolved === null) { errors.push("LABEL_SUPERVISOR_MISMATCH"); continue; }
          next = resolved;
        }
        if (next && field === "sector_code") {
          const resolved = resolveReferenceAlias(next, sectorChoices);
          if (!resolved) { errors.push("INVALID_SECTOR"); continue; }
          next = resolved;
        }
        const referenceCategory = field === "stakeholder_type" ? "organization_type"
          : field === "ownership_type" ? "ownership_type" : field === "industry_subsector" ? "industry_subsector" : null;
        if (next && referenceCategory) {
          const choices = referenceChoices.filter(item => item.category === referenceCategory &&
            (referenceCategory !== "industry_subsector" || item.sectorId === effectiveSectorId));
          const resolved = resolveReferenceAlias(next, choices);
          if (!resolved) { errors.push("INVALID_FIELD_OR_DATE"); continue; }
          next = resolved;
        }
        if (next === original[field]) continue;
        changes.push({ field, from: original[field], to: next });
        if (field === "sector_code") {
          const found = sectorByCode.get(next);
          if (!found) errors.push("INVALID_SECTOR");
          else mutation.sector_id = found;
        } else if (field === "parent_stakeholder_code") {
          const found = next ? parentByCode.get(next) : null;
          if (next && !found) errors.push("INVALID_PARENT");
          else mutation.parent_stakeholder_id = found ?? null;
        } else {
          mutation[field] = next === "" && nullableFields.has(field) ? null : next;
        }
      }
    }
    // Validate the effective pair (including unchanged values), not merely
    // fields that happened to be modified in the spreadsheet.
    if (!errors.length && original) {
      const effectiveSupervisor = mutation.pembina_sektor === undefined
        ? original.pembina_sektor : mutation.pembina_sektor;
      const effectiveLabel = mutation.labeling_ctis === undefined
        ? original.labeling_ctis : mutation.labeling_ctis;
      if (classificationPairError(catalog, effectiveSupervisor, effectiveLabel, original.pembina_sektor, original.labeling_ctis)) {
        errors.push("LABEL_SUPERVISOR_MISMATCH");
      }
    }
    let parsed: StakeholderMutationInput | null = null;
    if (!errors.length && changes.length) {
      try {
        parsed = parseStakeholderMutation(mutation, true);
      } catch {
        errors.push("INVALID_FIELD_OR_DATE");
      }
    }
    results.push({
      row: source.row,
      code,
      name: profile?.name ?? "",
      status: errors.length ? "invalid" : changes.length ? "changed" : "unchanged",
      changes,
      errors,
    });
    if (parsed && profile && !errors.length) updates.push({ id: profile.id, version, input: parsed });
  }
  const preview = {
    rows: results,
    changed: results.filter(row => row.status === "changed").length,
    unchanged: results.filter(row => row.status === "unchanged").length,
    invalid: results.filter(row => row.status === "invalid").length,
    file_hash: digest,
  };
  return { preview, updates };
}

/** All-or-nothing. No new stakeholder, no delete, and version check on each write. */
export async function applyStakeholderBulkUpdate(
  prepared: PreparedBulkUpdate,
  actorId: string,
): Promise<number> {
  if (prepared.preview.invalid) throw new BulkUpdateError(422, "INVALID_ROWS");
  if (!prepared.updates.length) return 0;
  await prisma.$transaction(async transaction => {
    for (const row of prepared.updates) {
      const updated = await updateStakeholder(
        row.id, row.input, actorId, undefined, transaction,
        { expectedVersion: row.version },
      );
      if (!updated) throw new BulkUpdateError(409, "STAKEHOLDER_NOT_FOUND");
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 5_000, timeout: 120_000 });
  return prepared.updates.length;
}
