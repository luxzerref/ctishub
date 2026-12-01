import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  createImportSpreadsheetTemplate as buildImportSpreadsheetTemplate, vmImportStatuses, type ImportKind,
  type SpreadsheetRow, type SpreadsheetRowResult, SpreadsheetImportError,
} from "@/modules/admin/import/spreadsheet";
import { parseActivityMutation, createActivity, type ActivityMutationInput } from "@/modules/activities/mutations";
import { jakartaDateTimeToUtc } from "@/modules/activities/time";
import { parseVmAssetMutation, type VmAssetInput } from "@/modules/infrastructure/vm-assets/contract";
import { createVmAsset } from "@/modules/infrastructure/vm-assets/mutations";
import { vmImportConflictWhere, vmImportIdentity } from "@/modules/infrastructure/vm-assets/import-identity";
import { resolveReferenceAlias } from "@/modules/reference/resolve";

export async function createImportSpreadsheetTemplate(kind: ImportKind, format: "csv" | "xlsx"): Promise<Buffer> {
  if (format === "csv") return buildImportSpreadsheetTemplate(kind, format);
  const references = await prisma.referenceOption.findMany({
    where: {
      category: { in: kind === "activities" ? ["activity_type"] :
        ["vm_operating_system", "vm_hypervisor", "vm_environment"] },
      isActive: true,
    },
    select: { id: true, category: true, code: true, label: true, importAlias: true,
      importAliases: { select: { alias: true } } },
  });
  return buildImportSpreadsheetTemplate(kind, format, references);
}

type ActivityCandidate = {
  kind: "activities"; sourceRow: number; code: string;
  input: ActivityMutationInput; stakeholderCodes: string[]; stakeholderIds: string[]; stakeholderNames: string[]; autoIdentity: boolean;
};
type VmCandidate = {
  kind: "vm-assets"; sourceRow: number; code: string; input: VmAssetInput; autoIdentity: boolean;
};
type Candidate = ActivityCandidate | VmCandidate;

export type ImportInspection = {
  rows: SpreadsheetRowResult[];
  valid: number;
  invalid: number;
};

type PreparedImport = ImportInspection & { candidates: Candidate[] };

export function wibDateTimeToIso(value: string): string {
  const text = value.trim();
  const local = /^(\d{2})-(\d{2})-(\d{4}) (\d{2})\.(\d{2}) WIB$/i.exec(text);
  const legacy = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(text);
  const date = local ? local[3] + "-" + local[2] + "-" + local[1] : legacy?.[1];
  const time = local ? local[4] + ":" + local[5] : legacy?.[2];
  if (!date || !time) throw new SpreadsheetImportError(400, "INVALID_WIB_TIME");
  const utc = jakartaDateTimeToUtc(date, time);
  if (!utc) throw new SpreadsheetImportError(400, "INVALID_WIB_TIME");
  return utc.toISOString();
}

function normalizeSourceCode(raw: string): string {
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]{1,63}$/.test(code)) {
    throw new SpreadsheetImportError(400, "INVALID_SOURCE_CODE");
  }
  return code;
}

function safeErrorCode(error: unknown): string {
  if (error instanceof SpreadsheetImportError) return error.code;
  if (error instanceof Error &&
      /^[A-Z][A-Z_]+$/.test(error.message)) return error.message;
  return "INVALID_FIELD";
}

function stakeholderCodes(value: string): string[] {
  if (!value.trim()) return [];
  const codes = [...new Set(value.split(";").map((item) => item.trim()).filter(Boolean))];
  if (codes.length > 100 || codes.some((code) => !/^[A-Za-z0-9_-]{1,64}$/.test(code))) {
    throw new SpreadsheetImportError(400, "INVALID_STAKEHOLDER_CODES");
  }
  return codes;
}

function optional(value: string | undefined): string | null {
  return value?.trim() || null;
}

