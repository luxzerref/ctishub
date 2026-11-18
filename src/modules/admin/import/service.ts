import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  createImportSpreadsheetTemplate, type ImportKind,
  type SpreadsheetRow, type SpreadsheetRowResult, SpreadsheetImportError,
} from "@/modules/admin/import/spreadsheet";
import { parseActivityMutation, createActivity, type ActivityMutationInput } from "@/modules/activities/mutations";
import { jakartaDateTimeToUtc } from "@/modules/activities/time";
import { parseVmAssetMutation, type VmAssetInput } from "@/modules/infrastructure/vm-assets/contract";
import { createVmAsset } from "@/modules/infrastructure/vm-assets/mutations";

export { createImportSpreadsheetTemplate };

type ActivityCandidate = {
  kind: "activities"; sourceRow: number; code: string;
  input: ActivityMutationInput; stakeholderCodes: string[];
};
type VmCandidate = {
  kind: "vm-assets"; sourceRow: number; code: string; input: VmAssetInput;
};
type Candidate = ActivityCandidate | VmCandidate;

export type ImportInspection = {
  rows: SpreadsheetRowResult[];
  valid: number;
  invalid: number;
};

type PreparedImport = ImportInspection & { candidates: Candidate[] };

export function wibDateTimeToIso(value: string): string {
  const matched = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(value);
  if (!matched) throw new SpreadsheetImportError(400, "INVALID_WIB_TIME");
  const utc = jakartaDateTimeToUtc(matched[1], matched[2]);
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

function toActivityCandidate(row: SpreadsheetRow): ActivityCandidate {
  const v = row.values;
  const code = normalizeSourceCode(v.source_code);
  const isoStart = wibDateTimeToIso(v.starts_at_wib || "");
  const isoEnd = wibDateTimeToIso(v.ends_at_wib || "");
  if (new Date(isoEnd) <= new Date(isoStart)) {
    throw new SpreadsheetImportError(400, "INVALID_DATE_ORDER");
  }
  const input = parseActivityMutation({
    title: v.title || "",
    activity_type: v.activity_type || "",
    starts_at: isoStart,
    ends_at: isoEnd,
    pic_name: v.pic_name || "",
    method: v.method || "",
    status: v.status || "",
    description: optional(v.description),
    location: optional(v.location),
    meeting_url: optional(v.meeting_url),
    result_notes: optional(v.result_notes),
    stakeholder_ids: [],
  });
  return {
    kind: "activities", sourceRow: row.row, code, input,
    stakeholderCodes: stakeholderCodes(v.stakeholder_codes || ""),
  };
}

function toVmCandidate(row: SpreadsheetRow): VmCandidate {
  const v = row.values;
  const code = normalizeSourceCode(v.asset_code || "");
  const cpu = optional(v.v_cpu);
  if (cpu && !/^\d+$/.test(cpu)) {
    throw new SpreadsheetImportError(400, "INVALID_VCPU");
  }
  const input = parseVmAssetMutation({
    asset_code: code,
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
    status: v.status || "active",
    location: optional(v.location),
    owner: optional(v.owner),
    notes: optional(v.notes),
  });
  return { kind: "vm-assets", sourceRow: row.row, code, input };
}

export async function prepareSpreadsheetImport(
  kind: ImportKind,
  rows: SpreadsheetRow[],
): Promise<PreparedImport> {
  const inspectionRows: SpreadsheetRowResult[] = [];
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const errors: string[] = [];
    const displayCode = row.values.source_code || row.values.asset_code || null;
    const name = row.values.title || row.values.name || null;
    try {
      const item = kind === "activities" ? toActivityCandidate(row) : toVmCandidate(row);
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

  const [existingActivities, existingAssets, stakeholders, activeRefs] = await Promise.all([
    kind === "activities" ? prisma.ctisActivity.findMany({
      where: { importCode: { in: allCodes } },
      select: { importCode: true }, take: 500,
    }) : Promise.resolve([]),
    kind === "vm-assets" ? prisma.vmAsset.findMany({
      where: { assetCode: { in: allCodes, mode: "insensitive" } },
      select: { assetCode: true }, take: 500,
    }) : Promise.resolve([]),
    allStakeholderCodes.length ? prisma.stakeholder.findMany({
      where: { archivedAt: null, code: { in: allStakeholderCodes, mode: "insensitive" } },
      select: { id: true, code: true },
    }) : Promise.resolve([]),
    prisma.referenceOption.findMany({
      where: {
        category: { in: kind === "activities"
          ? ["activity_type"]
          : ["vm_operating_system", "vm_hypervisor", "vm_environment"] },
        isActive: true,
      },
      select: { category: true, code: true },
    }),
  ]);

  const existingCodes = new Set([
    ...existingActivities.map((item) => item.importCode?.toLowerCase() || ""),
    ...existingAssets.map((item) => item.assetCode.toLowerCase()),
  ]);
  const stakeholderMap = new Map(stakeholders.map((item) => [item.code.toLowerCase(), item.id]));
  const allowed = new Map<string, Set<string>>();
  for (const option of activeRefs) {
    if (!allowed.has(option.category)) allowed.set(option.category, new Set());
    allowed.get(option.category)!.add(option.code);
  }

  const validCandidates: Candidate[] = [];
  for (const candidate of candidates) {
    const inspection = inspectionRows.find((row) => row.row === candidate.sourceRow)!;
    if (existingCodes.has(candidate.code.toLowerCase())) {
      inspection.errors.push("DUPLICATE_CODE");
    }
    if (candidate.kind === "activities") {
      if (!allowed.get("activity_type")?.has(candidate.input.activityType!)) {
        inspection.errors.push("UNKNOWN_ACTIVITY_TYPE");
      }
      const missingCodes = candidate.stakeholderCodes.filter(
        (code) => !stakeholderMap.has(code.toLowerCase()),
      );
      if (missingCodes.length) inspection.errors.push("UNKNOWN_STAKEHOLDER");
      candidate.input.stakeholderIds = candidate.stakeholderCodes.map(
        (code) => stakeholderMap.get(code.toLowerCase())!,
      ).filter(Boolean);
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
          where: { importCode: { in: keys } }, select: { id: true }, take: 1,
        })
      : await tx.vmAsset.findMany({
          where: { assetCode: { in: keys, mode: "insensitive" } }, select: { id: true }, take: 1,
        });
    if (duplicates.length) throw new SpreadsheetImportError(409, "IMPORT_CONFLICT");

    for (const item of inspection.candidates) {
      if (item.kind === "activities") {
        await createActivity(item.input, actorId, undefined, tx, item.code);
      } else {
        await createVmAsset(item.input, actorId, undefined, tx);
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
