import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { ActivityMutationError, createActivity, parseActivityMutation, setActivityArchived, updateActivity } from "@/modules/activities/mutations";
import {
  assertIntegrationActor,
  type IntegrationMutationContext,
} from "@/modules/auth/integration-context";
import { StakeholderMutationError, createStakeholder, parseStakeholderMutation, setStakeholderArchived, updateStakeholder } from "@/modules/stakeholders/mutations";
import { VmAssetInputError, parseVmAssetMutation } from "@/modules/infrastructure/vm-assets/contract";
import { createVmAsset, setVmAssetArchived, updateVmAsset, VmAssetVersionConflictError } from "@/modules/infrastructure/vm-assets/mutations";
import {
  HermesGatewayError,
  assertHermesCallbackBindingVerified,
  assertHermesPermission,
  canonicalJson,
  permissionFor,
  sha256,
  type HermesRequestContext,
} from "@/modules/integrations/hermes/gateway";

const draftLifetimeMs = 5 * 60 * 1000;
const idempotencyLifetimeMs = 24 * 60 * 60 * 1000;
const validResourceOperations = ["create", "update", "archive", "restore"] as const;
type MutationOperation = (typeof validResourceOperations)[number];
type MutationResource = "stakeholder" | "activity" | "vm_asset";

type ParsedRequest = {
  resource: MutationResource;
  operation: MutationOperation;
  targetId: string | null;
  normalizedPayload: Record<string, unknown>;
  payloadHash: string;
  requestHash: string;
  permission: string;
};

function isMutationResource(value: string): value is MutationResource {
  return value === "stakeholder" || value === "activity" || value === "vm_asset";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new HermesGatewayError(400, "INVALID_FIELD");
  }
}

function normalizedStakeholderPayload(value: unknown, partial: boolean): Record<string, unknown> {
  if (
    isRecord(value) &&
    ["legal_name", "primary_contact", "email", "phone", "website", "notes", "pic_name"].some((key) => key in value)
  ) {
    throw new HermesGatewayError(503, "POLICY_BLOCKED");
  }
  const input = parseStakeholderMutation(value, partial);
  if (input.stakeholderType !== undefined && input.stakeholderType !== "organization") {
    throw new HermesGatewayError(503, "POLICY_BLOCKED");
  }
  const normalized: Record<string, unknown> = {};
  const fields: Array<[keyof typeof input, string]> = [
    ["code", "code"],
    ["name", "name"],
    ["legalName", "legal_name"],
    ["stakeholderType", "stakeholder_type"],
    ["sectorId", "sector_id"],
    ["primaryContact", "primary_contact"],
    ["email", "email"],
    ["phone", "phone"],
    ["website", "website"],
    ["status", "status"],
    ["notes", "notes"],
    ["picName", "pic_name"],
    ["submittedAt", "submitted_at"],
    ["implementedAt", "implemented_at"],
  ];
  for (const [property, key] of fields) {
    const item = input[property];
    if (item !== undefined) {
      normalized[key] = item instanceof Date ? item.toISOString().slice(0, 10) : item;
    }
  }
  return normalized;
}

function normalizedActivityPayload(value: unknown, partial: boolean): Record<string, unknown> {
  const input = parseActivityMutation(value, partial);
  const normalized: Record<string, unknown> = {};
  const fields: Array<[keyof typeof input, string]> = [
    ["title", "title"],
    ["activityType", "activity_type"],
    ["description", "description"],
    ["startsAt", "starts_at"],
    ["endsAt", "ends_at"],
    ["picName", "pic_name"],
    ["method", "method"],
    ["location", "location"],
    ["meetingUrl", "meeting_url"],
    ["status", "status"],
    ["resultNotes", "result_notes"],
    ["stakeholderIds", "stakeholder_ids"],
  ];
  for (const [property, key] of fields) {
    const item = input[property];
    if (item !== undefined) normalized[key] = item instanceof Date ? item.toISOString() : item;
  }
  return normalized;
}

