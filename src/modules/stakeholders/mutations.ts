import { Prisma } from "@prisma/client";
import { newInternalIdentity } from "@/lib/internal-identity";

import { withPrismaTransaction } from "@/lib/with-prisma-transaction";
import { referenceCodeIsSelectable } from "@/modules/admin/reference-options";
import {
  assertIntegrationActor,
  integrationAuditMetadata,
  type IntegrationMutationContext,
} from "@/modules/auth/integration-context";
import { stakeholderStatuses, type StakeholderStatus } from "@/modules/stakeholders/contract";
import { isStakeholderYear, type StakeholderDatePrecision } from "@/modules/stakeholders/year";
import { isSectorSupervisorCode } from "@/modules/stakeholders/sector-supervisors";
import { isCtisLabelCode } from "@/modules/stakeholders/ctis-labeling";
import { classificationPairError, managedAlias } from "@/modules/stakeholders/managed-classification";
import { loadClassificationCatalog } from "@/modules/stakeholders/managed-classification-db";

export const stakeholderMutationStatuses = stakeholderStatuses;

export type StakeholderMutationInput = {
  code?: string;
  name?: string;
  legalName?: string | null;
  stakeholderType?: string | null;
  sectorId?: string | null;
  ownershipTypeCode?: string | null;
  industrySubsectorCode?: string | null;
  sectorSupervisorCode?: string | null;
  ctisLabelCode?: string | null;
  parentStakeholderId?: string | null;
  primaryContact?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  status?: StakeholderStatus;
  notes?: string | null;
  picName?: string | null;
  submittedAt?: Date | null;
  implementedAt?: Date | null;
  /** Internal precision markers; not database columns or user-facing fields. */
  submittedAtYearOnly?: true;
  implementedAtYearOnly?: true;
};

export class StakeholderMutationError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    readonly code: string,
    readonly field?: string,
  ) {
    super(code);
  }
}

function precisionForInput(date: Date | null | undefined, isYearOnly?: true): StakeholderDatePrecision {
  return date ? (isYearOnly ? "year" : "day") : null;
}

function isPreciseDate(date: Date, precision: StakeholderDatePrecision): boolean {
  if (precision === "day") return true;
  // A legacy January 1 date has unknown precision, not proven day-level.
  return precision === null && !(date.getUTCMonth() === 0 && date.getUTCDate() === 1);
}

function validateDateOrder(
  submittedAt: Date | null, implementedAt: Date | null,
  submittedPrecision: StakeholderDatePrecision = null,
  implementedPrecision: StakeholderDatePrecision = null,
): void {
  if (!submittedAt || !implementedAt) return;
  const wrongYear = implementedAt.getUTCFullYear() < submittedAt.getUTCFullYear();
  const wrongExactDay = submittedAt.getUTCFullYear() === implementedAt.getUTCFullYear() &&
    isPreciseDate(submittedAt, submittedPrecision) &&
    isPreciseDate(implementedAt, implementedPrecision) &&
    implementedAt < submittedAt;
  if (wrongYear || wrongExactDay) {
    throw new StakeholderMutationError(400, "INVALID_DATE_ORDER", "implemented_at");
  }
}

