import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertUserPermission } from "@/modules/auth/authorization";
import { saveDocumentRegistration } from "@/modules/documents/registry";
import { parseRegistryInput, RegistryError } from "@/modules/documents/registry-validation";
import { createStakeholderNda, parseNdaInput, StakeholderDomainMutationError, updateStakeholderNda } from "@/modules/stakeholders/domain-mutations";

export const unifiedNdaReadPermissions = ["documents:read", "administration:manage-master-data", "stakeholders:read", "activities:read", "stakeholder-nda:read"] as const;
type AgreementEdit = {
  stakeholderId: string;
  ndaId: string | null;
  expectedUpdatedAt: string | null;
  metadata: ReturnType<typeof parseNdaInput>;
};
export type UnifiedNdaInput = {
  registry: ReturnType<typeof parseRegistryInput>;
  writeRegistry: boolean;
  agreement: AgreementEdit | null;
};
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const isId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
function invalid(): never { throw new RegistryError(400, "INVALID_INPUT"); }
function conflict(code = "NDA_RELATION_CHANGED"): never { throw new StakeholderDomainMutationError(409, code); }

export function parseUnifiedNdaInput(value: unknown): UnifiedNdaInput {
  if (!isRecord(value) || Object.keys(value).length !== 3 ||
      !Object.keys(value).every(key => ["registry", "write_registry", "agreement"].includes(key)) ||
      typeof value.write_registry !== "boolean") invalid();
  const registry = parseRegistryInput(value.registry);
  if (registry.folderKey !== "nda-pks") invalid();
  const writeRegistry = value.write_registry;
  if (!writeRegistry && (!registry.expectedDocumentId || registry.expectedRevision === null || value.agreement === null)) invalid();
  if (value.agreement === null) return { registry, writeRegistry, agreement: null };
  const raw = value.agreement;
  if (!isRecord(raw) || Object.keys(raw).length !== 4 ||
      !Object.keys(raw).every(key => ["stakeholder_id", "nda_id", "expected_updated_at", "metadata"].includes(key)) ||
      !isId(raw.stakeholder_id) || !registry.stakeholderIds.includes(raw.stakeholder_id) ||
      (raw.nda_id !== null && !isId(raw.nda_id)) || !isRecord(raw.metadata) || "document_id" in raw.metadata) invalid();
  const stamp = raw.expected_updated_at;
  if (raw.nda_id === null ? stamp !== null : typeof stamp !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(stamp) || !Number.isFinite(Date.parse(stamp))) invalid();
  const metadata = parseNdaInput(raw.metadata, raw.nda_id !== null);
  return { registry, writeRegistry, agreement: {
    stakeholderId: raw.stakeholder_id, ndaId: raw.nda_id as string | null,
    expectedUpdatedAt: stamp as string | null, metadata,
  } };
}

/** All edits for the chosen stakeholder share the registration transaction.
 * The legacy per-stakeholder APIs remain supported; updatedAt protects against
 * stale edits through those APIs as well as this editor.
 */
export async function saveUnifiedNdaMetadata(input: UnifiedNdaInput, actorId: string) {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") throw new StakeholderDomainMutationError(403, "DOCUMENT_REGISTRY_DISABLED");
  const grants = [...unifiedNdaReadPermissions,
    ...(input.writeRegistry ? ["stakeholder-nda:create"] : []),
    ...(input.agreement ? [input.agreement.ndaId ? "stakeholder-nda:update" : "stakeholder-nda:create"] : [])];
  const saveAgreement = async (tx: Prisma.TransactionClient, documentId: string) => {
    for (const permission of new Set(grants)) await assertUserPermission(tx, actorId, permission);
    const edit = input.agreement;
    if (!edit) return;
    // Never reassign a record from a different file or stakeholder, including
    // historical NDA records. A legacy unbound record can be linked once.
    const bound = await tx.stakeholderNda.findUnique({
      where: { documentId_stakeholderId: { documentId, stakeholderId: edit.stakeholderId } }, select: { id: true },
    });
    if (bound && bound.id !== edit.ndaId) conflict("DUPLICATE_NDA_NUMBER_OR_DOCUMENT");
    const metadata = { ...edit.metadata, documentId };
    if (!edit.ndaId) {
      await createStakeholderNda(edit.stakeholderId, metadata, actorId, tx);
      return;
    }
    const old = await tx.stakeholderNda.findFirst({
      where: { id: edit.ndaId, stakeholderId: edit.stakeholderId, OR: [{ documentId }, { documentId: null }] },
      select: { id: true, updatedAt: true },
    });
    if (!old || old.updatedAt.toISOString() !== edit.expectedUpdatedAt) conflict();
    if (!await updateStakeholderNda(edit.stakeholderId, edit.ndaId, metadata, actorId, tx)) conflict();
  };
  if (input.writeRegistry) {
    return saveDocumentRegistration(input.registry, actorId, (tx, result) => saveAgreement(tx, result.id));
  }
  // Keep existing NDA-only edit permission usable without allowing archive
  // fields, stakeholder links, or activity links to be rewritten.
  return prisma.$transaction(async tx => {
    const doc = await tx.document.findUnique({ where: { id: input.registry.expectedDocumentId }, select: {
      id: true, revision: true, folderKey: true, fileName: true, archivedAt: true, archivePendingAt: true,
    } });
    if (!doc || doc.folderKey !== "nda-pks" || doc.fileName !== input.registry.fileName ||
        doc.revision !== input.registry.expectedRevision || doc.archivedAt || doc.archivePendingAt) conflict();
    if (!input.agreement) invalid();
    const link = await tx.documentStakeholder.findFirst({ where: {
      documentId: doc.id, stakeholderId: input.agreement.stakeholderId, stakeholder: { archivedAt: null },
    }, select: { documentId: true } });
    if (!link) conflict("NDA_DOCUMENT_NOT_LINKED");
    await saveAgreement(tx, doc.id);
    return { id: doc.id, revision: doc.revision, created: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