function normalizedVmPayload(value: unknown, partial: boolean): Record<string, unknown> {
  if (
    isRecord(value) &&
    ["username", "ip_address", "hostname", "notes", "owner", "location"].some((key) => key in value)
  ) {
    throw new HermesGatewayError(503, "POLICY_BLOCKED");
  }
  const input = parseVmAssetMutation(value, partial);
  const normalized: Record<string, unknown> = {};
  const fields: Array<[keyof typeof input, string]> = [
    ["assetCode", "asset_code"],
    ["name", "name"],
    ["hostname", "hostname"],
    ["ipAddress", "ip_address"],
    ["operatingSystem", "operating_system"],
    ["hypervisor", "hypervisor"],
    ["environment", "environment"],
    ["vCPU", "v_cpu"],
    ["ramGB", "ram_gb"],
    ["storageGB", "storage_gb"],
    ["status", "status"],
    ["notes", "notes"],
    ["location", "location"],
    ["owner", "owner"],
  ];
  for (const [property, key] of fields) {
    const item = input[property];
    if (item !== undefined) normalized[key] = item;
  }
  return normalized;
}

function assertMutationPolicy(resource: MutationResource): void {
  const approvalVariable = {
    stakeholder: "HERMES_STAKEHOLDER_MUTATIONS_APPROVED",
    activity: "HERMES_ACTIVITY_MUTATIONS_APPROVED",
    vm_asset: "HERMES_VM_METADATA_MUTATIONS_APPROVED",
  }[resource];
  if (process.env[approvalVariable] !== "true") {
    throw new HermesGatewayError(503, "POLICY_BLOCKED");
  }
}

function parseMutationRequest(value: unknown): ParsedRequest {
  if (!isRecord(value)) throw new HermesGatewayError(400, "INVALID_BODY");
  assertOnlyKeys(value, ["resource", "operation", "target_id", "payload"]);
  const { resource, operation } = value;
  if (
    (resource !== "stakeholder" && resource !== "activity" && resource !== "vm_asset") ||
    typeof operation !== "string" ||
    !(validResourceOperations as readonly string[]).includes(operation)
  ) {
    throw new HermesGatewayError(400, "UNSUPPORTED_OPERATION");
  }
  const targetId = value.target_id === undefined || value.target_id === null ? null : value.target_id;
  if (targetId !== null && (typeof targetId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(targetId))) {
    throw new HermesGatewayError(400, "INVALID_FIELD");
  }
  if ((operation === "create" && targetId !== null) || (operation !== "create" && targetId === null)) {
    throw new HermesGatewayError(400, "INVALID_FIELD");
  }

  const mutationOperation = operation as MutationOperation;
  const permission = permissionFor(resource, mutationOperation);
  let normalizedPayload: Record<string, unknown>;
  if (mutationOperation === "archive" || mutationOperation === "restore") {
    const payload = value.payload ?? {};
    if (!isRecord(payload) || Object.keys(payload).length !== 0) {
      throw new HermesGatewayError(400, "INVALID_BODY");
    }
    normalizedPayload = {};
  } else if (resource === "stakeholder") {
    normalizedPayload = normalizedStakeholderPayload(value.payload, mutationOperation === "update");
  } else if (resource === "activity") {
    normalizedPayload = normalizedActivityPayload(value.payload, mutationOperation === "update");
  } else {
    normalizedPayload = normalizedVmPayload(value.payload, mutationOperation === "update");
  }

  const payloadHash = sha256(canonicalJson(normalizedPayload));
  return {
    resource,
    operation: mutationOperation,
    targetId,
    normalizedPayload,
    payloadHash,
    requestHash: sha256(canonicalJson({ resource, operation, target_id: targetId, payload_hash: payloadHash })),
    permission,
  };
}

function parseIdempotencyKey(value: string | null): string {
  if (!value || !/^[A-Za-z0-9._~-]{8,128}$/.test(value)) {
    throw new HermesGatewayError(400, "INVALID_FIELD");
  }
  return value;
}

