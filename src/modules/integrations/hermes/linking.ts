import { randomBytes, randomUUID } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { assertUserPermission } from "@/modules/auth/authorization";
import { HermesGatewayError, sha256, type HermesClientAssertion } from "@/modules/integrations/hermes/gateway";

const linkPermission = "integrations:hermes:link";
const challengeLifetimeMs = 10 * 60 * 1000;

function configuredClientId(): string {
  const clientId = process.env.HERMES_CLIENT_ID;
  if (!clientId) throw new HermesGatewayError(503, "INTEGRATION_NOT_CONFIGURED");
  return clientId;
}

export async function createLinkChallenge(userId: string) {
  const client = await prisma.integrationClient.findFirst({
    where: { clientId: configuredClientId(), isActive: true, scopes: { has: linkPermission } },
    select: { id: true },
  });
  if (!client) throw new HermesGatewayError(503, "INTEGRATION_NOT_CONFIGURED");

  const challenge = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + challengeLifetimeMs);
  const requestId = randomUUID();
  const result = await prisma.$transaction(async (transaction) => {
    await transaction.integrationLinkChallenge.updateMany({
      where: { userId, clientId: client.id, status: "PENDING" },
      data: { status: "EXPIRED", consumedAt: now },
    });
    const created = await transaction.integrationLinkChallenge.create({
      data: {
        clientId: client.id,
        userId,
        challengeHash: sha256(challenge),
        expiresAt,
      },
      select: { id: true, expiresAt: true },
    });
    await transaction.auditLog.create({
      data: {
        actorId: userId,
        integrationClientId: client.id,
        integrationRequestId: requestId,
        source: "hermes",
        action: "hermes.account_link.challenge_created",
        entityType: "integration_link_challenge",
        entityId: created.id,
        details: { outcome: "succeeded" },
      },
    });
    return created;
  });
  return {
    challenge_id: result.id,
    expires_at: result.expiresAt.toISOString(),
    challenge,
    request_id: requestId,
  };
}

export async function completeLinkChallenge(
  authenticated: HermesClientAssertion,
): Promise<{ challenge_id: string }> {
  const { assertion, client, requestId } = authenticated;
  if (
    assertion.event_type !== "message" ||
    !assertion.challenge ||
    !client.scopes.includes(linkPermission)
  ) {
    throw new HermesGatewayError(400, "INVALID_ASSERTION");
  }
  const now = new Date();
  const challengeHash = sha256(assertion.challenge);

  try {
    return await prisma.$transaction(async (transaction) => {
      const challenge = await transaction.integrationLinkChallenge.findFirst({
        where: {
          clientId: client.id,
          challengeHash,
          status: "PENDING",
          expiresAt: { gt: now },
        },
        select: { id: true, userId: true },
      });
      if (!challenge) throw new HermesGatewayError(404, "NOT_FOUND");
      await assertUserPermission(transaction, challenge.userId, linkPermission);

      const existingLink = await transaction.telegramIdentityLink.findFirst({
        where: {
          clientId: client.id,
          telegramUserId: assertion.telegram_user_id,
          revokedAt: null,
        },
        select: { id: true },
      });
      if (existingLink) throw new HermesGatewayError(409, "CONFLICT");

      const claimed = await transaction.integrationLinkChallenge.updateMany({
        where: { id: challenge.id, status: "PENDING", expiresAt: { gt: now } },
        data: {
          status: "ASSERTED",
          telegramUserId: assertion.telegram_user_id,
          telegramChatId: assertion.chat_id,
          assertedAt: now,
        },
      });
      if (claimed.count !== 1) throw new HermesGatewayError(409, "CONFLICT");

      await transaction.auditLog.create({
        data: {
          actorId: challenge.userId,
          integrationClientId: client.id,
          integrationRequestId: requestId,
          source: "hermes",
          action: "hermes.account_link.asserted",
          entityType: "integration_link_challenge",
          entityId: challenge.id,
          details: { outcome: "succeeded" },
        },
      });
      return { challenge_id: challenge.id };
    });
  } catch (error) {
    if (error instanceof HermesGatewayError) throw error;
    throw error;
  }
}

