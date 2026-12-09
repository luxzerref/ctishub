import { isIP } from "node:net";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { withPrismaTransaction } from "@/lib/with-prisma-transaction";
import { assertUserPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { ndaValidityTypes, normalizeNdaValidityType, type NdaValidityType } from "@/modules/stakeholders/nda-reminders";
import { ndaAgreementStages, type NdaAgreementStage } from "@/modules/stakeholders/nda-selection";

export class StakeholderDomainMutationError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    readonly code: string,
    readonly field?: string,
  ) {
    super(code);
  }
}

type MilestoneInput = {
  title?: string;
  description?: string | null;
  status?: "planned" | "in_progress" | "completed" | "blocked";
  dueAt?: Date | null;
  completedAt?: Date | null;
};

type NdaInput = {
  ndaNumber?: string;
  bssnNumber?: string | null;
  stakeholderNumber?: string | null;
  bssnSignerName?: string | null;
  bssnSignerTitle?: string | null;
  stakeholderSignerName?: string | null;
  stakeholderSignerTitle?: string | null;
  validityType?: NdaValidityType;
  agreementStage?: NdaAgreementStage;
  documentId?: string | null;
  signedAt?: Date | null;
  effectiveAt?: Date | null;
  expiresAt?: Date | null;
  ownerName?: string | null;
  documentReference?: string | null;
  classification?: string | null;
  notes?: string | null;
};

type IpAssetInput = {
  ipCidr?: string;
  domainName?: string | null;
  label?: string;
  environment?: string | null;
  purpose?: string | null;
  verifiedAt?: Date | null;
  classification?: string | null;
  notes?: string | null;
};

type CsirtInput = {
  teamName?: string;
  status?: "unverified" | "verified" | "formed" | "not_formed" | "verified_demo" | "unverified_demo";
  contactName?: string | null;
  contactEmail?: string | null;
  website?: string | null;
  lastVerifiedAt?: Date | null;
  notes?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, field: string, maximum: number, nullable = false): string | null {
  if (value === null && nullable) return null;
  if (typeof value !== "string") throw new StakeholderDomainMutationError(400, "INVALID_FIELD", field);
  const normalized = value.trim();
  if (!normalized && nullable) return null;
  if (!normalized || normalized.length > maximum) {
    throw new StakeholderDomainMutationError(400, "INVALID_FIELD", field);
  }
  return normalized;
}

function readRequiredText(value: unknown, field: string, maximum: number): string {
  const text = readText(value, field, maximum);
  if (text === null) throw new StakeholderDomainMutationError(400, "INVALID_FIELD", field);
  return text;
}

function readDate(value: unknown, field: string): Date | null {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new StakeholderDomainMutationError(400, "INVALID_FIELD", field);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new StakeholderDomainMutationError(400, "INVALID_FIELD", field);
  }
  return date;
}

function validateKeys(value: Record<string, unknown>, expected: readonly string[], partial: boolean): void {
  if (Object.keys(value).some((key) => !expected.includes(key))) {
    throw new StakeholderDomainMutationError(400, "INVALID_FIELD");
  }
  if (partial && Object.keys(value).length === 0) {
    throw new StakeholderDomainMutationError(400, "EMPTY_UPDATE");
  }
}

export function parseMilestoneInput(value: unknown, partial = false): MilestoneInput {
  if (!isRecord(value)) throw new StakeholderDomainMutationError(400, "INVALID_BODY");
  validateKeys(value, ["title", "description", "status", "due_at", "completed_at"], partial);
  if (!partial && !("title" in value)) throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD");
  const result: MilestoneInput = {};
  if ("title" in value) result.title = readRequiredText(value.title, "title", 160);
  if ("description" in value) result.description = readText(value.description, "description", 4000, true);
  if ("status" in value) {
    if (!["planned", "in_progress", "completed", "blocked"].includes(String(value.status))) {
      throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "status");
    }
    result.status = value.status as NonNullable<MilestoneInput["status"]>;
  }
  if ("due_at" in value) result.dueAt = readDate(value.due_at, "due_at");
  if ("completed_at" in value) result.completedAt = readDate(value.completed_at, "completed_at");
  if (result.status === "completed" && (result.completedAt === null || (!partial && result.completedAt === undefined))) {
    throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "completed_at");
  }
  return result;
}