function scopedIdempotencyKey(
  operation: "draft" | "confirmation" | "cancellation",
  actorId: string,
  key: string,
): string {
  return `${operation}:${actorId}:${key}`;
}

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    "code" in error &&
    error.code === "P2002"
  );
}

async function readTargetVersion(resource: MutationResource, operation: MutationOperation, targetId: string) {
  const row =
    resource === "stakeholder"
      ? await prisma.stakeholder.findUnique({
          where: { id: targetId },
          select: { id: true, version: true, archivedAt: true },
        })
      : resource === "activity"
        ? await prisma.ctisActivity.findUnique({
            where: { id: targetId },
            select: { id: true, version: true, archivedAt: true },
          })
        : await prisma.vmAsset.findUnique({
            where: { id: targetId },
            select: { id: true, version: true, archivedAt: true },
          });
  if (!row) throw new HermesGatewayError(404, "NOT_FOUND");
  if ((operation === "update" || operation === "archive") && row.archivedAt) {
    throw new HermesGatewayError(409, "CONFLICT");
  }
  if (operation === "restore" && !row.archivedAt) throw new HermesGatewayError(409, "CONFLICT");
  return row.version;
}

function callbackData(action: "confirm" | "cancel", draftId: string, nonce: string): string {
  const value = `ctis1:${action}:${draftId}:${nonce}`;
  if (Buffer.byteLength(value, "utf8") > 64) throw new Error("Telegram callback data limit exceeded.");
  return value;
}

function previewFor(draft: {
  id: string;
  resource: string;
  operation: string;
  targetId: string | null;
  targetVersion: number | null;
  normalizedPayload: Prisma.JsonValue;
  expiresAt: Date;
}) {
  return {
    draft_id: draft.id,
    resource: draft.resource,
    operation: draft.operation,
    target_id: draft.targetId,
    target_version: draft.targetVersion,
    normalized_payload: draft.normalizedPayload,
    expires_at: draft.expiresAt.toISOString(),
  };
}

async function refreshDraftCallback(context: HermesRequestContext, response: Record<string, unknown>) {
  const draftId = response.draft_id;
  if (typeof draftId !== "string") throw new HermesGatewayError(409, "CONFLICT");
  const nonce = randomBytes(16).toString("base64url");
  const draft = await prisma.integrationMutationDraft.updateMany({
    where: {
      id: draftId,
      clientId: context.client.id,
      userId: context.actor.id,
      identityLinkId: context.identityLinkId,
      telegramUserId: context.assertion.telegram_user_id,
      telegramChatId: context.assertion.chat_id,
      status: "PENDING",
      expiresAt: { gt: new Date() },
    },
    data: { nonceHash: sha256(nonce) },
  });
  if (draft.count !== 1) throw new HermesGatewayError(409, "DRAFT_CANCELLED");
  return {
    ...response,
    confirmation_callback_data: callbackData("confirm", draftId, nonce),
    cancellation_callback_data: callbackData("cancel", draftId, nonce),
  };
}