function activityImportKey(input: Pick<ActivityMutationInput, "title" | "startsAt" | "endsAt" | "picName">): string {
  return "AUTO_" + createHash("sha256").update(JSON.stringify([
    input.title?.trim().toLocaleLowerCase("id-ID"),
    input.startsAt?.toISOString(), input.endsAt?.toISOString(),
    input.picName?.trim().toLocaleLowerCase("id-ID"),
  ])).digest("hex").slice(0, 48).toUpperCase();
}
function stakeholderNames(value: string): string[] {
  const names = [...new Set(value.split(";").map(name => name.trim()).filter(Boolean))];
  if (names.length > 100 || names.some(name => name.length > 160)) throw new SpreadsheetImportError(400, "INVALID_STAKEHOLDER_CODES");
  return names;
}
function activityNaturalKeyWhere(input: ActivityMutationInput): Prisma.CtisActivityWhereInput {
  return { title: { equals: input.title!, mode: "insensitive" }, startsAt: input.startsAt!,
    endsAt: input.endsAt ?? null, picName: input.picName ? { equals: input.picName, mode: "insensitive" } : null };
}

function toActivityCandidate(row: SpreadsheetRow): ActivityCandidate {
  const v = row.values;
  const isoStart = wibDateTimeToIso(v.starts_at_wib || "");
  const isoEnd = optional(v.ends_at_wib) ? wibDateTimeToIso(v.ends_at_wib) : null;
  if (isoEnd && new Date(isoEnd) <= new Date(isoStart)) {
    throw new SpreadsheetImportError(400, "INVALID_DATE_ORDER");
  }
  const input = parseActivityMutation({
    title: v.title || "",
    activity_type: v.activity_type || "",
    starts_at: isoStart,
    ends_at: isoEnd,
    pic_name: optional(v.pic_name),
    method: optional(v.method),
    status: v.status || "",
    description: optional(v.description),
    location: optional(v.location),
    meeting_url: optional(v.meeting_url),
    result_notes: optional(v.result_notes),
    stakeholder_ids: [],
  });
  const codes = stakeholderCodes(v.stakeholder_codes || "");
  const ids = stakeholderCodes(v.stakeholder_ids || "");
  const names = stakeholderNames(v.stakeholder_names || "");
  if ([codes, ids, names].filter(values => values.length).length > 1) {
    throw new SpreadsheetImportError(400, "AMBIGUOUS_STAKEHOLDER_REFERENCE");
  }
  return {
    kind: "activities", sourceRow: row.row, code: v.source_code ? normalizeSourceCode(v.source_code) : activityImportKey(input), input,
    autoIdentity: !v.source_code, stakeholderCodes: codes, stakeholderIds: ids, stakeholderNames: names,
  };
}

function toVmCandidate(row: SpreadsheetRow): VmCandidate {
  const v = row.values;
  const legacyCode = v.asset_code ? normalizeSourceCode(v.asset_code) : undefined;
  const cpu = optional(v.v_cpu);
  if (cpu && !/^\d+$/.test(cpu)) {
    throw new SpreadsheetImportError(400, "INVALID_VCPU");
  }
  const status = (v.status || "active").toLowerCase();
  if (!vmImportStatuses.some(value => value === status)) {
    throw new SpreadsheetImportError(400, "INVALID_VM_STATUS");
  }
  const input = parseVmAssetMutation({
    ...(legacyCode ? { asset_code: legacyCode } : {}),
    name: v.name || "",
    hostname: optional(v.hostname),
    ip_address: optional(v.ip_address),
    username: optional(v.username),
    operating_system: optional(v.operating_system),
    hypervisor: optional(v.hypervisor),
    environment: optional(v.environment),
    v_cpu: cpu === null ? null : Number(cpu),
    ram_gb: optional(v.ram_gb),
    storage_gb: optional(v.storage_gb),
    status,
    location: optional(v.location),
    owner: optional(v.owner),
    notes: optional(v.notes),
  });
  return { kind: "vm-assets", sourceRow: row.row, code: legacyCode ?? vmImportIdentity(input), input, autoIdentity: !legacyCode };
}

