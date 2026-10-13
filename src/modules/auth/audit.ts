import { prisma } from "@/lib/prisma";

export async function writeAuthenticationAudit(
  action: string,
  entityId: string,
  actorId: string | null,
  reasonCode?: string,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      actorId,
      entityType: "authentication",
      entityId,
      details: reasonCode ? { reason_code: reasonCode } : undefined,
    },
  });
}