export async function createMutationDraft(
  context: HermesRequestContext,
  body: unknown,
  rawIdempotencyKey: string | null,
) {
  assertHermesCallbackBindingVerified();
  const request = parseMutationRequest(body);
  assertMutationPolicy(request.resource);
  if (!context.client.scopes.includes(request.permission) || !context.actor.permissions.has(request.permission)) {
    throw new HermesGatewayError(403, "FORBIDDEN");
  }
  const idempotencyKey = parseIdempotencyKey(rawIdempotencyKey);
  const storedIdempotencyKey = scopedIdempotencyKey("draft", context.actor.id, idempotencyKey);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + draftLifetimeMs);
  const idempotencyExpiresAt = new Date(now.getTime() + idempotencyLifetimeMs);
  const targetVersion =
    request.operation === "create" ? null : await readTargetVersion(request.resource, request.operation, request.targetId!);

  const existing = await prisma.integrationIdempotency.findUnique({
    where: {
      clientId_idempotencyKey: { clientId: context.client.id, idempotencyKey: storedIdempotencyKey },
    },
    select: { id: true, requestHash: true, state: true, response: true, expiresAt: true },
  });
  if (existing !== null) {
    if (existing.expiresAt > now) {
      if (existing.requestHash !== request.requestHash) {
        throw new HermesGatewayError(409, "IDEMPOTENCY_CONFLICT");
      }
      if (existing.state !== "COMPLETED" || !isRecord(existing.response)) {
        throw new HermesGatewayError(409, "CONFLICT");
      }
      return refreshDraftCallback(context, existing.response);
    }
  }
  const expiredIdempotencyId = existing?.id;

  const nonce = randomBytes(16).toString("base64url");
  try {
    return await prisma.$transaction(async (transaction) => {
      if (expiredIdempotencyId) {
        await transaction.integrationIdempotency.delete({ where: { id: expiredIdempotencyId } });
      }
      const record = await transaction.integrationMutationDraft.create({
        data: {
          clientId: context.client.id,
          userId: context.actor.id,
          identityLinkId: context.identityLinkId,
          resource: request.resource,
          operation: request.operation,
          targetId: request.targetId,
          targetVersion,
          normalizedPayload: JSON.parse(canonicalJson(request.normalizedPayload)) as Prisma.InputJsonValue,
          payloadHash: request.payloadHash,
          nonceHash: sha256(nonce),
          telegramUserId: context.assertion.telegram_user_id,
          telegramChatId: context.assertion.chat_id,
          expiresAt,
        },
        select: {
          id: true,
          resource: true,
          operation: true,
          targetId: true,
          targetVersion: true,
          normalizedPayload: true,
          expiresAt: true,
        },
      });
      const preview = previewFor(record);
      await transaction.integrationIdempotency.create({
        data: {
          clientId: context.client.id,
          userId: context.actor.id,
          idempotencyKey: storedIdempotencyKey,
          requestHash: request.requestHash,
          state: "COMPLETED",
          response: preview,
          expiresAt: idempotencyExpiresAt,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: context.actor.id,
          integrationClientId: context.client.id,
          integrationRequestId: context.requestId,
          source: "hermes",
          action: "hermes.mutation.draft_created",
          entityType: "integration_mutation_draft",
          entityId: record.id,
          details: { outcome: "succeeded", resource: request.resource, operation: request.operation },
        },
      });
      return {
        ...preview,
        confirmation_callback_data: callbackData("confirm", record.id, nonce),
        cancellation_callback_data: callbackData("cancel", record.id, nonce),
      };
    });
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      const raced = await prisma.integrationIdempotency.findUnique({
        where: {
          clientId_idempotencyKey: { clientId: context.client.id, idempotencyKey: storedIdempotencyKey },
        },
        select: { requestHash: true },
      });
      if (raced === null || raced.requestHash !== request.requestHash) {
        throw new HermesGatewayError(409, "IDEMPOTENCY_CONFLICT");
      }
      const response = await prisma.integrationIdempotency.findUnique({
        where: {
          clientId_idempotencyKey: { clientId: context.client.id, idempotencyKey: storedIdempotencyKey },
        },
        select: { response: true, state: true },
      });
      if (response !== null && response.state === "COMPLETED" && isRecord(response.response)) {
        return refreshDraftCallback(context, response.response);
      }
      throw new HermesGatewayError(409, "CONFLICT");
    }
    throw error;
  }
}

