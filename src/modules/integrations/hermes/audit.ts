import { prisma } from "@/lib/prisma";

export async function recordHermesAudit(input: {
  clientId?: string;
  actorId?: string;
  requestId: string;
  action: string;
  entityType: string;
  entityId: string;
  outcome: "succeeded" | "denied" | "failed";
  reasonCode?: string;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      source: "hermes",
      integrationClientId: input.clientId,
      integrationRequestId: input.requestId,
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      details: {
        outcome: input.outcome,
        ...(input.reasonCode ? { reason_code: input.reasonCode } : {}),
      },
    },
  });
}
