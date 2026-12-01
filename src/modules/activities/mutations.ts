import { Prisma } from "@prisma/client";

import { withPrismaTransaction } from "@/lib/with-prisma-transaction";
import { referenceCodeIsSelectable } from "@/modules/admin/reference-options";
import { assertUserPermission } from "@/modules/auth/authorization";
import {
  assertIntegrationActor,
  integrationAuditMetadata,
  type IntegrationMutationContext,
} from "@/modules/auth/integration-context";
import {
  activityMethods,
  activityStatuses,
  type ActivityMethod,
  type ActivityStatus,
  type ActivityType,
} from "@/modules/activities/contract";

export class ActivityMutationError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    readonly code: string,
    readonly field?: string,
  ) {
    super(code);
  }
}

export type ActivityMutationInput = {
  title?: string;
  activityType?: ActivityType;
  description?: string | null;
  startsAt?: Date;
  endsAt?: Date | null;
  picName?: string | null;
  method?: ActivityMethod | null;
  location?: string | null;
  meetingUrl?: string | null;
  status?: ActivityStatus;
  resultNotes?: string | null;
  stakeholderIds?: string[];
};

const allowedFields = new Set([
  "title",
  "activity_type",
  "description",
  "starts_at",
  "ends_at",
  "pic_name",
  "method",
  "location",
  "meeting_url",
  "status",
  "result_notes",
  "stakeholder_ids",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, field: string, maximum: number, nullable = false): string | null {
  if (value === null && nullable) return null;
  if (typeof value !== "string") throw new ActivityMutationError(400, "INVALID_FIELD", field);
  const normalized = value.trim();
  if (!normalized && nullable) return null;
  if (!normalized || normalized.length > maximum) throw new ActivityMutationError(400, "INVALID_FIELD", field);
  return normalized;
}

function readDateTime(value: unknown, field: string): Date {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
  ) {
    throw new ActivityMutationError(400, "INVALID_FIELD", field);
  }
  const parsed = new Date(value);
  const [timestamp, fraction = ""] = value.slice(0, -1).split(".");
  const normalized = `${timestamp}.${fraction.padEnd(3, "0")}Z`;
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== normalized) {
    throw new ActivityMutationError(400, "INVALID_FIELD", field);
  }
  return parsed;
}

function readEnum<T extends readonly string[]>(value: unknown, field: string, values: T): T[number] {
  if (typeof value !== "string" || !values.includes(value)) {
    throw new ActivityMutationError(400, "INVALID_FIELD", field);
  }
  return value;
}

function readStakeholderIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 100) {
    throw new ActivityMutationError(400, "INVALID_FIELD", "stakeholder_ids");
  }
  const ids = value.map((id) => {
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      throw new ActivityMutationError(400, "INVALID_FIELD", "stakeholder_ids");
    }
    return id;
  });
  return [...new Set(ids)];
}