export async function getMutationDraft(context: HermesRequestContext, draftId: string) {
  const draft = await prisma.integrationMutationDraft.findFirst({
    where: {
      id: draftId,
      clientId: context.client.id,
      userId: context.actor.id,
      identityLinkId: context.identityLinkId,
      telegramUserId: context.assertion.telegram_user_id,
      telegramChatId: context.assertion.chat_id,
    },
    select: {
      id: true,
      resource: true,
      operation: true,
      targetId: true,
      targetVersion: true,
      normalizedPayload: true,
      status: true,
      expiresAt: true,
    },
  });
  if (!draft) throw new HermesGatewayError(404, "NOT_FOUND");
  assertHermesPermission(context, permissionFor(draft.resource, draft.operation));
  return previewFor(draft);
}

function parseCallbackData(value: string | undefined, action: "confirm" | "cancel", draftId: string) {
  if (!value) throw new HermesGatewayError(400, "INVALID_CONFIRMATION");
  const match = /^ctis1:(confirm|cancel):([A-Za-z0-9_-]{1,64}):([A-Za-z0-9_-]{20,24})$/.exec(value);
  if (!match || match[1] !== action || match[2] !== draftId) {
    throw new HermesGatewayError(400, "INVALID_CONFIRMATION");
  }
  return match[3];
}

async function findPendingDraft(context: HermesRequestContext, draftId: string) {
  if (context.assertion.event_type !== "callback_query") {
    throw new HermesGatewayError(400, "INVALID_CONFIRMATION");
  }
  const draft = await prisma.integrationMutationDraft.findFirst({
    where: {
      id: draftId,
      clientId: context.client.id,
      userId: context.actor.id,
      identityLinkId: context.identityLinkId,
      telegramUserId: context.assertion.telegram_user_id,
      telegramChatId: context.assertion.chat_id,
      status: "PENDING",
      expiresAt: { gt: new Date() },
    },
  });
  if (!draft) throw new HermesGatewayError(409, "DRAFT_EXPIRED");
  return draft;
}

async function findConfirmationDraft(
  transaction: Prisma.TransactionClient,
  context: HermesRequestContext,
  draftId: string,
) {
  const draft = await transaction.integrationMutationDraft.findFirst({
    where: {
      id: draftId,
      clientId: context.client.id,
      userId: context.actor.id,
      identityLinkId: context.identityLinkId,
      telegramUserId: context.assertion.telegram_user_id,
      telegramChatId: context.assertion.chat_id,
    },
  });
  if (!draft) throw new HermesGatewayError(404, "NOT_FOUND");
  return draft;
}

