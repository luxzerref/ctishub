import ExcelJS from "exceljs";
import { addImportFieldGuide, styleImportHeader } from "@/modules/admin/import/field-guide";
import { Readable } from "node:stream";
import { newInternalIdentity } from "@/lib/internal-identity";
import { resolveReferenceAlias } from "@/modules/reference/resolve";
import { loadClassificationCatalog } from "@/modules/stakeholders/managed-classification-db";
import { classificationPairError, resolveClassificationAlias } from "@/modules/stakeholders/managed-classification";

import { prisma } from "@/lib/prisma";
import { referenceCodeIsSelectable } from "@/modules/admin/reference-options";
import { assertManagedClassification, parseStakeholderMutation, type StakeholderMutationInput } from "@/modules/stakeholders/mutations";

const maximumRows = 500;
const maximumFileBytes = 2 * 1024 * 1024;
const templateHeaders = [
  "code",
  "name",
  "status",
  "sector_code",
  "legal_name",
  "stakeholder_type",
  "ownership_type",
  "industry_subsector",
  "parent_stakeholder_code",
  "parent_stakeholder_id",
  "pic_name",
  "submitted_at",
  "implemented_at",
  "notes",
  "pembina_sektor",
  "labeling_ctis",
] as const;
// New templates omit legacy identity columns; old files remain accepted.
const newTemplateHeaders = templateHeaders.filter(header => header !== "code" && header !== "parent_stakeholder_code");
// The parser requires name/status headers; classification validation also requires sector and organization type values.
const requiredTemplateFields = ["name", "status", "sector_code", "stakeholder_type"] as const;

const importAliases: Record<string, string> = {
  stakeholder_code: "code",
  stakeholder_name: "name",
  sector: "sector_code",
  pic: "pic_name",
  submission_date: "submitted_at",
  implementation_date: "implemented_at",
};

export class StakeholderImportError extends Error {
  constructor(readonly status: 400 | 409 | 413 | 422, readonly code: string) {
    super(code);
  }
}

export type StakeholderImportRowResult = {
  row: number;
  code: string | null;
  name: string | null;
  errors: string[];
};

type ParsedImportRow = {
  row: number;
  input: StakeholderMutationInput;
  code: string | null;
  name: string;
};

type ImportPreview = {
  rows: StakeholderImportRowResult[];
  validRows: ParsedImportRow[];
};

function cellText(value: unknown, dateField: boolean, date1904: boolean): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return dateField ? value.toISOString().slice(0, 10) : value.toISOString();
  if (dateField && typeof value === "number") {
    // ExcelJS reads a numeric 2023 as a number, NOT a calendar date. Keep
    // it as the year instead of decoding it as an Excel serial (1905).
    if (Number.isSafeInteger(value) && value >= 1000 && value <= 9999) {
      return String(value);
    }
    // Legacy XLSX templates may still store actual Excel date serials.
    const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
    const date = new Date(epoch + value * 86_400_000);
    if (Number.isNaN(date.getTime())) throw new StakeholderImportError(400, "INVALID_CELL_VALUE");
    return date.toISOString().slice(0, 10);
  }
  if (typeof value === "object") throw new StakeholderImportError(400, "INVALID_CELL_VALUE");
  return String(value).trim();
}