export function parseActivityMutation(value: unknown, partial = false): ActivityMutationInput {
  if (!isRecord(value)) throw new ActivityMutationError(400, "INVALID_BODY");
  for (const key of Object.keys(value)) {
    if (!allowedFields.has(key)) throw new ActivityMutationError(400, "INVALID_FIELD", key);
  }
  const required = ["title", "activity_type", "starts_at", "status"];
  if (!partial && required.some((field) => !(field in value))) {
    throw new ActivityMutationError(400, "REQUIRED_FIELD");
  }
  if (partial && Object.keys(value).length === 0) {
    throw new ActivityMutationError(400, "EMPTY_UPDATE");
  }

  const input: ActivityMutationInput = {};
  if ("title" in value) input.title = readText(value.title, "title", 200) ?? undefined;
  if ("activity_type" in value) {
    const candidate = readText(value.activity_type, "activity_type", 64);
    if (!candidate || !/^[A-Z][A-Z0-9_]{1,63}$/.test(candidate)) {
      throw new ActivityMutationError(400, "INVALID_FIELD", "activity_type");
    }
    input.activityType = candidate;
  }
  if ("description" in value) input.description = readText(value.description, "description", 8000, true);
  if ("starts_at" in value) input.startsAt = readDateTime(value.starts_at, "starts_at");
  if ("ends_at" in value) input.endsAt = value.ends_at === null || value.ends_at === "" ? null : readDateTime(value.ends_at, "ends_at");
  if ("pic_name" in value) input.picName = readText(value.pic_name, "pic_name", 160, true);
  if ("method" in value) input.method = value.method === null || value.method === "" ? null : readEnum(value.method, "method", activityMethods);
  if ("location" in value) input.location = readText(value.location, "location", 300, true);
  if ("meeting_url" in value) {
    const meetingUrl = readText(value.meeting_url, "meeting_url", 2048, true);
    if (meetingUrl) {
      try {
        const parsed = new URL(meetingUrl);
        if (
          (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
          parsed.username ||
          parsed.password
        ) {
          throw new Error("Unsupported URL.");
        }
      } catch {
        throw new ActivityMutationError(400, "INVALID_FIELD", "meeting_url");
      }
    }
    input.meetingUrl = meetingUrl;
  }
  if ("status" in value) input.status = readEnum(value.status, "status", activityStatuses) as ActivityStatus;
  if ("result_notes" in value) input.resultNotes = readText(value.result_notes, "result_notes", 8000, true);
  if ("stakeholder_ids" in value) input.stakeholderIds = readStakeholderIds(value.stakeholder_ids);
  return input;
}

function ensureDateOrder(startsAt: Date, endsAt: Date | null | undefined): void {
  if (endsAt && endsAt <= startsAt) {
    throw new ActivityMutationError(400, "INVALID_DATE_ORDER", "ends_at");
  }
}

async function assertStakeholdersExist(
  transaction: Prisma.TransactionClient,
  stakeholderIds: string[],
): Promise<void> {
  if (stakeholderIds.length === 0) return;
  const stakeholders = await transaction.stakeholder.findMany({
    where: { id: { in: stakeholderIds }, archivedAt: null },
    select: { id: true },
  });
  if (stakeholders.length !== stakeholderIds.length) {
    throw new ActivityMutationError(400, "INVALID_STAKEHOLDER", "stakeholder_ids");
  }
}

function auditDetails(input: ActivityMutationInput) {
  return { changed_fields: Object.keys(input).sort() };
}

export async function createActivity(
  input: ActivityMutationInput,
  actorId: string,
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
  importCode?: string,
): Promise<string> {
  const { title, activityType, startsAt, endsAt, picName, method, status } = input;
  if (!title || !activityType || !startsAt || !status) {
    throw new ActivityMutationError(400, "REQUIRED_FIELD");
  }
  ensureDateOrder(startsAt, endsAt);

  return withPrismaTransaction(transaction, async (transaction) => {
    if (integration) {
      await assertIntegrationActor(transaction, actorId, integration);
      if (input.stakeholderIds?.length) {
        await assertUserPermission(transaction, actorId, "stakeholders:read");
      }
    }
    if (!await referenceCodeIsSelectable(transaction, "activity_type", activityType)) {
      throw new ActivityMutationError(400, "INVALID_FIELD", "activity_type");
    }
    await assertStakeholdersExist(transaction, input.stakeholderIds ?? []);
    const activity = await transaction.ctisActivity.create({
      data: {
        ...(importCode ? { importCode } : {}),
        title,
        activityType,
        description: input.description ?? null,
        startsAt,
        endsAt: endsAt ?? null,
        picName: picName ?? null,
        method: method ?? null,
        location: input.location ?? null,
        meetingUrl: input.meetingUrl ?? null,
        status,
        resultNotes: input.resultNotes ?? null,
      },
      select: { id: true },
    });
    if (input.stakeholderIds?.length) {
      await transaction.ctisActivityStakeholder.createMany({
        data: input.stakeholderIds.map((stakeholderId) => ({
          activityId: activity.id,
          stakeholderId,
        })),
      });
    }
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "activity.created",
        entityType: "ctis_activity",
        entityId: activity.id,
        ...integrationAuditMetadata(integration),
        message: "Activity record created.",
        details: auditDetails(input),
      },
    });
    return activity.id;
  });
}