export async function prepareSpreadsheetImport(
  kind: ImportKind,
  rows: SpreadsheetRow[],
): Promise<PreparedImport> {
  const inspectionRows: SpreadsheetRowResult[] = [];
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  // Resolve names/IDs before strict mutation parsing (which expects aliases).
  const activeRefs = await prisma.referenceOption.findMany({
    where: { category: { in: kind === "activities" ? ["activity_type"] :
      ["vm_operating_system", "vm_hypervisor", "vm_environment"] }, isActive: true },
    select: { id: true, category: true, code: true, label: true, importAlias: true, importAliases: { select: { alias: true } } },
  });
  const resolve = (value: string, category: string, error: string, errors: string[]) => {
    if (!value) return value;
    const alias = resolveReferenceAlias(value, activeRefs.filter(row => row.category === category));
    if (alias === null) { errors.push(error); return value; }
    return alias;
  };
  for (const row of rows) {
    const errors: string[] = [];
    const displayCode = row.values.source_code || row.values.asset_code || null;
    const name = row.values.title || row.values.name || null;
    try {
      const values = { ...row.values };
      if (kind === "activities") {
        values.activity_type = resolve(values.activity_type || "", "activity_type", "UNKNOWN_ACTIVITY_TYPE", errors);
      } else {
        for (const [field, category] of [["operating_system", "vm_operating_system"], ["hypervisor", "vm_hypervisor"], ["environment", "vm_environment"]]) {
          if (values[field]) values[field] = resolve(values[field], category, "UNKNOWN_REFERENCE", errors);
        }
      }
      const normalizedRow = { ...row, values };
      const item = kind === "activities" ? toActivityCandidate(normalizedRow) : toVmCandidate(normalizedRow);
      if (seen.has(item.code.toLowerCase())) errors.push("DUPLICATE_FILE_CODE");
      seen.add(item.code.toLowerCase());
      candidates.push(item);
    } catch (error) {
      errors.push(safeErrorCode(error));
    }
    inspectionRows.push({
      row: row.row, code: displayCode, name, errors,
    });
  }

  const activityRefs = candidates.filter((item): item is ActivityCandidate => item.kind === "activities");
  const vmRefs = candidates.filter((item): item is VmCandidate => item.kind === "vm-assets");
  const allCodes = [...new Set(candidates.map((item) => item.code))];
  const allStakeholderCodes = [...new Set(
    activityRefs.flatMap((item) => item.stakeholderCodes),
  )];

  const allStakeholderIds = [...new Set(activityRefs.flatMap(item => item.stakeholderIds))];
  const allStakeholderNames = [...new Set(activityRefs.flatMap(item => item.stakeholderNames))];
  const [existingActivities, existingAssets, stakeholders] = await Promise.all([
    kind === "activities" ? prisma.ctisActivity.findMany({
      where: { OR: [{ importCode: { in: allCodes } }, ...activityRefs.filter(item => item.autoIdentity).map(item => activityNaturalKeyWhere(item.input))] },
      select: { importCode: true, title: true, startsAt: true, endsAt: true, picName: true },
    }) : Promise.resolve([]),
    kind === "vm-assets" ? prisma.vmAsset.findMany({
      where: { OR: [{ assetCode: { in: allCodes, mode: "insensitive" } }, ...vmRefs.filter(item => item.autoIdentity).map(item => vmImportConflictWhere(item.input))] },
      select: { assetCode: true, hostname: true, name: true },
    }) : Promise.resolve([]),
    allStakeholderCodes.length || allStakeholderIds.length || allStakeholderNames.length ? prisma.stakeholder.findMany({
      where: { archivedAt: null, OR: [
        { code: { in: allStakeholderCodes, mode: "insensitive" } },
        { id: { in: allStakeholderIds } },
        { name: { in: allStakeholderNames, mode: "insensitive" } },
      ] },
      select: { id: true, code: true, name: true },
    }) : Promise.resolve([]),
  ]);

  const existingCodes = new Set([
    ...existingActivities.map(item => item.importCode?.toLowerCase() || ""),
    ...existingAssets.map(item => item.assetCode.toLowerCase()),
  ]);
  const existingActivityKeys = new Set(existingActivities.filter(item => item.title && item.startsAt).map(activityImportKey));
  const normalize = (value: string | null | undefined) => value?.trim().toLocaleLowerCase("id-ID") || "";
  const existingVmHosts = new Set(existingAssets.map(item => normalize(item.hostname)));
  const existingVmNames = new Set(existingAssets.map(item => normalize(item.name)));
  const allowed = new Map<string, Set<string>>();
  for (const option of activeRefs) {
    if (!allowed.has(option.category)) allowed.set(option.category, new Set());
    allowed.get(option.category)!.add(option.code);
  }

  const validCandidates: Candidate[] = [];
  for (const candidate of candidates) {
    const inspection = inspectionRows.find((row) => row.row === candidate.sourceRow)!;
    if (existingCodes.has(candidate.code.toLowerCase()) ||
      (candidate.autoIdentity && (candidate.kind === "activities" ? existingActivityKeys.has(candidate.code) :
        candidate.input.hostname ? existingVmHosts.has(normalize(candidate.input.hostname)) : existingVmNames.has(normalize(candidate.input.name))))) {
      inspection.errors.push("DUPLICATE_CODE");
    }
    if (candidate.kind === "activities") {
      if (!allowed.get("activity_type")?.has(candidate.input.activityType!)) {
        inspection.errors.push("UNKNOWN_ACTIVITY_TYPE");
      }
      const references = candidate.stakeholderIds.length ? candidate.stakeholderIds.map(value => stakeholders.filter(row => row.id === value))
        : candidate.stakeholderNames.length ? candidate.stakeholderNames.map(value => stakeholders.filter(row => normalize(row.name) === normalize(value)))
        : candidate.stakeholderCodes.map(value => stakeholders.filter(row => normalize(row.code) === normalize(value)));
      if (references.some(matches => matches.length !== 1)) inspection.errors.push("UNKNOWN_STAKEHOLDER");
      candidate.input.stakeholderIds = [...new Set(references.filter(matches => matches.length === 1).map(matches => matches[0].id))];
    } else {
      const fields = [
        ["vm_operating_system", candidate.input.operatingSystem],
        ["vm_hypervisor", candidate.input.hypervisor],
        ["vm_environment", candidate.input.environment],
      ] as const;
      for (const [category, value] of fields) {
        if (value && !allowed.get(category)?.has(value)) {
          inspection.errors.push("UNKNOWN_REFERENCE");
        }
      }
    }
    if (!inspection.errors.length) validCandidates.push(candidate);
  }

  return {
    rows: inspectionRows, valid: validCandidates.length,
    invalid: inspectionRows.length - validCandidates.length,
    candidates: validCandidates,
  };
}

