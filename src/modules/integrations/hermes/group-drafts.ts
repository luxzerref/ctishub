/** Separate, actor-bound, version-checked group mutation drafts.
 * This intentionally does NOT unlock the legacy /mutation-drafts endpoints.
 */
import { randomBytes, createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { HermesGatewayError } from '@/modules/integrations/hermes/gateway';
import { parseGroupMutation, type GroupMutation, type GroupResource } from './group-mutation-contract';
import { activityTypes, activityMethods, activityStatuses } from '@/modules/activities/contract';
import { stakeholderStatuses } from '@/modules/stakeholders/contract';

export type GroupIdentity = {
  client: { id: string; clientId: string };
  actor: { telegramUserId: string; telegramChatId: string; requestId: string };
  requestId: string;
  assertion: { update_id: string };
};
const HASH = (value: string) => createHash('sha256').update(value).digest('hex');
const DRAFT_ID = /^[a-z0-9]{20,40}$/;
const NONCE = /^[A-Za-z0-9_-]{12}$/;
const MSG_ID = /^[1-9]\d{0,18}$/;
const TTL_MS = 3 * 60 * 1000;
const fail = (status: 400 | 403 | 404 | 409 | 503, code: string): never => {
  throw new HermesGatewayError(status, code);
};

export function requireGroupMutationApproval(): void {
  if (process.env.HERMES_GROUP_AUTH_ENABLED !== 'true' ||
      process.env.HERMES_GROUP_CRUD_ENABLED !== 'true' ||
      process.env.HERMES_GROUP_MUTATION_APPROVED !== 'true') {
    fail(503, 'POLICY_BLOCKED');
  }
}

async function targetVersion(resource: GroupResource, targetId: string, operation: string): Promise<number> {
  const where = { id: targetId };
  const row = resource === 'stakeholder'
    ? await prisma.stakeholder.findUnique({ where, select: { version: true, archivedAt: true } })
    : resource === 'activity'
      ? await prisma.ctisActivity.findUnique({ where, select: { version: true, archivedAt: true } })
      : await prisma.vmAsset.findUnique({ where, select: { version: true, archivedAt: true } });
  if (!row) return fail(404, 'NOT_FOUND');
  if ((operation === 'restore') !== Boolean(row.archivedAt)) return fail(409, 'CONFLICT');
  return row.version;
}

export async function createGroupDraft(identity: GroupIdentity, input: unknown) {
  requireGroupMutationApproval();
  const parsed = parseGroupMutation(input);
  const expectedVersion = parsed.targetId ? await targetVersion(parsed.resource, parsed.targetId, parsed.operation) : null;
  const pending = await prisma.groupMutationDraft.count({
    where: { clientId: identity.client.id, telegramUserId: identity.actor.telegramUserId,
      telegramChatId: identity.actor.telegramChatId, status: 'PENDING', expiresAt: { gt: new Date() } },
  });
  if (pending >= 3) return fail(409, 'CONFLICT');
  const nonce = randomBytes(9).toString('base64url');
  const draft = await prisma.groupMutationDraft.create({
    data: {
      clientId: identity.client.id,
      telegramUserId: identity.actor.telegramUserId,
      telegramChatId: identity.actor.telegramChatId,
      originUpdateId: identity.assertion.update_id,
      resource: parsed.resource,
      operation: parsed.operation,
      targetId: parsed.targetId,
      targetVersion: expectedVersion,
      payload: parsed.payload,
      nonceHash: HASH(nonce),
      expiresAt: new Date(Date.now() + TTL_MS),
    },
    select: { id: true, expiresAt: true },
  });
  return {
    draft_id: draft.id,
    nonce,
    expires_at: draft.expiresAt.toISOString(),
    preview: {
      resource: parsed.resource,
      operation: parsed.operation,
      target_id: parsed.targetId,
      target_version: expectedVersion,
      // Public metadata only: the allowlist already removed sensitive fields.
      payload: parsed.payload,
    },
  };
}

function requiredActorFilter(identity: GroupIdentity) {
  return {
    clientId: identity.client.id,
    telegramChatId: identity.actor.telegramChatId,
    telegramUserId: identity.actor.telegramUserId,
  };
}

export async function bindGroupDraft(identity: GroupIdentity, draftId: string, eventType: string, data: unknown) {
  requireGroupMutationApproval();
  if (eventType !== 'message' || !DRAFT_ID.test(draftId) ||
      !data || typeof data !== 'object' || Array.isArray(data)) return fail(400, 'INVALID_CONFIRMATION');
  const keys = Object.keys(data);
  const value = (data as Record<string, unknown>).preview_message_id;
  if (keys.length !== 1 || typeof value !== 'string' || !MSG_ID.test(value)) return fail(400, 'INVALID_CONFIRMATION');
  const changed = await prisma.groupMutationDraft.updateMany({
    where: {
      id: draftId, ...requiredActorFilter(identity),
      status: 'PENDING', previewMessageId: null,
      expiresAt: { gt: new Date() },
    },
    data: { previewMessageId: value },
  });
  if (changed.count !== 1) return fail(409, 'INVALID_CONFIRMATION');
  return { bound: true };
}

// Concurrency and mutation execution happen inside one database transaction.
async function execute(tx: Prisma.TransactionClient, draft: {
  resource: string; operation: string; targetId: string | null;
  targetVersion: number | null; payload: Prisma.JsonValue;
}): Promise<string> {
  const p = draft.payload as Record<string, string>;
  const op = draft.operation;
  const id = draft.targetId;
  const v = draft.targetVersion;
  if (draft.resource === 'stakeholder') {
    if (op === 'create') {
      const row = await tx.stakeholder.create({ data: { code: p.code, name: p.name, status: p.status, stakeholderType: 'organization' }, select: { id: true } });
      return row.id;
    }
    if (!id || v === null) return fail(409, 'VERSION_CONFLICT');
    const changed = await tx.stakeholder.updateMany({
      where: { id, version: v, archivedAt: op === 'restore' ? { not: null } : null },
      data: {
        ...(op === 'update' ? { ...(p.code ? { code: p.code } : {}), ...(p.name ? { name: p.name } : {}), ...(p.status ? { status: p.status } : {}) } :
          { archivedAt: op === 'archive' ? new Date() : null }),
        version: { increment: 1 },
      },
    });
    if (changed.count !== 1) return fail(409, 'VERSION_CONFLICT');
    return id;
  }
  if (draft.resource === 'activity') {
    if (op === 'create') {
      const row = await tx.ctisActivity.create({
        data: {
          title: p.title, activityType: p.activity_type as (typeof activityTypes)[number],
          startsAt: new Date(p.starts_at), endsAt: new Date(p.ends_at),
          picName: p.pic_name, method: p.method as (typeof activityMethods)[number],
          status: p.status as (typeof activityStatuses)[number],
        }, select: { id: true },
      });
      return row.id;
    }
    if (!id || v === null) return fail(409, 'VERSION_CONFLICT');
    if (op === 'update' && (p.starts_at || p.ends_at)) {
      const current = await tx.ctisActivity.findUnique({ where: { id }, select: { startsAt: true, endsAt: true } });
      if (!current || new Date(p.starts_at ?? current.startsAt) >= new Date(p.ends_at ?? current.endsAt)) {
        return fail(400, 'INVALID_FIELD');
      }
    }
    const changed = await tx.ctisActivity.updateMany({
      where: { id, version: v, archivedAt: op === 'restore' ? { not: null } : null },
      data: {
        ...(op === 'update' ? {
          ...(p.title ? { title: p.title } : {}),
          ...(p.activity_type ? { activityType: p.activity_type } : {}),
          ...(p.starts_at ? { startsAt: new Date(p.starts_at) } : {}),
          ...(p.ends_at ? { endsAt: new Date(p.ends_at) } : {}),
          ...(p.pic_name ? { picName: p.pic_name } : {}),
          ...(p.method ? { method: p.method } : {}),
          ...(p.status ? { status: p.status } : {}),
        } : { archivedAt: op === 'archive' ? new Date() : null }),
        version: { increment: 1 },
      },
    });
    if (changed.count !== 1) return fail(409, 'VERSION_CONFLICT');
    return id;
  }
  if (draft.resource === 'vm_asset') {
    if (op === 'create') {
      const row = await tx.vmAsset.create({
        data: { assetCode: p.asset_code, name: p.name, environment: p.environment ?? null }, select: { id: true },
      });
      return row.id;
    }
    if (!id || v === null) return fail(409, 'VERSION_CONFLICT');
    const changed = await tx.vmAsset.updateMany({
      where: { id, version: v, archivedAt: op === 'restore' ? { not: null } : null },
      data: {
        ...(op === 'update' ? {
          ...(p.asset_code ? { assetCode: p.asset_code } : {}),
          ...(p.name ? { name: p.name } : {}),
          ...(p.environment ? { environment: p.environment } : {}),
        } : { archivedAt: op === 'archive' ? new Date() : null }),
        version: { increment: 1 },
      },
    });
    if (changed.count !== 1) return fail(409, 'VERSION_CONFLICT');
    return id;
  }
  return fail(400, 'UNSUPPORTED_OPERATION');
}

export async function confirmGroupDraft(
  identity: GroupIdentity,
  draftId: string,
  assertion: { event_type: string; message_id: string; callback_data?: string },
) {
  requireGroupMutationApproval();
  if (!DRAFT_ID.test(draftId) || assertion.event_type !== 'callback_query') return fail(400, 'INVALID_CONFIRMATION');
  const match = /^ctisg:v1:(c|x):([a-z0-9]{20,40}):([A-Za-z0-9_-]{12})$/.exec(assertion.callback_data ?? '');
  if (!match || match[2] !== draftId || !MSG_ID.test(assertion.message_id)) return fail(403, 'INVALID_CONFIRMATION');
  const cancel = match[1] === 'x';
  const hash = HASH(match[3]);
  return prisma.$transaction(async (tx) => {
    const draft = await tx.groupMutationDraft.findFirst({
      where: {
        id: draftId, ...requiredActorFilter(identity), nonceHash: hash,
        status: 'PENDING', previewMessageId: assertion.message_id,
        expiresAt: { gt: new Date() },
      },
    });
    if (!draft) return fail(409, 'INVALID_CONFIRMATION');
    const changed = await tx.groupMutationDraft.updateMany({
      where: { id: draft.id, status: 'PENDING', previewMessageId: assertion.message_id },
      data: cancel ? { status: 'CANCELLED' } : { status: 'CONFIRMING' },
    });
    if (changed.count !== 1) return fail(409, 'INVALID_CONFIRMATION');
    const entityId = cancel ? null : await execute(tx, draft);
    if (!cancel) {
      await tx.groupMutationDraft.update({
        where: { id: draft.id }, data: { status: 'CONFIRMED', confirmedAt: new Date(), resultEntityId: entityId },
      });
    }
    await tx.auditLog.create({
      data: {
        source: 'hermes-group', integrationClientId: identity.client.id,
        integrationRequestId: identity.requestId,
        action: cancel ? 'hermes.group.draft.cancelled' : `hermes.group.${draft.resource}.${draft.operation}`,
        entityType: draft.resource, entityId: entityId ?? draft.id,
        details: {
          telegram_user_id: identity.actor.telegramUserId,
          telegram_chat_id: identity.actor.telegramChatId,
          draft_id: draft.id, operation: draft.operation,
          changed_fields: Object.keys((draft.payload ?? {}) as object).sort(),
          expected_version: draft.targetVersion,
        },
      },
    });
    return { status: cancel ? 'CANCELLED' : 'CONFIRMED', resource: draft.resource, operation: draft.operation, entity_id: entityId };
  }, { timeout: 10000 });
}