export async function updateActivity(
  id: string,
  input: ActivityMutationInput,
  actorId: string,
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
): Promise<boolean> {
  return withPrismaTransaction(transaction, async (transaction) => {
    if (integration) {
      await assertIntegrationActor(transaction, actorId, integration);
      if (input.stakeholderIds?.length) {
        await assertUserPermission(transaction, actorId, "stakeholders:read");
      }
    }
    const existing = await transaction.ctisActivity.findFirst({
      where: { id, archivedAt: null },
    });
    if (!existing) return false;
    if (integration?.expectedVersion !== undefined && existing.version !== integration.expectedVersion) {
      throw new ActivityMutationError(409, "VERSION_CONFLICT");
    }

    if (input.activityType !== undefined &&
        !await referenceCodeIsSelectable(transaction, "activity_type", input.activityType, existing.activityType)) {
      throw new ActivityMutationError(400, "INVALID_FIELD", "activity_type");
    }
    const startsAt = input.startsAt ?? existing.startsAt;
    const endsAt = input.endsAt === undefined ? existing.endsAt : input.endsAt;
    ensureDateOrder(startsAt, endsAt);
    if (input.stakeholderIds !== undefined) {
      await assertStakeholdersExist(transaction, input.stakeholderIds);
    }

    const data: Prisma.CtisActivityUncheckedUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.activityType !== undefined) data.activityType = input.activityType;
    if (input.description !== undefined) data.description = input.description;
    if (input.startsAt !== undefined) data.startsAt = input.startsAt;
    if (input.endsAt !== undefined) data.endsAt = input.endsAt;
    if (input.picName !== undefined) data.picName = input.picName;
    if (input.method !== undefined) data.method = input.method;
    if (input.location !== undefined) data.location = input.location;
    if (input.meetingUrl !== undefined) data.meetingUrl = input.meetingUrl;
    if (input.status !== undefined) data.status = input.status;
    if (input.resultNotes !== undefined) data.resultNotes = input.resultNotes;

    const updated = await transaction.ctisActivity.updateMany({
      where: {
        id,
        archivedAt: null,
        ...(input.activityType !== undefined ? { activityType: existing.activityType } : {}),
        ...(integration?.expectedVersion !== undefined ? { version: integration.expectedVersion } : {}),
      },
      data: { ...data, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new ActivityMutationError(409, "VERSION_CONFLICT");
    if (input.stakeholderIds !== undefined) {
      await transaction.ctisActivityStakeholder.deleteMany({ where: { activityId: id } });
      if (input.stakeholderIds.length > 0) {
        await transaction.ctisActivityStakeholder.createMany({
          data: input.stakeholderIds.map((stakeholderId) => ({ activityId: id, stakeholderId })),
        });
      }
    }
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "activity.updated",
        entityType: "ctis_activity",
        entityId: id,
        ...integrationAuditMetadata(integration),
        message: "Activity record updated.",
        details: auditDetails(input),
      },
    });
    return true;
  });
}

export async function setActivityArchived(
  id: string,
  archived: boolean,
  actorId: string,
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
): Promise<boolean> {
  return withPrismaTransaction(transaction, async (transaction) => {
    if (integration) await assertIntegrationActor(transaction, actorId, integration);
    const existing = await transaction.ctisActivity.findUnique({
      where: { id },
      select: { id: true, archivedAt: true, version: true },
    });
    if (!existing) return false;
    if (integration?.expectedVersion !== undefined && existing.version !== integration.expectedVersion) {
      throw new ActivityMutationError(409, "VERSION_CONFLICT");
    }
    if (Boolean(existing.archivedAt) === archived) return true;

    const updated = await transaction.ctisActivity.updateMany({
      where: {
        id,
        ...(integration?.expectedVersion !== undefined ? { version: integration.expectedVersion } : {}),
      },
      data: { archivedAt: archived ? new Date() : null, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new ActivityMutationError(409, "VERSION_CONFLICT");
    await transaction.auditLog.create({
      data: {
        actorId,
        action: archived ? "activity.archived" : "activity.restored",
        entityType: "ctis_activity",
        entityId: id,
        ...integrationAuditMetadata(integration),
        message: archived ? "Activity record archived." : "Activity record restored.",
      },
    });
    return true;
  });
}