function milestoneAuditDetails(input: MilestoneInput) {
  return { changed_fields: Object.keys(input).sort() };
}

async function assertStakeholderExists(transaction: Prisma.TransactionClient, stakeholderId: string) {
  const stakeholder = await transaction.stakeholder.findFirst({
    where: { id: stakeholderId, archivedAt: null },
    select: { id: true },
  });
  if (!stakeholder) throw new StakeholderDomainMutationError(404, "NOT_FOUND");
}

export async function createStakeholderMilestone(
  stakeholderId: string,
  input: MilestoneInput,
  actorId: string,
): Promise<string> {
  const title = input.title;
  if (!title) throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD");
  return prisma.$transaction(async (transaction) => {
    await assertStakeholderExists(transaction, stakeholderId);
    const milestone = await transaction.stakeholderMilestone.create({
      data: {
        stakeholderId,
        title,
        description: input.description ?? null,
        status: input.status ?? "planned",
        dueAt: input.dueAt ?? null,
        completedAt: input.completedAt ?? null,
        createdById: actorId,
      },
      select: { id: true },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "stakeholder.milestone.created",
        entityType: "stakeholder_milestone",
        entityId: milestone.id,
        message: "Stakeholder milestone created.",
        details: milestoneAuditDetails(input),
      },
    });
    await transaction.stakeholderActivity.create({
      data: { stakeholderId, category: "progress", description: "Milestone progres ditambahkan." },
    });
    return milestone.id;
  });
}

export async function updateStakeholderMilestone(
  stakeholderId: string,
  milestoneId: string,
  input: MilestoneInput,
  actorId: string,
): Promise<boolean> {
  return prisma.$transaction(async (transaction) => {
    const milestone = await transaction.stakeholderMilestone.findFirst({
      where: { id: milestoneId, stakeholderId, stakeholder: { archivedAt: null } },
      select: { id: true, completedAt: true },
    });
    if (!milestone) return false;
    if (input.status === "completed" && input.completedAt === undefined && !milestone.completedAt) {
      throw new StakeholderDomainMutationError(400, "COMPLETED_DATE_REQUIRED", "completed_at");
    }
    const data: Prisma.StakeholderMilestoneUncheckedUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = input.description;
    if (input.status !== undefined) data.status = input.status;
    if (input.dueAt !== undefined) data.dueAt = input.dueAt;
    if (input.completedAt !== undefined) data.completedAt = input.completedAt;
    await transaction.stakeholderMilestone.update({ where: { id: milestoneId }, data });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "stakeholder.milestone.updated",
        entityType: "stakeholder_milestone",
        entityId: milestoneId,
        message: "Stakeholder milestone updated.",
        details: milestoneAuditDetails(input),
      },
    });
    await transaction.stakeholderActivity.create({
      data: { stakeholderId, category: "progress", description: "Milestone progres diperbarui." },
    });
    return true;
  });
}