const allowedFields = new Set([
  "code",
  "name",
  "legal_name",
  "stakeholder_type",
  "sector_id",
  "ownership_type",
  "industry_subsector",
  "pembina_sektor",
  "labeling_ctis",
  "parent_stakeholder_id",
  "primary_contact",
  "email",
  "phone",
  "website",
  "status",
  "notes",
  "pic_name",
  "submitted_at",
  "implemented_at",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(
  value: unknown,
  field: string,
  maximum: number,
  nullable = false,
): string | null | undefined {
  if (value === null && nullable) return null;
  if (typeof value !== "string") throw new StakeholderMutationError(400, "INVALID_FIELD", field);
  const normalized = value.trim();
  if (!normalized && nullable) return null;
  if (!normalized || normalized.length > maximum) {
    throw new StakeholderMutationError(400, "INVALID_FIELD", field);
  }
  return normalized;
}

function readDate(value: unknown, field: string): Date | null {
  if (value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new StakeholderMutationError(400, "INVALID_FIELD", field);
  }
  // Form and CSV accept YYYY. Keep YYYY-MM-DD for existing integrations and
  // imports, without exposing precision in the stakeholder UI.
  const dateText = isStakeholderYear(value) ? value + "-01-01" : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    throw new StakeholderMutationError(400, "INVALID_FIELD", field);
  }
  const date = new Date(`${dateText}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateText) {
    throw new StakeholderMutationError(400, "INVALID_FIELD", field);
  }
  return date;
}

export function parseStakeholderMutation(value: unknown, partial = false): StakeholderMutationInput {
  if (!isRecord(value)) throw new StakeholderMutationError(400, "INVALID_BODY");
  for (const key of Object.keys(value)) {
    if (!allowedFields.has(key)) throw new StakeholderMutationError(400, "INVALID_FIELD", key);
  }
  if (!partial && (!("name" in value) || !("status" in value))) {
    throw new StakeholderMutationError(400, "REQUIRED_FIELD");
  }
  if (partial && Object.keys(value).length === 0) {
    throw new StakeholderMutationError(400, "EMPTY_UPDATE");
  }

  const input: StakeholderMutationInput = {};
  if ("code" in value) {
    const code = readText(value.code, "code", 64);
    if (!code || !/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/.test(code)) {
      throw new StakeholderMutationError(400, "INVALID_FIELD", "code");
    }
    input.code = code;
  }
  if ("name" in value) input.name = readText(value.name, "name", 160) ?? undefined;
  if ("legal_name" in value) input.legalName = readText(value.legal_name, "legal_name", 200, true);
  if ("stakeholder_type" in value) input.stakeholderType = readText(value.stakeholder_type, "stakeholder_type", 80, true);
  if ("sector_id" in value) {
    input.sectorId =
      value.sector_id === null || value.sector_id === ""
        ? null
        : readText(value.sector_id, "sector_id", 64) ?? null;
  }
  if ("ownership_type" in value) input.ownershipTypeCode = readText(value.ownership_type, "ownership_type", 64, true);
  if ("industry_subsector" in value) input.industrySubsectorCode = readText(value.industry_subsector, "industry_subsector", 64, true);
  if ("pembina_sektor" in value) {
    const code = readText(value.pembina_sektor, "pembina_sektor", 64, true);
    if (code && !isSectorSupervisorCode(code) && !managedAlias(code)) {
      throw new StakeholderMutationError(400, "INVALID_FIELD", "pembina_sektor");
    }
    input.sectorSupervisorCode = code;
  }
  if ("labeling_ctis" in value) {
    const code = readText(value.labeling_ctis, "labeling_ctis", 64, true);
    if (code && !isCtisLabelCode(code) && !managedAlias(code)) {
      throw new StakeholderMutationError(400, "INVALID_FIELD", "labeling_ctis");
    }
    input.ctisLabelCode = code;
  }
  if ("parent_stakeholder_id" in value) input.parentStakeholderId = readText(value.parent_stakeholder_id, "parent_stakeholder_id", 64, true);
  if ("primary_contact" in value) input.primaryContact = readText(value.primary_contact, "primary_contact", 160, true);
  if ("email" in value) {
    const email = readText(value.email, "email", 254, true);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new StakeholderMutationError(400, "INVALID_FIELD", "email");
    }
    input.email = email;
  }
  if ("phone" in value) input.phone = readText(value.phone, "phone", 48, true);
  if ("website" in value) {
    const website = readText(value.website, "website", 2048, true);
    if (website) {
      try {
        const url = new URL(website);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid URL protocol.");
      } catch {
        throw new StakeholderMutationError(400, "INVALID_FIELD", "website");
      }
    }
    input.website = website;
  }
  if ("status" in value) {
    if (
      typeof value.status !== "string" ||
      !(stakeholderStatuses as readonly string[]).includes(value.status)
    ) {
      throw new StakeholderMutationError(400, "INVALID_FIELD", "status");
    }
    input.status = value.status as StakeholderStatus;
  }
  if ("notes" in value) input.notes = readText(value.notes, "notes", 4000, true);
  if ("pic_name" in value) input.picName = readText(value.pic_name, "pic_name", 160, true);
  if ("submitted_at" in value) {
    input.submittedAt = readDate(value.submitted_at, "submitted_at");
    if (isStakeholderYear(value.submitted_at)) input.submittedAtYearOnly = true;
  }
  if ("implemented_at" in value) {
    input.implementedAt = readDate(value.implemented_at, "implemented_at");
    if (isStakeholderYear(value.implemented_at)) input.implementedAtYearOnly = true;
  }
  if ("submitted_at" in value && "implemented_at" in value) {
    validateDateOrder(
      input.submittedAt ?? null, input.implementedAt ?? null,
      precisionForInput(input.submittedAt, input.submittedAtYearOnly),
      precisionForInput(input.implementedAt, input.implementedAtYearOnly),
    );
  }

  return input;
}

function duplicateError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new StakeholderMutationError(409, "DUPLICATE_STAKEHOLDER");
  }
  // The SQL guard installed by the profile-v2 migration protects even direct
  // DB writes from circular relationships and cross-category references.
  if (error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2003" || error.code === "P2004")) {
    throw new StakeholderMutationError(400, "INVALID_PROFILE_RELATION");
  }
  throw error;
}

/** Resolve stable reference codes to immutable FK IDs inside the write transaction. */
async function resolveOption(
  tx: Prisma.TransactionClient,
  category: "ownership_type" | "industry_subsector",
  code: string | null | undefined,
  sectorId: string | null,
  existingId?: string | null,
): Promise<string | null | undefined> {
  if (code === undefined) return undefined;
  if (code === null) return null;
  const option = await tx.referenceOption.findUnique({
    where: { category_code: { category, code } },
    select: { id: true, sectorId: true },
  });
  if (!option) throw new StakeholderMutationError(400, "INVALID_REFERENCE", category);
  const unchanged = existingId === option.id;
  if (!await referenceCodeIsSelectable(tx, category, code, unchanged ? code : undefined)) {
    throw new StakeholderMutationError(400, "INVALID_REFERENCE", category);
  }
  if (category === "industry_subsector" && option.sectorId !== sectorId) {
    throw new StakeholderMutationError(400, "INVALID_SUBSECTOR", "industry_subsector");
  }
  return option.id;
}

async function validateParent(
  tx: Prisma.TransactionClient,
  parentId: string | null | undefined,
  selfId?: string,
  existingId?: string | null,
): Promise<void> {
  if (!parentId) return;
  if (parentId === selfId) throw new StakeholderMutationError(400, "INVALID_PARENT", "parent_stakeholder_id");
  const parent = await tx.stakeholder.findUnique({
    where: { id: parentId }, select: { id: true, archivedAt: true },
  });
  if (!parent || (parent.archivedAt && parentId !== existingId)) {
    throw new StakeholderMutationError(400, "INVALID_PARENT", "parent_stakeholder_id");
  }
  if (selfId) {
    const seen = new Set<string>();
    let cursor: string | null = parentId;
    while (cursor) {
      if (cursor === selfId || seen.has(cursor) || seen.size >= 1000) {
        throw new StakeholderMutationError(400, "PARENT_CYCLE", "parent_stakeholder_id");
      }
      seen.add(cursor);
      const record: { parentStakeholderId: string | null } | null = await tx.stakeholder.findUnique({
        where: { id: cursor }, select: { parentStakeholderId: true },
      });
      cursor = record?.parentStakeholderId ?? null;
    }
  }
  // The DB guard additionally rejects cycles if concurrent writers race.
}

export async function assertManagedClassification(
  tx: Prisma.TransactionClient,
  supervisor?: string | null,
  label?: string | null,
  oldSupervisor?: string | null,
  oldLabel?: string | null,
) {
  if (!supervisor && !label) return;
  // Lock selected options before reading their state; the database enforces
  // the parent/child association in the same write transaction.
  for (const [category, code, previous] of [
    ["sector_supervisor", supervisor, oldSupervisor],
    ["ctis_label", label, oldLabel],
  ] as const) {
    if (code && !await referenceCodeIsSelectable(tx, category, code, previous)) {
      throw new StakeholderMutationError(400, "INVALID_FIELD", category === "ctis_label" ? "labeling_ctis" : "pembina_sektor");
    }
  }
  const invalid = classificationPairError(await loadClassificationCatalog(tx), supervisor, label, oldSupervisor, oldLabel);
  if (invalid) throw new StakeholderMutationError(400, invalid === "pair" ? "INVALID_CTIS_LABEL_PARENT" : "INVALID_FIELD", invalid === "pair" ? "labeling_ctis" : invalid);
}

function requireProfileClassification(sectorId?: string | null, stakeholderType?: string | null) {
  if (!sectorId || !stakeholderType || stakeholderType === "organization") {
    throw new StakeholderMutationError(400, "REQUIRED_CLASSIFICATION");
  }
}

async function assertUniqueStakeholder(
  transaction: Prisma.TransactionClient,
  input: StakeholderMutationInput,
  exceptId?: string,
): Promise<void> {
  if (input.stakeholderType) {
    if (!/^ORG00[1-9]$/.test(input.stakeholderType)) {
      throw new StakeholderMutationError(400, "INVALID_FIELD", "stakeholder_type");
    }
    const existingType = exceptId
      ? await transaction.stakeholder.findUnique({
          where: { id: exceptId }, select: { stakeholderType: true },
        })
      : null;
    const allowed = await referenceCodeIsSelectable(
      transaction, "organization_type", input.stakeholderType, existingType?.stakeholderType,
    );
    if (!allowed) throw new StakeholderMutationError(400, "INVALID_FIELD", "stakeholder_type");
  }
  if (input.sectorId) {
    const sector = await transaction.sector.findFirst({
      where: { id: input.sectorId, isActive: true },
      select: { id: true },
    });
    if (!sector) {
      // A retired sector stays valid on a stakeholder that already uses it,
      // but cannot be selected for a new or different stakeholder.
      const unchangedLegacySector = exceptId
        ? await transaction.stakeholder.findFirst({
            where: { id: exceptId, sectorId: input.sectorId },
            select: { id: true },
          })
        : null;
      if (!unchangedLegacySector) {
        throw new StakeholderMutationError(400, "INVALID_SECTOR", "sector_id");
      }
    }
  }
  if (input.code) {
    const duplicateCode = await transaction.stakeholder.findFirst({
      where: { code: input.code, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (duplicateCode) throw new StakeholderMutationError(409, "DUPLICATE_CODE", "code");
  }
  if (input.name) {
    const duplicateName = await transaction.stakeholder.findFirst({
      where: {
        name: { equals: input.name, mode: "insensitive" },
        archivedAt: null,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (duplicateName) throw new StakeholderMutationError(409, "DUPLICATE_NAME", "name");
  }
}

function auditDetails(input: StakeholderMutationInput) {
  return { changed_fields: Object.keys(input).filter(key => !key.endsWith("YearOnly")).sort() };
}

export async function createStakeholder(
  input: StakeholderMutationInput,
  actorId: string,
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
): Promise<string> {
  const generatedId = input.code === undefined ? newInternalIdentity() : undefined;
  const code = input.code ?? generatedId!;
  const name = input.name;
  const status = input.status;
  if (!code || !name || !status) {
    throw new StakeholderMutationError(400, "REQUIRED_FIELD");
  }
  requireProfileClassification(input.sectorId, input.stakeholderType);
  validateDateOrder(
    input.submittedAt ?? null, input.implementedAt ?? null,
    precisionForInput(input.submittedAt, input.submittedAtYearOnly),
    precisionForInput(input.implementedAt, input.implementedAtYearOnly),
  );
  try {
    return await withPrismaTransaction(transaction, async (transaction) => {
      if (integration) await assertIntegrationActor(transaction, actorId, integration);
      await assertUniqueStakeholder(transaction, input);
      await assertManagedClassification(transaction, input.sectorSupervisorCode, input.ctisLabelCode);
      const ownershipOptionId = await resolveOption(transaction, "ownership_type", input.ownershipTypeCode, input.sectorId ?? null);
      const subsectorOptionId = await resolveOption(transaction, "industry_subsector", input.industrySubsectorCode, input.sectorId ?? null);
      await validateParent(transaction, input.parentStakeholderId);
      const stakeholder = await transaction.stakeholder.create({
        data: {
          ...(generatedId ? { id: generatedId } : {}),
          code,
          name,
          status,
          legalName: input.legalName ?? null,
          stakeholderType: input.stakeholderType!,
          sectorId: input.sectorId!,
          ownershipOptionId: ownershipOptionId ?? null,
          subsectorOptionId: subsectorOptionId ?? null,
          sectorSupervisorCode: input.sectorSupervisorCode ?? null,
          ctisLabelCode: input.ctisLabelCode ?? null,
          parentStakeholderId: input.parentStakeholderId ?? null,
          primaryContact: input.primaryContact ?? null,
          email: input.email ?? null,
          phone: input.phone ?? null,
          website: input.website ?? null,
          notes: input.notes ?? null,
          picName: input.picName ?? null,
          submittedAt: input.submittedAt ?? null,
          implementedAt: input.implementedAt ?? null,
          submittedAtPrecision: precisionForInput(input.submittedAt, input.submittedAtYearOnly),
          implementedAtPrecision: precisionForInput(input.implementedAt, input.implementedAtYearOnly),
          createdById: actorId,
        },
        select: { id: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "stakeholder.created",
          entityType: "stakeholder",
          entityId: stakeholder.id,
          ...integrationAuditMetadata(integration),
          message: "Stakeholder record created.",
          details: auditDetails(input),
        },
      });
      await transaction.stakeholderActivity.create({
        data: {
          stakeholderId: stakeholder.id,
          category: "stakeholder",
          description: "Profil stakeholder dibuat.",
        },
      });
      return stakeholder.id;
    });
  } catch (error) {
    duplicateError(error);
  }
}

export async function updateStakeholder(
  id: string,
  input: StakeholderMutationInput,
  actorId: string,
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
  options?: { expectedVersion?: number },
): Promise<boolean> {
  try {
    return await withPrismaTransaction(transaction, async (transaction) => {
      if (integration) await assertIntegrationActor(transaction, actorId, integration);
      const existing = await transaction.stakeholder.findFirst({
        where: { id, archivedAt: null },
        select: {
          id: true, submittedAt: true, implementedAt: true,
          submittedAtPrecision: true, implementedAtPrecision: true,
          stakeholderType: true, sectorId: true, status: true, version: true,
          sectorSupervisorCode: true, ctisLabelCode: true,
          ownershipOptionId: true, subsectorOptionId: true, parentStakeholderId: true,
          subsectorOption: { select: { sectorId: true } },
        },
      });
      if (!existing) return false;
      const nextSupervisor = input.sectorSupervisorCode === undefined
        ? existing.sectorSupervisorCode : input.sectorSupervisorCode;
      const nextCtisLabel = input.ctisLabelCode === undefined
        ? existing.ctisLabelCode : input.ctisLabelCode;
      await assertManagedClassification(transaction, nextSupervisor, nextCtisLabel,
        existing.sectorSupervisorCode, existing.ctisLabelCode);
      const expectedVersion = options?.expectedVersion ?? integration?.expectedVersion;
      if (expectedVersion !== undefined && existing.version !== expectedVersion) {
        throw new StakeholderMutationError(409, "VERSION_CONFLICT");
      }
      // The form omits unchanged date fields; an explicitly submitted YYYY
      // means change precision to year (and clear the previous exact day).
      const nextSubmitted = input.submittedAt;
      const nextImplemented = input.implementedAt;
      const submittedPrecision = nextSubmitted === undefined
        ? existing.submittedAtPrecision as StakeholderDatePrecision
        : precisionForInput(nextSubmitted, input.submittedAtYearOnly);
      const implementedPrecision = nextImplemented === undefined
        ? existing.implementedAtPrecision as StakeholderDatePrecision
        : precisionForInput(nextImplemented, input.implementedAtYearOnly);
      validateDateOrder(
        nextSubmitted === undefined ? existing.submittedAt : nextSubmitted,
        nextImplemented === undefined ? existing.implementedAt : nextImplemented,
        submittedPrecision, implementedPrecision,
      );
      const nextSector = input.sectorId === undefined ? existing.sectorId : input.sectorId;
      const nextType = input.stakeholderType === undefined ? existing.stakeholderType : input.stakeholderType;
      if (input.sectorId !== undefined || input.stakeholderType !== undefined ||
          (input.status === "active" && existing.status !== "active")) {
        requireProfileClassification(nextSector, nextType);
      }
      if (input.sectorId !== undefined && input.sectorId !== existing.sectorId &&
          input.industrySubsectorCode === undefined && existing.subsectorOptionId) {
        throw new StakeholderMutationError(400, "SUBSECTOR_REQUIRES_REVIEW", "industry_subsector");
      }
      await assertUniqueStakeholder(transaction, input, id);
      const ownershipOptionId = await resolveOption(transaction, "ownership_type",
        input.ownershipTypeCode, nextSector ?? null, existing.ownershipOptionId);
      const subsectorOptionId = await resolveOption(transaction, "industry_subsector",
        input.industrySubsectorCode, nextSector ?? null, existing.subsectorOptionId);
      if (input.sectorId !== undefined && input.industrySubsectorCode === undefined &&
          existing.subsectorOption?.sectorId !== null && existing.subsectorOption?.sectorId !== undefined &&
          existing.subsectorOption.sectorId !== nextSector) {
        throw new StakeholderMutationError(400, "INVALID_SUBSECTOR", "industry_subsector");
      }
      await validateParent(transaction, input.parentStakeholderId, id, existing.parentStakeholderId);

      const data: Prisma.StakeholderUncheckedUpdateInput = {};
      if (input.code !== undefined) data.code = input.code;
      if (input.name !== undefined) data.name = input.name;
      if (input.legalName !== undefined) data.legalName = input.legalName;
      if (input.stakeholderType !== undefined) data.stakeholderType = input.stakeholderType;
      if (input.sectorId !== undefined) data.sectorId = input.sectorId;
      if (ownershipOptionId !== undefined) data.ownershipOptionId = ownershipOptionId;
      if (subsectorOptionId !== undefined) data.subsectorOptionId = subsectorOptionId;
      if (input.sectorSupervisorCode !== undefined) data.sectorSupervisorCode = input.sectorSupervisorCode;
      if (input.ctisLabelCode !== undefined) data.ctisLabelCode = input.ctisLabelCode;
      if (input.parentStakeholderId !== undefined) data.parentStakeholderId = input.parentStakeholderId;
      if (input.primaryContact !== undefined) data.primaryContact = input.primaryContact;
      if (input.email !== undefined) data.email = input.email;
      if (input.phone !== undefined) data.phone = input.phone;
      if (input.website !== undefined) data.website = input.website;
      if (input.status !== undefined) data.status = input.status;
      if (input.notes !== undefined) data.notes = input.notes;
      if (input.picName !== undefined) data.picName = input.picName;
      if (nextSubmitted !== undefined) {
        data.submittedAt = nextSubmitted;
        data.submittedAtPrecision = submittedPrecision;
      }
      if (nextImplemented !== undefined) {
        data.implementedAt = nextImplemented;
        data.implementedAtPrecision = implementedPrecision;
      }

      const updated = await transaction.stakeholder.updateMany({
        where: {
          id,
          archivedAt: null,
          ...(input.stakeholderType !== undefined ? { stakeholderType: existing.stakeholderType } : {}),
          ...(expectedVersion !== undefined ? { version: expectedVersion } : {}),
        },
        data: { ...data, version: { increment: 1 } },
      });
      if (updated.count !== 1) throw new StakeholderMutationError(409, "VERSION_CONFLICT");
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "stakeholder.updated",
          entityType: "stakeholder",
          entityId: id,
          ...integrationAuditMetadata(integration),
          message: "Stakeholder record updated.",
          details: auditDetails(input),
        },
      });
      await transaction.stakeholderActivity.create({
        data: {
          stakeholderId: id,
          category: "stakeholder",
          description: "Informasi stakeholder diperbarui.",
        },
      });
      return true;
    });
  } catch (error) {
    duplicateError(error);
  }
}

export async function setStakeholderArchived(
  id: string,
  archived: boolean,
  actorId: string,
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
): Promise<boolean> {
  return withPrismaTransaction(transaction, async (transaction) => {
    if (integration) await assertIntegrationActor(transaction, actorId, integration);
    const existing = await transaction.stakeholder.findUnique({
      where: { id },
      select: { id: true, archivedAt: true, version: true },
    });
    if (!existing) return false;
    if (integration?.expectedVersion !== undefined && existing.version !== integration.expectedVersion) {
      throw new StakeholderMutationError(409, "VERSION_CONFLICT");
    }
    if (Boolean(existing.archivedAt) === archived) return true;

    const updated = await transaction.stakeholder.updateMany({
      where: {
        id,
        ...(integration?.expectedVersion !== undefined ? { version: integration.expectedVersion } : {}),
      },
      data: { archivedAt: archived ? new Date() : null, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new StakeholderMutationError(409, "VERSION_CONFLICT");
    await transaction.auditLog.create({
      data: {
        actorId,
        action: archived ? "stakeholder.archived" : "stakeholder.restored",
        entityType: "stakeholder",
        entityId: id,
        ...integrationAuditMetadata(integration),
        message: archived ? "Stakeholder record archived." : "Stakeholder record restored.",
      },
    });
    await transaction.stakeholderActivity.create({
      data: {
        stakeholderId: id,
        category: "stakeholder",
        description: archived ? "Stakeholder diarsipkan." : "Stakeholder dipulihkan dari arsip.",
      },
    });
    return true;
  });
}