export async function cancelMutationDraft(
  context: HermesRequestContext,
  draftId: string,
  rawIdempotencyKey: string | null,
) {
  assertHermesCallbackBindingVerified();
  const idempotencyKey = scopedIdempotencyKey(
    "cancellation",
    context.actor.id,
    parseIdempotencyKey(rawIdempotencyKey),
  );
  if (context.assertion.event_type !== "callback_query") {
    throw new HermesGatewayError(400, "INVALID_CONFIRMATION");
  }
  const nonce = parseCallbackData(context.assertion.callback_data, "cancel", draftId);
  const requestHash = sha256(canonicalJson({ draft_id: draftId, callback_data: context.assertion.callback_data }));
  const now = new Date();
  const prior = await prisma.integrationIdempotency.findUnique({
    where: { clientId_idempotencyKey: { clientId: context.client.id, idempotencyKey } },
    select: { requestHash: true, state: true, response: true, expiresAt: true },
  });
  if (prior !== null && prior.expiresAt > now) {
    if (prior.requestHash !== requestHash) throw new HermesGatewayError(409, "IDEMPOTENCY_CONFLICT");
    if (prior.state === "COMPLETED" && isRecord(prior.response)) return prior.response;
    throw new HermesGatewayError(409, "CONFLICT");
  }

  const draft = await findPendingDraft(context, draftId);
  const nonceHash = sha256(nonce);
  if (nonceHash !== draft.nonceHash) throw new HermesGatewayError(400, "INVALID_CONFIRMATION");
  try {
    return await prisma.$transaction(async (transaction) => {
      const oldIdempotency = await transaction.integrationIdempotency.findUnique({
        where: { clientId_idempotencyKey: { clientId: context.client.id, idempotencyKey } },
        select: { id: true, expiresAt: true },
      });
      if (oldIdempotency && oldIdempotency.expiresAt <= now) {
        await transaction.integrationIdempotency.delete({ where: { id: oldIdempotency.id } });
      }
      const idempotency = await transaction.integrationIdempotency.create({
        data: {
          clientId: context.client.id,
          userId: context.actor.id,
          idempotencyKey,
          requestHash,
          state: "IN_PROGRESS",
          expiresAt: new Date(now.getTime() + idempotencyLifetimeMs),
        },
        select: { id: true },
      });
      const changed = await transaction.integrationMutationDraft.updateMany({
        where: {
          id: draft.id,
          clientId: context.client.id,
          userId: context.actor.id,
          identityLinkId: context.identityLinkId,
          telegramUserId: context.assertion.telegram_user_id,
          telegramChatId: context.assertion.chat_id,
          status: "PENDING",
          nonceHash,
          expiresAt: { gt: now },
        },
        data: { status: "CANCELLED", cancelledAt: now },
      });
      if (changed.count !== 1) throw new HermesGatewayError(409, "DRAFT_CANCELLED");
      const response = { id: draft.id, status: "CANCELLED" };
      await transaction.integrationIdempotency.update({
        where: { id: idempotency.id },
        data: { state: "COMPLETED", response },
      });
      await transaction.auditLog.create({
        data: {
          actorId: context.actor.id,
          integrationClientId: context.client.id,
          integrationRequestId: context.requestId,
          source: "hermes",
          action: "hermes.mutation.draft_cancelled",
          entityType: "integration_mutation_draft",
          entityId: draft.id,
          details: { outcome: "succeeded" },
        },
      });
      return response;
    });
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      const raced = await prisma.integrationIdempotency.findUnique({
        where: { clientId_idempotencyKey: { clientId: context.client.id, idempotencyKey } },
        select: { requestHash: true, state: true, response: true },
      });
      if (raced === null || raced.requestHash !== requestHash) {
        throw new HermesGatewayError(409, "IDEMPOTENCY_CONFLICT");
      }
      if (raced.state === "COMPLETED" && isRecord(raced.response)) return raced.response;
      throw new HermesGatewayError(409, "CONFLICT");
    }
    throw error;
  }
}