export function parseNdaInput(value: unknown, partial = false): NdaInput {
  if (!isRecord(value)) throw new StakeholderDomainMutationError(400, "INVALID_BODY");
  validateKeys(value, ["nda_number", "bssn_number", "stakeholder_number", "bssn_signer_name", "bssn_signer_title",
    "stakeholder_signer_name", "stakeholder_signer_title", "validity_type", "document_id", "agreement_stage",
    "signed_at", "effective_at", "expires_at", "owner_name", "document_reference", "classification", "notes"], partial);
  const result: NdaInput = {};
  if ("nda_number" in value) result.ndaNumber = readRequiredText(value.nda_number, "nda_number", 120);
  if ("bssn_number" in value) result.bssnNumber = readText(value.bssn_number, "bssn_number", 120, true);
  if ("stakeholder_number" in value) result.stakeholderNumber = readText(value.stakeholder_number, "stakeholder_number", 120, true);
  if (!partial && !result.ndaNumber && !result.bssnNumber && !result.stakeholderNumber) {
    throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD", "nda_number");
  }
  if ("bssn_signer_name" in value) result.bssnSignerName = readText(value.bssn_signer_name, "bssn_signer_name", 160, true);
  if ("bssn_signer_title" in value) result.bssnSignerTitle = readText(value.bssn_signer_title, "bssn_signer_title", 160, true);
  if ("stakeholder_signer_name" in value) result.stakeholderSignerName = readText(value.stakeholder_signer_name, "stakeholder_signer_name", 160, true);
  if ("stakeholder_signer_title" in value) result.stakeholderSignerTitle = readText(value.stakeholder_signer_title, "stakeholder_signer_title", 160, true);
  if ("validity_type" in value) {
    if (typeof value.validity_type !== "string" || !(ndaValidityTypes as readonly string[]).includes(value.validity_type)) {
      throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "validity_type");
    }
    result.validityType = value.validity_type as NdaValidityType;
  }
  if ("agreement_stage" in value) {
    if (typeof value.agreement_stage !== "string" || !(ndaAgreementStages as readonly string[]).includes(value.agreement_stage)) throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "agreement_stage");
    result.agreementStage = value.agreement_stage as NdaAgreementStage;
  }
  if ("document_id" in value) {
    if (value.document_id !== null && (typeof value.document_id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(value.document_id))) {
      throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "document_id");
    }
    result.documentId = value.document_id as string | null;
  }
  if ("signed_at" in value) result.signedAt = readDate(value.signed_at, "signed_at");
  if ("effective_at" in value) result.effectiveAt = readDate(value.effective_at, "effective_at");
  if ("expires_at" in value) result.expiresAt = readDate(value.expires_at, "expires_at");
  if ("owner_name" in value) result.ownerName = readText(value.owner_name, "owner_name", 160, true);
  if ("document_reference" in value) result.documentReference = readText(value.document_reference, "document_reference", 240, true);
  if ("classification" in value) result.classification = readText(value.classification, "classification", 80, true);
  if ("notes" in value) result.notes = readText(value.notes, "notes", 2000, true);
  if (result.effectiveAt && result.expiresAt && result.expiresAt < result.effectiveAt) {
    throw new StakeholderDomainMutationError(400, "INVALID_DATE_ORDER", "expires_at");
  }
  if (!partial || (result.validityType !== undefined && result.expiresAt !== undefined)) {
    validateNdaValidity(result.validityType ?? normalizeNdaValidityType(undefined, result.expiresAt), result.expiresAt ?? null);
  }
  return result;
}
function validateNdaValidity(type: NdaValidityType, expiresAt: Date | null) {
  if ((type === "fixed") !== !!expiresAt) throw new StakeholderDomainMutationError(400, "INVALID_NDA_VALIDITY", "expires_at");
}
function ndaAuditDetails(input: NdaInput) {
  return { changed_fields: Object.keys(input).sort() };
}
async function validateNdaDocumentLink(tx: Prisma.TransactionClient, stakeholderId: string, documentId: string | null, actorId: string) {
  // A formal NDA may only bind to an existing document-stakeholder relation.
  // Preserve the document registry ACL, including when deliberately unlinking.
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") throw new StakeholderDomainMutationError(403, "DOCUMENT_REGISTRY_DISABLED");
  for (const permission of ["documents:read", "administration:manage-master-data", "stakeholders:read", "activities:read", "stakeholder-nda:read"]) {
    await assertUserPermission(tx, actorId, permission);
  }
  if (!documentId) return;
  const link = await tx.documentStakeholder.findFirst({
    where: { documentId, stakeholderId, document: { folderKey: "nda-pks", archivedAt: null, archivePendingAt: null } },
    select: { documentId: true },
  });
  if (!link) throw new StakeholderDomainMutationError(404, "NDA_DOCUMENT_NOT_LINKED", "document_id");
}
function ndaWriteError(error: unknown): never {
  if (error instanceof UserPermissionDeniedError) throw new StakeholderDomainMutationError(403, "FORBIDDEN");
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") throw new StakeholderDomainMutationError(409, "DUPLICATE_NDA_NUMBER_OR_DOCUMENT");
    if (error.code === "P2003" || error.code === "P2034") throw new StakeholderDomainMutationError(409, "NDA_RELATION_CHANGED");
  }
  throw error;
}

