import { prisma } from '@/lib/prisma';
import type { GroupIdentity } from './group-drafts';

/** Group operations have no CTIS user account. Never attribute them to a shared administrator. */
export async function auditGroupEvent(
  identity: GroupIdentity,
  action: string,
  entityType: string,
  entityId: string,
  outcome: 'succeeded' | 'denied' | 'failed',
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      source: 'hermes-group',
      integrationClientId: identity.client.id,
      integrationRequestId: identity.requestId,
      action,
      entityType,
      entityId,
      details: {
        outcome,
        telegram_user_id: identity.actor.telegramUserId,
        telegram_chat_id: identity.actor.telegramChatId,
      },
    },
  });
}