export async function approveLinkChallenge(challengeId: string, userId: string) {
  const requestId = randomUUID();
  const now = new Date();
  return prisma.$transaction(async (transaction) => {
    await assertUserPermission(transaction, userId, linkPermission);
    const challenge = await transaction.integrationLinkChallenge.findFirst({
      where: {
        id: challengeId,
        userId,
        status: "ASSERTED",
        expiresAt: { gt: now },
        client: { isActive: true, scopes: { has: linkPermission } },
      },
      select: { id: true, clientId: true, telegramUserId: true, telegramChatId: true },
    });
    if (!challenge?.telegramUserId || !challenge.telegramChatId) {
      throw new HermesGatewayError(404, "NOT_FOUND");
    }
    const exists = await transaction.telegramIdentityLink.findFirst({
      where: { clientId: challenge.clientId, telegramUserId: challenge.telegramUserId, revokedAt: null },
      select: { id: true },
    });
    if (exists) throw new HermesGatewayError(409, "CONFLICT");

    const link = await transaction.telegramIdentityLink.create({
      data: {
        clientId: challenge.clientId,
        userId,
        telegramUserId: challenge.telegramUserId,
      },
      select: { id: true, linkedAt: true },
    });
    const approved = await transaction.integrationLinkChallenge.updateMany({
      where: { id: challenge.id, userId, status: "ASSERTED", expiresAt: { gt: now } },
      data: { status: "APPROVED", approvedAt: now, consumedAt: now },
    });
    if (approved.count !== 1) throw new HermesGatewayError(409, "CONFLICT");
    await transaction.auditLog.create({
      data: {
        actorId: userId,
        integrationClientId: challenge.clientId,
        integrationRequestId: requestId,
        source: "hermes",
        action: "hermes.account_link.approved",
        entityType: "telegram_identity_link",
        entityId: link.id,
        details: { outcome: "succeeded" },
      },
    });
    return { link_id: link.id, linked_at: link.linkedAt.toISOString() };
  });
}

export async function revokeTelegramLink(linkId: string, userId: string) {
  const requestId = randomUUID();
  const now = new Date();
  return prisma.$transaction(async (transaction) => {
    await assertUserPermission(transaction, userId, linkPermission);
    const link = await transaction.telegramIdentityLink.findFirst({
      where: { id: linkId, userId, revokedAt: null },
      select: { id: true, clientId: true },
    });
    if (!link) throw new HermesGatewayError(404, "NOT_FOUND");
    const changed = await transaction.telegramIdentityLink.updateMany({
      where: { id: link.id, userId, revokedAt: null },
      data: { revokedAt: now },
    });
    if (changed.count !== 1) throw new HermesGatewayError(409, "CONFLICT");
    await transaction.auditLog.create({
      data: {
        actorId: userId,
        integrationClientId: link.clientId,
        integrationRequestId: requestId,
        source: "hermes",
        action: "hermes.account_link.revoked",
        entityType: "telegram_identity_link",
        entityId: link.id,
        details: { outcome: "succeeded" },
      },
    });
    return { link_id: link.id, revoked_at: now.toISOString() };
  });
}

export async function getHermesAccountLinkOverview(userId: string) {
  const client = await prisma.integrationClient.findFirst({
    where: { clientId: configuredClientId() },
    select: { id: true, isActive: true, scopes: true },
  });
  if (!client) {
    return { integration_available: false, linked_accounts: [], pending_approvals: [] };
  }

  const now = new Date();
  const [links, challenges] = await Promise.all([
    prisma.telegramIdentityLink.findMany({
      where: { clientId: client.id, userId, revokedAt: null },
      orderBy: { linkedAt: "desc" },
      select: { id: true, linkedAt: true },
    }),
    prisma.integrationLinkChallenge.findMany({
      where: {
        clientId: client.id,
        userId,
        status: "ASSERTED",
        expiresAt: { gt: now },
      },
      orderBy: { assertedAt: "desc" },
      select: { id: true, expiresAt: true, assertedAt: true },
    }),
  ]);

  return {
    integration_available: client.isActive && client.scopes.includes(linkPermission),
    linked_accounts: links.map((link) => ({
      link_id: link.id,
      linked_at: link.linkedAt.toISOString(),
    })),
    pending_approvals: challenges.map((challenge) => ({
      challenge_id: challenge.id,
      expires_at: challenge.expiresAt.toISOString(),
      asserted_at: challenge.assertedAt?.toISOString() ?? null,
    })),
  };
}

export async function getTelegramLinkStatus(authenticated: HermesClientAssertion) {
  if (!authenticated.client.scopes.includes(linkPermission)) {
    throw new HermesGatewayError(403, "FORBIDDEN");
  }
  const link = await prisma.telegramIdentityLink.findFirst({
    where: {
      clientId: authenticated.client.id,
      telegramUserId: authenticated.assertion.telegram_user_id,
      revokedAt: null,
      user: { isActive: true },
    },
    select: { id: true },
  });
  return { linked: Boolean(link) };
}