async function readRows(buffer: Buffer, filename: string): Promise<Array<{ row: number; values: Record<string, string> }>> {
  if (buffer.length > maximumFileBytes) throw new StakeholderImportError(413, "FILE_TOO_LARGE");
  const extension = filename.toLowerCase().split(".").pop();
  if (extension !== "csv" && extension !== "xlsx") throw new StakeholderImportError(400, "UNSUPPORTED_FILE");

  const workbook = new ExcelJS.Workbook();
  let worksheet: ExcelJS.Worksheet;
  try {
    worksheet = extension === "csv"
      ? await workbook.csv.read(Readable.from([buffer]))
      : (await workbook.xlsx.read(Readable.from([buffer]))).worksheets[0]!;
  } catch {
    throw new StakeholderImportError(400, "INVALID_FILE");
  }
  if (!worksheet) throw new StakeholderImportError(400, "EMPTY_FILE");
  if (worksheet.rowCount > maximumRows + 1 || worksheet.columnCount > templateHeaders.length) {
    throw new StakeholderImportError(413, "IMPORT_DIMENSIONS_EXCEEDED");
  }
  const headerRow = worksheet.getRow(1);
  if (Array.from({ length: headerRow.cellCount }, (_, index) => headerRow.getCell(index + 1))
    .some((cell) => cell.type === ExcelJS.ValueType.Formula)) {
    throw new StakeholderImportError(400, "FORMULAS_NOT_ALLOWED");
  }
  const originalHeaders = Array.from({ length: headerRow.cellCount }, (_, index) =>
    cellText(headerRow.getCell(index + 1).value, false, workbook.properties.date1904)
      .replace(/^\uFEFF/, "")
      .toLowerCase(),
  );
  const headers = originalHeaders.map((header) => importAliases[header] ?? header);
  if (headers.some((header) => !templateHeaders.includes(header as (typeof templateHeaders)[number]))) {
    throw new StakeholderImportError(400, "UNSUPPORTED_COLUMN");
  }
  if (new Set(headers).size !== headers.length) throw new StakeholderImportError(400, "DUPLICATE_COLUMN");
  for (const required of ["name", "status"]) {
    if (!headers.includes(required)) throw new StakeholderImportError(400, "REQUIRED_COLUMN_MISSING");
  }

  const rows: Array<{ row: number; values: Record<string, string> }> = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const source = worksheet.getRow(rowNumber);
    if (Array.from({ length: source.cellCount }, (_, index) => source.getCell(index + 1))
      .some((cell) => cell.type === ExcelJS.ValueType.Formula)) {
      throw new StakeholderImportError(400, "FORMULAS_NOT_ALLOWED");
    }
    const values = Object.fromEntries(headers.map((header, index) => [
      header,
      cellText(source.getCell(index + 1).value, header === "submitted_at" || header === "implemented_at", workbook.properties.date1904),
    ]));
    if (Object.values(values).every((value) => value === "")) continue;
    rows.push({ row: rowNumber, values });
    if (rows.length > maximumRows) throw new StakeholderImportError(413, "TOO_MANY_ROWS");
  }
  if (!rows.length) throw new StakeholderImportError(400, "EMPTY_FILE");
  return rows;
}

function toMutationInput(
  values: Record<string, string>,
  sectorId: string | null,
  parentId: string | null,
): StakeholderMutationInput {
  return parseStakeholderMutation({
    ...(values.code ? { code: values.code } : {}),
    name: values.name,
    status: values.status,
    sector_id: sectorId,
    legal_name: values.legal_name || null,
    stakeholder_type: values.stakeholder_type || null,
    ownership_type: values.ownership_type || null,
    industry_subsector: values.industry_subsector || null,
    parent_stakeholder_id: parentId,
    pic_name: values.pic_name || null,
    submitted_at: values.submitted_at || null,
    implemented_at: values.implemented_at || null,
    notes: values.notes || null,
    pembina_sektor: values.pembina_sektor || null,
    labeling_ctis: values.labeling_ctis || null,
  });
}