async function executeMutation(
  context: HermesRequestContext,
  draft: Awaited<ReturnType<typeof findConfirmationDraft>>,
  transaction: Prisma.TransactionClient,
) {
  const permission = permissionFor(draft.resource, draft.operation);
  if (!context.client.scopes.includes(permission) || !context.actor.permissions.has(permission)) {
    throw new HermesGatewayError(403, "FORBIDDEN");
  }
  const integrationContext: IntegrationMutationContext = {
    requiredPermission: permission,
    clientId: context.client.id,
    identityLinkId: context.identityLinkId,
    requestId: context.requestId,
    ...(draft.targetVersion !== null ? { expectedVersion: draft.targetVersion } : {}),
  };
  const payload = draft.normalizedPayload as Record<string, unknown>;
  try {
    if (draft.resource === "stakeholder") {
      if (draft.operation === "create") {
        return await createStakeholder(
          parseStakeholderMutation(payload),
          context.actor.id,
          integrationContext,
          transaction,
        );
      }
      if (draft.operation === "update") {
        const updated = await updateStakeholder(
          draft.targetId!,
          parseStakeholderMutation(payload, true),
          context.actor.id,
          integrationContext,
          transaction,
        );
        if (!updated) throw new HermesGatewayError(404, "NOT_FOUND");
        return draft.targetId!;
      }
      const changed = await setStakeholderArchived(
        draft.targetId!,
        draft.operation === "archive",
        context.actor.id,
        integrationContext,
        transaction,
      );
      if (!changed) throw new HermesGatewayError(404, "NOT_FOUND");
      return draft.targetId!;
    }
    if (draft.resource === "activity") {
      if (draft.operation === "create") {
        return await createActivity(
          parseActivityMutation(payload),
          context.actor.id,
          integrationContext,
          transaction,
        );
      }
      if (draft.operation === "update") {
        const updated = await updateActivity(
          draft.targetId!,
          parseActivityMutation(payload, true),
          context.actor.id,
          integrationContext,
          transaction,
        );
        if (!updated) throw new HermesGatewayError(404, "NOT_FOUND");
        return draft.targetId!;
      }
      const changed = await setActivityArchived(
        draft.targetId!,
        draft.operation === "archive",
        context.actor.id,
        integrationContext,
        transaction,
      );
      if (!changed) throw new HermesGatewayError(404, "NOT_FOUND");
      return draft.targetId!;
    }
    if (draft.operation === "create") {
      return await createVmAsset(
        parseVmAssetMutation(payload),
        context.actor.id,
        integrationContext,
        transaction,
      );
    }
    if (draft.operation === "update") {
      const updated = await updateVmAsset(
        draft.targetId!,
        parseVmAssetMutation(payload, true),
        context.actor.id,
        integrationContext,
        transaction,
      );
      if (!updated) throw new HermesGatewayError(404, "NOT_FOUND");
      return draft.targetId!;
    }
    const changed = await setVmAssetArchived(
      draft.targetId!,
      draft.operation === "archive",
      context.actor.id,
      integrationContext,
      transaction,
    );
    if (!changed) throw new HermesGatewayError(404, "NOT_FOUND");
    return draft.targetId!;
  } catch (error) {
    if (
      error instanceof StakeholderMutationError ||
      error instanceof ActivityMutationError
    ) {
      throw new HermesGatewayError(error.status === 409 ? 409 : 400, error.code);
    }
    if (error instanceof VmAssetInputError) throw new HermesGatewayError(400, error.code);
    if (error instanceof VmAssetVersionConflictError) throw new HermesGatewayError(409, "VERSION_CONFLICT");
    if (error instanceof HermesGatewayError) throw error;
    throw error;
  }
}

