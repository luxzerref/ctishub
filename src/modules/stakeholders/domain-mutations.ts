import { isIP } from "node:net";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { withPrismaTransaction } from "@/lib/with-prisma-transaction";

export class StakeholderDomainMutationError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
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
  validateKeys(value, ["nda_number", "signed_at", "effective_at", "expires_at", "owner_name", "document_reference", "classification", "notes"], partial);
  if (!partial && !("nda_number" in value)) throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD");
  const result: NdaInput = {};
  if ("nda_number" in value) result.ndaNumber = readRequiredText(value.nda_number, "nda_number", 120);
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
  return result;
}

function ndaAuditDetails(input: NdaInput) {
  return { changed_fields: Object.keys(input).sort() };
}

export async function createStakeholderNda(
  stakeholderId: string,
  input: NdaInput,
  actorId: string,
): Promise<string> {
  const ndaNumber = input.ndaNumber;
  if (!ndaNumber) throw new StakeholderDomainMutationError(400, "REQUIRED_FIELD");
  try {
    return await prisma.$transaction(async (transaction) => {
      await assertStakeholderExists(transaction, stakeholderId);
      const nda = await transaction.stakeholderNda.create({
        data: {
          stakeholderId,
          ndaNumber,
          signedAt: input.signedAt ?? null,
          effectiveAt: input.effectiveAt ?? null,
          expiresAt: input.expiresAt ?? null,
          ownerName: input.ownerName ?? null,
          documentReference: input.documentReference ?? null,
          classification: input.classification ?? null,
          notes: input.notes ?? null,
        },
        select: { id: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "stakeholder.nda.created",
          entityType: "stakeholder_nda",
          entityId: nda.id,
          message: "Stakeholder NDA metadata created.",
          details: ndaAuditDetails(input),
        },
      });
      await transaction.stakeholderActivity.create({
        data: { stakeholderId, category: "nda", description: "Metadata NDA ditambahkan." },
      });
      return nda.id;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new StakeholderDomainMutationError(409, "DUPLICATE_NDA_NUMBER", "nda_number");
    }
    throw error;
  }
}

export async function updateStakeholderNda(
  stakeholderId: string,
  ndaId: string,
  input: NdaInput,
  actorId: string,
): Promise<boolean> {
  try {
    return await prisma.$transaction(async (transaction) => {
      const existing = await transaction.stakeholderNda.findFirst({
        where: { id: ndaId, stakeholderId, stakeholder: { archivedAt: null } },
        select: { id: true, effectiveAt: true, expiresAt: true },
      });
      if (!existing) return false;
      if (input.ndaNumber !== undefined) {
        const duplicate = await transaction.stakeholderNda.findFirst({
          where: { stakeholderId, ndaNumber: input.ndaNumber, id: { not: ndaId } },
          select: { id: true },
        });
        if (duplicate) throw new StakeholderDomainMutationError(409, "DUPLICATE_NDA_NUMBER", "nda_number");
      }
      const effectiveAt = input.effectiveAt === undefined ? existing.effectiveAt : input.effectiveAt;
      const expiresAt = input.expiresAt === undefined ? existing.expiresAt : input.expiresAt;
      if (effectiveAt && expiresAt && expiresAt < effectiveAt) {
        throw new StakeholderDomainMutationError(400, "INVALID_DATE_ORDER", "expires_at");
      }
      const data: Prisma.StakeholderNdaUncheckedUpdateInput = {};
      if (input.ndaNumber !== undefined) data.ndaNumber = input.ndaNumber;
      if (input.signedAt !== undefined) data.signedAt = input.signedAt;
      if (input.effectiveAt !== undefined) data.effectiveAt = input.effectiveAt;
      if (input.expiresAt !== undefined) data.expiresAt = input.expiresAt;
      if (input.ownerName !== undefined) data.ownerName = input.ownerName;
      if (input.documentReference !== undefined) data.documentReference = input.documentReference;
      if (input.classification !== undefined) data.classification = input.classification;
      if (input.notes !== undefined) data.notes = input.notes;
      await transaction.stakeholderNda.update({ where: { id: ndaId }, data });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "stakeholder.nda.updated",
          entityType: "stakeholder_nda",
          entityId: ndaId,
          message: "Stakeholder NDA metadata updated.",
          details: ndaAuditDetails(input),
        },
      });
      await transaction.stakeholderActivity.create({
        data: { stakeholderId, category: "nda", description: "Metadata NDA diperbarui." },
      });
      return true;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new StakeholderDomainMutationError(409, "DUPLICATE_NDA_NUMBER", "nda_number");
    }
    throw error;
  }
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