async function createPreview(rows: Array<{ row: number; values: Record<string, string> }>): Promise<ImportPreview> {
  const catalog = await loadClassificationCatalog();
  const sectors = await prisma.sector.findMany({
    where: { isActive: true },
    select: { id: true, code: true, name: true, importAlias: true, importAliases: { select: { alias: true } } },
  });
  const sectorChoices = sectors.map(sector => ({ ...sector, label: sector.name }));
  const sectorIds = new Map(sectors.map(sector => [sector.code, sector.id]));
  const organizationTypes = await prisma.referenceOption.findMany({
    where: { category: "organization_type", isActive: true },
    select: { id: true, code: true, label: true, importAlias: true, importAliases: { select: { alias: true } } },
  });
  const activeOrganizationTypes = new Set(organizationTypes.map((item) => item.code));
  const requestedParentCodes = [...new Set(rows.map(({ values }) => values.parent_stakeholder_code).filter(Boolean))];
  const requestedParentIds = [...new Set(rows.map(({ values }) => values.parent_stakeholder_id).filter(Boolean))];
  const [ownershipOptions, subsectorOptions, parents] = await Promise.all([
    prisma.referenceOption.findMany({ where: { category: "ownership_type", isActive: true }, select: { id: true, code: true, label: true, importAlias: true, importAliases: { select: { alias: true } } } }),
    prisma.referenceOption.findMany({ where: { category: "industry_subsector", isActive: true },
      select: { id: true, code: true, label: true, sectorId: true, importAlias: true, importAliases: { select: { alias: true } } } }),
    requestedParentCodes.length || requestedParentIds.length
      ? prisma.stakeholder.findMany({ where: { archivedAt: null, OR: [{ code: { in: requestedParentCodes } }, { id: { in: requestedParentIds } }] },
          select: { id: true, code: true } })
      : Promise.resolve([]),
  ]);
  const validOwnership = new Set(ownershipOptions.map((item) => item.code));
  const subsectorsByCode = new Map(subsectorOptions.map((item) => [item.code, item.sectorId]));
  const parentIds = new Map(parents.map((item) => [item.code, item.id]));
  const knownParentIds = new Set(parents.map(item => item.id));


  const results: StakeholderImportRowResult[] = [];
  const validRows: ParsedImportRow[] = [];
  const incomingCodes = new Set<string>();
  const incomingNames = new Set<string>();
  const candidates: Array<{ row: number; values: Record<string, string>; input: StakeholderMutationInput }> = [];

  for (const { row, values } of rows) {
    const code = values.code || null;
    const name = values.name || null;
    const errors: string[] = [];
    const sectorCode = resolveReferenceAlias(values.sector_code || "", sectorChoices);
    const sectorId = sectorCode ? sectorIds.get(sectorCode) : null;
    if (values.sector_code && !sectorId) errors.push("INVALID_SECTOR");
    const organizationType = resolveReferenceAlias(values.stakeholder_type || "", organizationTypes) ?? "";
    const ownershipType = resolveReferenceAlias(values.ownership_type || "", ownershipOptions);
    const subsectorType = resolveReferenceAlias(values.industry_subsector || "", subsectorOptions.filter(item => item.sectorId === sectorId));
    if (!sectorId || !organizationType) errors.push("REQUIRED_CLASSIFICATION");
    if (!/^ORG00[1-9]$/.test(organizationType) || !activeOrganizationTypes.has(organizationType)) {
      errors.push("INVALID_STAKEHOLDER_TYPE");
    }
    if (values.ownership_type && (!ownershipType || !validOwnership.has(ownershipType))) errors.push("INVALID_OWNERSHIP");
    if (values.industry_subsector && (!subsectorType || subsectorsByCode.get(subsectorType) !== sectorId)) {
      errors.push("INVALID_SUBSECTOR");
    }
    const legacyParent = values.parent_stakeholder_code ? parentIds.get(values.parent_stakeholder_code) ?? null : null;
    const parentId = values.parent_stakeholder_id
      ? (knownParentIds.has(values.parent_stakeholder_id) ? values.parent_stakeholder_id : null)
      : legacyParent;
    if ((values.parent_stakeholder_code && !legacyParent) ||
        (values.parent_stakeholder_id && !parentId) ||
        (values.parent_stakeholder_id && values.parent_stakeholder_code && parentId !== legacyParent)) {
      errors.push("INVALID_PARENT");
    }
    try {
      const supervisor = resolveClassificationAlias(values.pembina_sektor || "", catalog.supervisors);
      const label = resolveClassificationAlias(values.labeling_ctis || "", catalog.labels);
      if (supervisor === null || label === null || classificationPairError(catalog, supervisor, label)) {
        errors.push("INVALID_CTIS_LABEL_PARENT");
      }
      const input = toMutationInput({ ...values, stakeholder_type: organizationType, ownership_type: ownershipType ?? "", industry_subsector: subsectorType ?? "", pembina_sektor: supervisor ?? "", labeling_ctis: label ?? "" }, sectorId ?? null, parentId);
      if (!input.name) throw new Error("REQUIRED_FIELD");
      if (input.code && incomingCodes.has(input.code.toLowerCase())) errors.push("DUPLICATE_FILE_CODE");
      if (incomingNames.has(input.name.toLowerCase())) errors.push("DUPLICATE_FILE_NAME");
      if (input.code) incomingCodes.add(input.code.toLowerCase());
      incomingNames.add(input.name.toLowerCase());
      candidates.push({ row, values, input });
    } catch (error) {
      const code = error instanceof Error ? error.message : "INVALID_ROW";
      errors.push(code);
    }
    results.push({ row, code, name, errors: [...new Set(errors)] });
  }

  const codes = [...new Set(candidates.map(({ input }) => input.code).filter((value): value is string => Boolean(value)))];
  const names = [...new Set(candidates.map(({ input }) => input.name).filter((value): value is string => Boolean(value)))];
  const existing = codes.length || names.length
    ? await prisma.stakeholder.findMany({
        where: {
          OR: [
            ...(codes.length ? [{ code: { in: codes } }] : []),
            ...(names.length ? [{ name: { in: names, mode: "insensitive" as const }, archivedAt: null }] : []),
          ],
        },
        select: { code: true, name: true, archivedAt: true },
      })
    : [];
  const existingCodes = new Set(existing.map(({ code }) => code.toLowerCase()));
  const existingNames = new Set(existing.filter(({ archivedAt }) => !archivedAt).map(({ name }) => name.toLowerCase()));

  for (const candidate of candidates) {
    const result = results.find((item) => item.row === candidate.row);
    if (!result) continue;
    if (candidate.input.code && existingCodes.has(candidate.input.code.toLowerCase())) result.errors.push("DUPLICATE_CODE");
    if (existingNames.has(candidate.input.name!.toLowerCase())) result.errors.push("DUPLICATE_NAME");
    if (!result.errors.length) {
      validRows.push({
        row: candidate.row,
        input: candidate.input,
        code: candidate.input.code ?? null,
        name: candidate.input.name!,
      });
    }
  }
  return { rows: results, validRows };
}