export async function createStakeholderNda(stakeholderId: string, input: NdaInput, actorId: string, transaction?: Prisma.TransactionClient): Promise<string> {
  const ndaNumber = input.ndaNumber ?? input.bssnNumber ?? input.stakeholderNumber;
  if (!ndaNumber) throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD");
  const validityType = input.validityType ?? normalizeNdaValidityType(undefined, input.expiresAt);
  validateNdaValidity(validityType, input.expiresAt ?? null);
  if (input.agreementStage && !input.documentId) throw new StakeholderDomainMutationError(400, "NDA_DOCUMENT_NOT_LINKED");
  try {
    const operation = async (tx: Prisma.TransactionClient) => {
      await assertStakeholderExists(tx, stakeholderId);
      if (input.documentId) {
        await assertUserPermission(tx, actorId, "stakeholder-nda:create");
        await validateNdaDocumentLink(tx, stakeholderId, input.documentId, actorId);
      }
      const nda = await tx.stakeholderNda.create({
        data: {
          stakeholderId, ndaNumber, bssnNumber: input.bssnNumber ?? null, stakeholderNumber: input.stakeholderNumber ?? null,
          bssnSignerName: input.bssnSignerName ?? null, bssnSignerTitle: input.bssnSignerTitle ?? null,
          stakeholderSignerName: input.stakeholderSignerName ?? null, stakeholderSignerTitle: input.stakeholderSignerTitle ?? null,
          validityType, documentId: input.documentId ?? null,
          ...(input.agreementStage !== undefined ? { agreementStage: input.agreementStage } : {}),
          signedAt: input.signedAt ?? null, effectiveAt: input.effectiveAt ?? null, expiresAt: input.expiresAt ?? null,
          ownerName: input.ownerName ?? null, documentReference: input.documentReference ?? null,
          classification: input.classification ?? null, notes: input.notes ?? null,
        }, select: { id: true },
      });
      await tx.auditLog.create({ data: {
        actorId, action: "stakeholder.nda.created", entityType: "stakeholder_nda", entityId: nda.id,
        message: "Stakeholder NDA metadata created.", details: ndaAuditDetails(input),
      } });
      await tx.stakeholderActivity.create({ data: { stakeholderId, category: "nda", description: "Metadata NDA ditambahkan." } });
      return nda.id;
    };
    return await (transaction ? operation(transaction) : prisma.$transaction(operation, { isolationLevel: "Serializable" }));
  } catch (error) { return ndaWriteError(error); }
}

