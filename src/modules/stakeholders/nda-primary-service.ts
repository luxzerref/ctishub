import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertUserPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { StakeholderDomainMutationError } from "@/modules/stakeholders/domain-mutations";
import { primaryNdaEligibility } from "@/modules/stakeholders/nda-selection";
export const ndaPrimaryPermissions = ["stakeholder-nda:read", "stakeholder-nda:update", "documents:read", "administration:manage-master-data", "stakeholders:read", "activities:read"] as const;
const id = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
export type PrimaryNdaInput = { ndaId: string | null; expectedPrimaryId: string | null };
export function parsePrimaryNdaInput(value: unknown): PrimaryNdaInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new StakeholderDomainMutationError(400, "INVALID_BODY");
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== 3 || row.confirmed !== true ||
      (row.nda_id !== null && !id(row.nda_id)) || (row.expected_primary_id !== null && !id(row.expected_primary_id))) {
    throw new StakeholderDomainMutationError(400, "INVALID_BODY");
  }
  return { ndaId: row.nda_id as string | null, expectedPrimaryId: row.expected_primary_id as string | null };
}
export async function selectPrimaryNda(stakeholderId: string, input: PrimaryNdaInput, actorId: string) {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") throw new StakeholderDomainMutationError(403, "DOCUMENT_REGISTRY_DISABLED");
  try {
    return await prisma.$transaction(async tx => {
      for (const permission of ndaPrimaryPermissions) await assertUserPermission(tx, actorId, permission);
      const stakeholder = await tx.stakeholder.findFirst({ where: { id: stakeholderId, archivedAt: null }, select: { id: true } });
      if (!stakeholder) throw new StakeholderDomainMutationError(404, "NOT_FOUND");
      const current = await tx.stakeholderNda.findFirst({ where: { stakeholderId, selectionStatus: "primary" }, select: { id: true } });
      if ((current?.id ?? null) !== input.expectedPrimaryId) throw new StakeholderDomainMutationError(409, "NDA_PRIMARY_CHANGED");
      if ((current?.id ?? null) === input.ndaId) return { primary_id: input.ndaId, changed: false };
      if (input.ndaId) {
        const candidate = await tx.stakeholderNda.findFirst({
          where: { id: input.ndaId, stakeholderId, documentLink: { is: { document: { folderKey: "nda-pks", archivedAt: null, archivePendingAt: null } } } },
          select: { id: true, agreementStage: true, documentId: true, effectiveAt: true, expiresAt: true, validityType: true },
        });
        if (!candidate) throw new StakeholderDomainMutationError(404, "NDA_DOCUMENT_NOT_LINKED");
        if (primaryNdaEligibility(candidate)) throw new StakeholderDomainMutationError(409, "NDA_NOT_ELIGIBLE");
      }
      if (current) await tx.stakeholderNda.update({ where: { id: current.id }, data: { selectionStatus: "historical" } });
      if (input.ndaId) await tx.stakeholderNda.update({ where: { id: input.ndaId }, data: { selectionStatus: "primary" } });
      await tx.auditLog.create({ data: {
        actorId, action: "stakeholder.nda.primary_selected", entityType: "stakeholder", entityId: stakeholderId,
        details: { previous_nda_id: current?.id ?? null, primary_nda_id: input.ndaId },
      } });
      await tx.stakeholderActivity.create({ data: { stakeholderId, category: "nda", description: input.ndaId ? "NDA utama dipilih." : "Pemilihan NDA utama dilepas." } });
      return { primary_id: input.ndaId, changed: true };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof UserPermissionDeniedError) throw new StakeholderDomainMutationError(403, "FORBIDDEN");
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) throw new StakeholderDomainMutationError(409, "NDA_PRIMARY_CHANGED");
    throw error;
  }
}