export async function previewStakeholderImport(
  buffer: Buffer,
  filename: string,
): Promise<{ rows: StakeholderImportRowResult[]; valid: number; invalid: number }> {
  const preview = await createPreview(await readRows(buffer, filename));
  return {
    rows: preview.rows,
    valid: preview.validRows.length,
    invalid: preview.rows.length - preview.validRows.length,
  };
}

export async function importStakeholders(
  buffer: Buffer,
  filename: string,
  actorId: string,
): Promise<{ rows: StakeholderImportRowResult[]; created: number; skipped: number }> {
  const preview = await createPreview(await readRows(buffer, filename));
  await prisma.$transaction(async (transaction) => {
    const codes = preview.validRows.map(({ code }) => code).filter((code): code is string => code !== null);
    const names = preview.validRows.map(({ name }) => name);
    if (names.length) {
      const conflicts = await transaction.stakeholder.findMany({
        where: {
          OR: [
            { code: { in: codes } },
            { name: { in: names, mode: "insensitive" }, archivedAt: null },
          ],
        },
        select: { id: true },
        take: 1,
      });
      if (conflicts.length) throw new StakeholderImportError(409, "IMPORT_CONFLICT");
    }
    const organizationCodes = [...new Set(preview.validRows.map(
      ({ input }) => input.stakeholderType!,
    ))];
    // Hold KEY SHARE locks on validated codes for the entire import, so a
    // concurrent admin code rename cannot leave newly imported rows on the
    // previous code after the migration commits.
    for (const code of organizationCodes.sort()) {
      if (!await referenceCodeIsSelectable(transaction, "organization_type", code)) {
        throw new StakeholderImportError(409, "IMPORT_CONFLICT");
      }
    }
    const referencedOptions = await transaction.referenceOption.findMany({
      where: { OR: [
        { category: "ownership_type", code: { in: preview.validRows.map(({ input }) => input.ownershipTypeCode).filter((v): v is string => Boolean(v)) } },
        { category: "industry_subsector", code: { in: preview.validRows.map(({ input }) => input.industrySubsectorCode).filter((v): v is string => Boolean(v)) } },
      ] },
      select: { id: true, category: true, code: true, sectorId: true },
    });
    const referenceMap = new Map(referencedOptions.map((item) => [`${item.category}:${item.code}`, item]));
    for (const option of referencedOptions) {
      if (!await referenceCodeIsSelectable(transaction, option.category as "ownership_type" | "industry_subsector", option.code)) {
        throw new StakeholderImportError(409, "IMPORT_CONFLICT");
      }
    }
    const parentIds = [...new Set(preview.validRows.map(({ input }) => input.parentStakeholderId).filter((id): id is string => Boolean(id)))];
    if (parentIds.length) {
      const found = await transaction.stakeholder.count({ where: { id: { in: parentIds }, archivedAt: null } });
      if (found !== parentIds.length) throw new StakeholderImportError(409, "IMPORT_CONFLICT");
    }
    const sectorIds = [...new Set(preview.validRows.map(({ input }) => input.sectorId).filter((id): id is string => Boolean(id)))];
    if (sectorIds.length) {
      const activeSectorCount = await transaction.sector.count({
        where: { id: { in: sectorIds }, isActive: true },
      });
      if (activeSectorCount !== sectorIds.length) throw new StakeholderImportError(409, "IMPORT_CONFLICT");
    }
    for (const row of preview.validRows) {
      const input = row.input;
      await assertManagedClassification(transaction, input.sectorSupervisorCode, input.ctisLabelCode);
      if (!input.status || !input.sectorId || !input.stakeholderType) {
        throw new StakeholderImportError(422, "INVALID_ROW");
      }
      const ownership = input.ownershipTypeCode ? referenceMap.get(`ownership_type:${input.ownershipTypeCode}`) : null;
      const subsector = input.industrySubsectorCode ? referenceMap.get(`industry_subsector:${input.industrySubsectorCode}`) : null;
      if ((input.ownershipTypeCode && !ownership) ||
          (input.industrySubsectorCode && (!subsector || subsector.sectorId !== input.sectorId))) {
        throw new StakeholderImportError(409, "IMPORT_CONFLICT");
      }
      const generatedId = row.code === null ? newInternalIdentity() : undefined;
      const stakeholder = await transaction.stakeholder.create({
        data: {
          ...(generatedId ? { id: generatedId } : {}),
          code: row.code ?? generatedId!,
          name: row.name,
          status: input.status,
          legalName: input.legalName ?? null,
          stakeholderType: input.stakeholderType,
          sectorId: input.sectorId,
          ownershipOptionId: ownership?.id ?? null,
          subsectorOptionId: subsector?.id ?? null,
          parentStakeholderId: input.parentStakeholderId ?? null,
          picName: input.picName ?? null,
          submittedAt: input.submittedAt ?? null,
          implementedAt: input.implementedAt ?? null,
          submittedAtPrecision: input.submittedAt
            ? input.submittedAtYearOnly ? "year" : "day" : null,
          implementedAtPrecision: input.implementedAt
            ? input.implementedAtYearOnly ? "year" : "day" : null,
          notes: input.notes ?? null,
          sectorSupervisorCode: input.sectorSupervisorCode ?? null,
          ctisLabelCode: input.ctisLabelCode ?? null,
          createdById: actorId,
        },
        select: { id: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "stakeholder.imported",
          entityType: "stakeholder",
          entityId: stakeholder.id,
          message: "Stakeholder record imported.",
          details: {
            source_row: row.row,
            changed_fields: Object.keys(input).filter(key => !key.endsWith("YearOnly")).sort(),
          },
        },
      });
      await transaction.stakeholderActivity.create({
        data: { stakeholderId: stakeholder.id, category: "stakeholder", description: "Profil stakeholder diimpor." },
      });
    }
  }, { isolationLevel: "Serializable", maxWait: 5_000, timeout: 30_000 });
  return {
    rows: preview.rows,
    created: preview.validRows.length,
    skipped: preview.rows.length - preview.validRows.length,
  };
}

export async function createStakeholderImportTemplate(format: "csv" | "xlsx"): Promise<Buffer> {
  if (format === "csv") {
    return Buffer.from(`${newTemplateHeaders.join(",")}\r\n`, "utf8");
  }
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Stakeholders");
  worksheet.addRow([...newTemplateHeaders]);
  worksheet.getRow(1).height = 24;
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const [index, header] of newTemplateHeaders.entries()) {
    worksheet.getColumn(index + 1).width = header === "name" || header === "legal_name" ? 42 : Math.max(22, header.length + 5);
    styleImportHeader(worksheet.getCell(1, index + 1), "stakeholders", header, requiredTemplateFields.some(field => field === header));
  }
  // Excel templates use plain numeric year cells, not date pickers.
  worksheet.getColumn(newTemplateHeaders.indexOf("submitted_at") + 1).numFmt = "0";
  worksheet.getColumn(newTemplateHeaders.indexOf("implemented_at") + 1).numFmt = "0";
  addImportFieldGuide(workbook, "stakeholders", newTemplateHeaders, requiredTemplateFields);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