export async function updateStakeholderNda(stakeholderId: string, ndaId: string, input: NdaInput, actorId: string, transaction?: Prisma.TransactionClient): Promise<boolean> {
  try {
    const operation = async (tx: Prisma.TransactionClient) => {
      const existing = await tx.stakeholderNda.findFirst({
        where: { id: ndaId, stakeholderId, stakeholder: { archivedAt: null } },
        select: { id: true, ndaNumber: true, bssnNumber: true, stakeholderNumber: true,
          effectiveAt: true, expiresAt: true, validityType: true, documentId: true, agreementStage: true, selectionStatus: true },
      });
      if (!existing) return false;
      const effectiveAt = input.effectiveAt === undefined ? existing.effectiveAt : input.effectiveAt;
      const expiresAt = input.expiresAt === undefined ? existing.expiresAt : input.expiresAt;
      const validityType = input.validityType ?? (input.expiresAt === undefined
        ? normalizeNdaValidityType(existing.validityType, existing.expiresAt)
        : normalizeNdaValidityType(input.expiresAt === null ? "unknown" : "fixed", input.expiresAt));
      validateNdaValidity(validityType, expiresAt);
      if (effectiveAt && expiresAt && expiresAt < effectiveAt) {
        throw new StakeholderDomainMutationError(400, "INVALID_DATE_ORDER", "expires_at");
      }
      const documentId = input.documentId === undefined ? existing.documentId : input.documentId;
      if (existing.selectionStatus === "primary" && ((input.documentId !== undefined && input.documentId !== existing.documentId) || (input.agreementStage !== undefined && input.agreementStage !== "final"))) {
        throw new StakeholderDomainMutationError(409, "NDA_PRIMARY_PROTECTED");
      }
      if (input.agreementStage !== undefined || (input.documentId !== undefined && input.documentId !== existing.documentId)) {
        await assertUserPermission(tx, actorId, "stakeholder-nda:update");
        await validateNdaDocumentLink(tx, stakeholderId, documentId, actorId);
      }
      if (input.agreementStage !== undefined && !documentId) throw new StakeholderDomainMutationError(400, "NDA_DOCUMENT_NOT_LINKED");
      const data: Prisma.StakeholderNdaUncheckedUpdateInput = {};
      // Keep legacy unassigned numbers verbatim. Only a modern canonical number
      // (already equal to one of the explicit party numbers) follows edits.
      const bssn = input.bssnNumber === undefined ? existing.bssnNumber : input.bssnNumber;
      const stakeholder = input.stakeholderNumber === undefined ? existing.stakeholderNumber : input.stakeholderNumber;
      const modern = existing.ndaNumber === existing.bssnNumber || existing.ndaNumber === existing.stakeholderNumber;
      if (input.ndaNumber !== undefined) data.ndaNumber = input.ndaNumber;
      else if (modern && (input.bssnNumber !== undefined || input.stakeholderNumber !== undefined)) {
        data.ndaNumber = bssn ?? stakeholder ?? existing.ndaNumber;
      }
      if (input.bssnNumber !== undefined) data.bssnNumber = input.bssnNumber;
      if (input.stakeholderNumber !== undefined) data.stakeholderNumber = input.stakeholderNumber;
      if (input.bssnSignerName !== undefined) data.bssnSignerName = input.bssnSignerName;
      if (input.bssnSignerTitle !== undefined) data.bssnSignerTitle = input.bssnSignerTitle;
      if (input.stakeholderSignerName !== undefined) data.stakeholderSignerName = input.stakeholderSignerName;
      if (input.stakeholderSignerTitle !== undefined) data.stakeholderSignerTitle = input.stakeholderSignerTitle;
      if (input.documentId !== undefined) data.documentId = input.documentId;
      if (input.agreementStage !== undefined) data.agreementStage = input.agreementStage;
      if (input.signedAt !== undefined) data.signedAt = input.signedAt;
      if (input.effectiveAt !== undefined) data.effectiveAt = input.effectiveAt;
      if (input.expiresAt !== undefined) data.expiresAt = input.expiresAt;
      if (input.validityType !== undefined || input.expiresAt !== undefined) data.validityType = validityType;
      if (input.ownerName !== undefined) data.ownerName = input.ownerName;
      if (input.documentReference !== undefined) data.documentReference = input.documentReference;
      if (input.classification !== undefined) data.classification = input.classification;
      if (input.notes !== undefined) data.notes = input.notes;
      await tx.stakeholderNda.update({ where: { id: ndaId }, data });
      await tx.auditLog.create({ data: {
        actorId, action: "stakeholder.nda.updated", entityType: "stakeholder_nda", entityId: ndaId,
        message: "Stakeholder NDA metadata updated.", details: ndaAuditDetails(input),
      } });
      await tx.stakeholderActivity.create({ data: { stakeholderId, category: "nda", description: "Metadata NDA diperbarui." } });
      return true;
    };
    return await (transaction ? operation(transaction) : prisma.$transaction(operation, { isolationLevel: "Serializable" }));
  } catch (error) { return ndaWriteError(error); }
}

function validateCidr(value: string): string {
  const [address, prefix, extra] = value.split("/");
  const version = address ? isIP(address) : 0;
  if (version === 0 || extra !== undefined) {
    throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "ip_cidr");
  }
  if (prefix !== undefined) {
    const bits = Number(prefix);
    const maxBits = version === 4 ? 32 : 128;
    if (!/^\d{1,3}$/.test(prefix) || !Number.isInteger(bits) || bits < 0 || bits > maxBits) {
      throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "ip_cidr");
    }
  }
  return value;
}

function validateDomain(value: string | null): void {
  if (value === null) return;
  if (value.length > 253 || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/i.test(value)) {
    throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "domain_name");
  }
}