export async function confirmMutationDraft(
  context: HermesRequestContext,
  draftId: string,
  rawIdempotencyKey: string | null,
) {
  assertHermesCallbackBindingVerified();
  if (context.assertion.event_type !== "callback_query") {
    throw new HermesGatewayError(400, "INVALID_CONFIRMATION");
  }
  const idempotencyKey = scopedIdempotencyKey(
    "confirmation",
    context.actor.id,
    parseIdempotencyKey(rawIdempotencyKey),
  );
  const nonce = parseCallbackData(context.assertion.callback_data, "confirm", draftId);
  const requestHash = sha256(canonicalJson({ draft_id: draftId, callback_data: context.assertion.callback_data }));
  try {
    return await prisma.$transaction(async (transaction) => {
      const draft = await findConfirmationDraft(transaction, context, draftId);
      if (!isMutationResource(draft.resource)) {
        throw new HermesGatewayError(400, "UNSUPPORTED_OPERATION");
      }
      const permission = permissionFor(draft.resource, draft.operation);
      assertHermesPermission(context, permission);
      assertMutationPolicy(draft.resource);
      const integrationContext: IntegrationMutationContext = {
        requiredPermission: permission,
        clientId: context.client.id,
        identityLinkId: context.identityLinkId,
        requestId: context.requestId,
      };
      await assertIntegrationActor(transaction, context.actor.id, integrationContext);

      const now = new Date();
      const prior = await transaction.integrationIdempotency.findUnique({
        where: { clientId_idempotencyKey: { clientId: context.client.id, idempotencyKey } },
        select: { id: true, requestHash: true, state: true, response: true, expiresAt: true },
      });
      if (prior && prior.expiresAt > now) {
        if (prior.requestHash !== requestHash) {
          throw new HermesGatewayError(409, "IDEMPOTENCY_CONFLICT");
        }
        if (prior.state === "COMPLETED" && isRecord(prior.response) && draft.status === "CONFIRMED") {
          return prior.response;
        }
        throw new HermesGatewayError(409, "CONFLICT");
      }
      if (prior) await transaction.integrationIdempotency.delete({ where: { id: prior.id } });
      if (draft.expiresAt <= now) throw new HermesGatewayError(409, "DRAFT_EXPIRED");
      if (draft.status !== "PENDING") throw new HermesGatewayError(409, "DRAFT_CANCELLED");

      const nonceHash = sha256(nonce);
      if (nonceHash !== draft.nonceHash) throw new HermesGatewayError(400, "INVALID_CONFIRMATION");
      const idempotency = await transaction.integrationIdempotency.create({
        data: {
          clientId: context.client.id,
          userId: context.actor.id,
          idempotencyKey,
          requestHash,
          state: "IN_PROGRESS",
          expiresAt: new Date(now.getTime() + idempotencyLifetimeMs),
        },
        select: { id: true },
      });
      const claimed = await transaction.integrationMutationDraft.updateMany({
        where: {
          id: draft.id,
          clientId: context.client.id,
          userId: context.actor.id,
          identityLinkId: context.identityLinkId,
          telegramUserId: context.assertion.telegram_user_id,
          telegramChatId: context.assertion.chat_id,
          status: "PENDING",
          nonceHash,
          expiresAt: { gt: now },
        },
        data: { status: "CONFIRMING" },
      });
      if (claimed.count !== 1) throw new HermesGatewayError(409, "DRAFT_CANCELLED");

      const entityId = await executeMutation(context, draft, transaction);
      const response = { draft_id: draft.id, entity_id: entityId, status: "CONFIRMED" };
      const finalized = await transaction.integrationMutationDraft.updateMany({
        where: {
          id: draft.id,
          clientId: context.client.id,
          userId: context.actor.id,
          status: "CONFIRMING",
          nonceHash,
        },
        data: { status: "CONFIRMED", confirmedAt: new Date(), resultEntityId: entityId },
      });
      if (finalized.count !== 1) throw new HermesGatewayError(409, "CONFLICT");
      await transaction.integrationIdempotency.update({
        where: { id: idempotency.id },
        data: { state: "COMPLETED", response },
      });
      await transaction.auditLog.create({
        data: {
          actorId: context.actor.id,
          integrationClientId: context.client.id,
          integrationRequestId: context.requestId,
          source: "hermes",
          action: "hermes.mutation.confirmed",
          entityType: draft.resource,
          entityId,
          details: { outcome: "succeeded", operation: draft.operation, draft_id: draft.id },
        },
      });
      return response;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      const replay = await prisma.$transaction(async (transaction) => {
        const draft = await findConfirmationDraft(transaction, context, draftId);
        if (!isMutationResource(draft.resource)) {
          throw new HermesGatewayError(400, "UNSUPPORTED_OPERATION");
        }
        const permission = permissionFor(draft.resource, draft.operation);
        assertHermesPermission(context, permission);
        await assertIntegrationActor(transaction, context.actor.id, {
          requiredPermission: permission,
          clientId: context.client.id,
          identityLinkId: context.identityLinkId,
          requestId: context.requestId,
        });
        const prior = await transaction.integrationIdempotency.findUnique({
          where: { clientId_idempotencyKey: { clientId: context.client.id, idempotencyKey } },
          select: { requestHash: true, state: true, response: true, expiresAt: true },
        });
        if (!prior || prior.expiresAt <= new Date()) return null;
        if (prior.requestHash !== requestHash) {
          throw new HermesGatewayError(409, "IDEMPOTENCY_CONFLICT");
        }
        if (prior.state === "COMPLETED" && isRecord(prior.response) && draft.status === "CONFIRMED") {
          return prior.response;
        }
        throw new HermesGatewayError(409, "CONFLICT");
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      if (replay !== null) return replay;
    }
    throw error;
  }
}
