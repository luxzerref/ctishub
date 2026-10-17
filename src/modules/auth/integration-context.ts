import type { Prisma } from "@prisma/client";

import { assertUserPermission } from "@/modules/auth/authorization";

export type IntegrationMutationContext = {
  requiredPermission: string;
  clientId: string;
  identityLinkId: string;
  requestId: string;
  expectedVersion?: number;
};

export class IntegrationActorDeniedError extends Error {
  constructor() {
    super("Integration actor is no longer authorized.");
    this.name = "IntegrationActorDeniedError";
  }
}

export async function assertIntegrationActor(
  transaction: Prisma.TransactionClient,
  userId: string,
  context: IntegrationMutationContext,
): Promise<void> {
  const link = await transaction.telegramIdentityLink.findFirst({
    where: {
      id: context.identityLinkId,
      clientId: context.clientId,
      userId,
      revokedAt: null,
      client: { isActive: true, scopes: { has: context.requiredPermission } },
    },
    select: { id: true },
  });
  if (!link) throw new IntegrationActorDeniedError();
  await assertUserPermission(transaction, userId, context.requiredPermission);
}

export function integrationAuditMetadata(context?: IntegrationMutationContext) {
  return context
    ? {
        source: "hermes",
        integrationClientId: context.clientId,
        integrationRequestId: context.requestId,
      }
    : {};
}