export async function previewSpreadsheetImport(
  kind: ImportKind,
  rows: SpreadsheetRow[],
): Promise<ImportInspection> {
  const { candidates: _candidates, ...inspection } = await prepareSpreadsheetImport(kind, rows);
  return inspection;
}

export async function commitSpreadsheetImport(
  kind: ImportKind,
  rows: SpreadsheetRow[],
  actorId: string,
): Promise<ImportInspection & { created: number; skipped: number }> {
  if (process.env.CTIS_IMPORT_WRITES_ENABLED !== "true") {
    throw new SpreadsheetImportError(503, "IMPORT_WRITES_DISABLED");
  }
  const inspection = await prepareSpreadsheetImport(kind, rows);
  if (inspection.invalid || !inspection.valid) {
    throw new SpreadsheetImportError(422, "PREVIEW_CONTAINS_ERRORS");
  }
  await prisma.$transaction(async (tx) => {
    const keys = inspection.candidates.map((item) => item.code);
    const duplicates = kind === "activities"
      ? await tx.ctisActivity.findMany({
          where: { OR: [{ importCode: { in: keys } }, ...inspection.candidates.filter((item): item is ActivityCandidate => item.kind === "activities" && item.autoIdentity).map(item => activityNaturalKeyWhere(item.input))] }, select: { id: true }, take: 1,
        })
      : await tx.vmAsset.findMany({
          where: { OR: [{ assetCode: { in: keys, mode: "insensitive" } }, ...inspection.candidates.filter((item): item is VmCandidate => item.kind === "vm-assets" && item.autoIdentity).map(item => vmImportConflictWhere(item.input))] }, select: { id: true }, take: 1,
        });
    if (duplicates.length) throw new SpreadsheetImportError(409, "IMPORT_CONFLICT");

    for (const item of inspection.candidates) {
      if (item.kind === "activities") {
        await createActivity(item.input, actorId, undefined, tx, item.code);
      } else {
        await createVmAsset(item.input, actorId, undefined, tx, item.autoIdentity ? item.code : undefined);
      }
    }
    await tx.auditLog.create({
      data: {
        actorId, action: "administration.spreadsheet.imported",
        entityType: "import_batch", entityId: randomUUID(),
        details: { kind, rows: inspection.valid },
      },
    });
  }, { isolationLevel: "Serializable", maxWait: 5_000, timeout: 120_000 });

  return { rows: inspection.rows, valid: inspection.valid, invalid: 0,
    created: inspection.valid, skipped: 0 };
}