export function parseIpAssetInput(value: unknown, partial = false): IpAssetInput {
  if (!isRecord(value)) throw new StakeholderDomainMutationError(400, "INVALID_BODY");
  validateKeys(
    value,
    partial
      ? ["ip_cidr", "domain_name", "label", "environment", "verified_at", "classification", "notes"]
      : ["ip_cidr", "domain_name", "label", "environment", "purpose", "verified_at", "classification", "notes"],
    partial,
  );
  if (!partial && (!("ip_cidr" in value) || !("label" in value))) {
    throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD");
  }
  const result: IpAssetInput = {};
  if ("ip_cidr" in value) result.ipCidr = validateCidr(readRequiredText(value.ip_cidr, "ip_cidr", 50));
  if ("domain_name" in value) {
    result.domainName = readText(value.domain_name, "domain_name", 253, true);
    validateDomain(result.domainName);
  }
  if ("label" in value) result.label = readRequiredText(value.label, "label", 160);
  if ("environment" in value) result.environment = readText(value.environment, "environment", 80, true);
  if ("purpose" in value) result.purpose = readText(value.purpose, "purpose", 500, true);
  if ("verified_at" in value) result.verifiedAt = readDate(value.verified_at, "verified_at");
  if ("classification" in value) result.classification = readText(value.classification, "classification", 80, true);
  if ("notes" in value) result.notes = readText(value.notes, "notes", 2000, true);
  return result;
}

function ipAssetAuditDetails(input: IpAssetInput) {
  return { changed_fields: Object.keys(input).sort() };
}

export async function createStakeholderIpAsset(
  stakeholderId: string,
  input: IpAssetInput,
  actorId: string,
  externalTransaction?: Prisma.TransactionClient,
): Promise<string> {
  const ipCidr = input.ipCidr;
  const label = input.label;
  if (!ipCidr || !label) throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD");
  try {
    return await withPrismaTransaction(externalTransaction, async (transaction) => {
      await assertStakeholderExists(transaction, stakeholderId);
      const asset = await transaction.stakeholderIpAsset.create({
        data: {
          stakeholderId,
          ipCidr,
          domainName: input.domainName ?? null,
          label,
          environment: input.environment ?? null,
          verifiedAt: input.verifiedAt ?? null,
          classification: input.classification ?? null,
          notes: input.notes ?? null,
        },
        select: { id: true },
      });
      const request = await transaction.stakeholderWhitelistRequest.create({
        data: { ipAssetId: asset.id, purpose: input.purpose ?? null },
        select: { id: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "stakeholder.ip_asset.created",
          entityType: "stakeholder_ip_asset",
          entityId: asset.id,
          message: "Stakeholder IP asset created; whitelist request is pending.",
          details: { ...ipAssetAuditDetails(input), whitelist_request_id: request.id },
        },
      });
      await transaction.stakeholderActivity.create({
        data: { stakeholderId, category: "ip_asset", description: "Aset IP ditambahkan dengan pengajuan whitelist tertunda." },
      });
      return asset.id;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new StakeholderDomainMutationError(409, "DUPLICATE_IP_ASSET", "ip_cidr");
    }
    throw error;
  }
}

export async function updateStakeholderIpAsset(
  stakeholderId: string,
  assetId: string,
  input: IpAssetInput,
  actorId: string,
): Promise<boolean> {
  try {
    return await prisma.$transaction(async (transaction) => {
      const existing = await transaction.stakeholderIpAsset.findFirst({
        where: { id: assetId, stakeholderId, stakeholder: { archivedAt: null } },
        select: { id: true },
      });
      if (!existing) return false;
      const data: Prisma.StakeholderIpAssetUncheckedUpdateInput = {};
      if (input.ipCidr !== undefined) data.ipCidr = input.ipCidr;
      if (input.domainName !== undefined) data.domainName = input.domainName;
      if (input.label !== undefined) data.label = input.label;
      if (input.environment !== undefined) data.environment = input.environment;
      if (input.verifiedAt !== undefined) data.verifiedAt = input.verifiedAt;
      if (input.classification !== undefined) data.classification = input.classification;
      if (input.notes !== undefined) data.notes = input.notes;
      await transaction.stakeholderIpAsset.update({ where: { id: assetId }, data });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "stakeholder.ip_asset.updated",
          entityType: "stakeholder_ip_asset",
          entityId: assetId,
          message: "Stakeholder IP asset updated.",
          details: ipAssetAuditDetails(input),
        },
      });
      await transaction.stakeholderActivity.create({
        data: { stakeholderId, category: "ip_asset", description: "Metadata aset IP diperbarui." },
      });
      return true;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new StakeholderDomainMutationError(409, "DUPLICATE_IP_ASSET", "ip_cidr");
    }
    throw error;
  }
}

export function parseCsirtInput(value: unknown, partial = false): CsirtInput {
  if (!isRecord(value)) throw new StakeholderDomainMutationError(400, "INVALID_BODY");
  validateKeys(value, [
    "team_name",
    "status",
    "contact_name",
    "contact_email",
    "website",
    "last_verified_at",
    "notes",
  ], partial);
  if (!partial && !("team_name" in value)) throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD");

  const result: CsirtInput = {};
  if ("team_name" in value) result.teamName = readRequiredText(value.team_name, "team_name", 160);
  if ("status" in value) {
    if (!["unverified", "verified", "formed", "not_formed", "verified_demo", "unverified_demo"].includes(String(value.status))) {
      throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "status");
    }
    result.status = value.status as NonNullable<CsirtInput["status"]>;
  }
  if ("contact_name" in value) result.contactName = readText(value.contact_name, "contact_name", 160, true);
  if ("contact_email" in value) {
    const email = readText(value.contact_email, "contact_email", 254, true);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "contact_email");
    }
    result.contactEmail = email;
  }
  if ("website" in value) {
    const website = readText(value.website, "website", 2048, true);
    if (website) {
      try {
        const url = new URL(website);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid URL protocol.");
      } catch {
        throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "website");
      }
    }
    result.website = website;
  }
  if ("last_verified_at" in value) result.lastVerifiedAt = readDate(value.last_verified_at, "last_verified_at");
  if ("notes" in value) result.notes = readText(value.notes, "notes", 2000, true);
  return result;
}

export async function saveStakeholderCsirt(
  stakeholderId: string,
  input: CsirtInput,
  actorId: string,
): Promise<boolean> {
  return prisma.$transaction(async (transaction) => {
    await assertStakeholderExists(transaction, stakeholderId);
    const existing = await transaction.stakeholderCsirt.findUnique({
      where: { stakeholderId },
      select: { id: true, isDemo: true },
    });
    if (!existing && !input.teamName) {
      throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD", "team_name");
    }
    if (input.status?.endsWith("_demo") && !existing?.isDemo) {
      throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "status");
    }

    const changedFields = Object.keys(input).sort();
    if (existing) {
      const data: Prisma.StakeholderCsirtUncheckedUpdateInput = {};
      if (input.teamName !== undefined) data.teamName = input.teamName;
      if (input.status !== undefined) data.status = input.status;
      if (input.contactName !== undefined) data.contactName = input.contactName;
      if (input.contactEmail !== undefined) data.contactEmail = input.contactEmail;
      if (input.website !== undefined) data.website = input.website;
      if (input.lastVerifiedAt !== undefined) data.lastVerifiedAt = input.lastVerifiedAt;
      if (input.notes !== undefined) data.notes = input.notes;
      await transaction.stakeholderCsirt.update({ where: { stakeholderId }, data });
    } else {
      const teamName = input.teamName;
      if (!teamName) throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD", "team_name");
      await transaction.stakeholderCsirt.create({
        data: {
          stakeholderId,
          teamName,
          status: input.status ?? "unverified",
          contactName: input.contactName ?? null,
          contactEmail: input.contactEmail ?? null,
          website: input.website ?? null,
          lastVerifiedAt: input.lastVerifiedAt ?? null,
          notes: input.notes ?? null,
        },
      });
    }

    await transaction.auditLog.create({
      data: {
        actorId,
        action: existing ? "stakeholder.csirt.updated" : "stakeholder.csirt.created",
        entityType: "stakeholder_csirt",
        entityId: stakeholderId,
        message: existing ? "Stakeholder CSIRT record updated." : "Stakeholder CSIRT record created.",
        details: { changed_fields: changedFields },
      },
    });
    await transaction.stakeholderActivity.create({
      data: {
        stakeholderId,
        category: "csirt",
        description: existing ? "Informasi CSIRT diperbarui." : "Informasi CSIRT ditambahkan.",
      },
    });
    return true;
  });
}
