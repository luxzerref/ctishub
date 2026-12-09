import { prisma } from "@/lib/prisma";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import type { DocumentFile } from "@/modules/documents/catalog";
import { providerIdentityChanged, registryInclude, summarizeRegistry } from "@/modules/documents/registry";
import type { DocumentManagedFile, DocumentRegistryStatus } from "@/modules/documents/registry-types";
import { indexProvesMissing } from "@/modules/documents/identity-policy";
import { resolveNdaValidity } from "@/modules/stakeholders/nda-reminders";
import { normalizeNdaStage, normalizeNdaSelection } from "@/modules/stakeholders/nda-selection";

/**
 * Single-file profile lookup. PostgreSQL ONLY, with no PROPFIND, HEAD or GET.
 * A registered document is returned even if the inventory has not yet synced
 * or Nextcloud is currently unavailable. This must never be used to assert
 * the current physical availability of a file.
 */
export async function getDocumentDetailFromDatabase(
  folderKey: string,
  fileName: string,
  options: { includeMetadata: boolean; useIndex: boolean; expectedDocumentId?: string },
): Promise<DocumentManagedFile | null> {
  if (!resolveDocumentFolder(folderKey) || !fileName || fileName.length > 240 ||
    fileName.includes("/") || fileName.includes("\\") ||
    /[\u0000-\u001f\u007f]/u.test(fileName)) return null;

  const [document, cached] = await Promise.all([
    options.includeMetadata
      ? prisma.document.findUnique({
        where: { folderKey_fileName: { folderKey, fileName } },
        include: {
          ...registryInclude,
          versions: { orderBy: { versionNumber: "desc" }, take: 20 },
        },
      })
      : Promise.resolve(null),
    options.useIndex
      ? prisma.nextcloudFileIndex.findUnique({
        where: { folderKey_fileName: { folderKey, fileName } },
      })
      : Promise.resolve(null),
  ]);
  if (document?.archivedAt || (options.expectedDocumentId && document?.id !== options.expectedDocumentId)) return null;
  if (!document && (!cached || cached.kind !== "file")) return null;

  // NDA-specific metadata is projected only on an authorized NDA document profile.
  const agreements = document && folderKey === "nda-pks" ? await prisma.stakeholderNda.findMany({
    where: { documentId: document.id }, orderBy: { stakeholderId: "asc" },
    select: { id: true, stakeholderId: true, ndaNumber: true, bssnNumber: true, stakeholderNumber: true,
      bssnSignerName: true, bssnSignerTitle: true, stakeholderSignerName: true, stakeholderSignerTitle: true,
      signedAt: true, effectiveAt: true, expiresAt: true, validityType: true, classification: true, notes: true, agreementStage: true, selectionStatus: true },
  }) : null;
  const version = document?.versions[0];
  const size = cached?.sizeBytes ?? version?.sizeBytes ?? null;
  const safeSize = size !== null && size >= 0n &&
    size <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(size) : null;
  const file: DocumentFile = {
    kind: "file", name: fileName, size: safeSize,
    modifiedAt: cached?.modifiedAt?.toISOString() ?? null,
    mimeType: cached?.mimeType ?? version?.mimeType ?? null,
    fileId: cached?.providerFileId ?? null,
    etag: cached?.providerEtag ?? null,
  };
  let registry_status: DocumentRegistryStatus;
  if (!document) {
    registry_status = "unregistered";
  } else if (document.archivePendingAt) {
    registry_status = "archiving";
  } else if (!cached && options.useIndex && indexProvesMissing(await prisma.nextcloudFolderSync.findUnique({ where: { folderKey } }), document.updatedAt)) {
    registry_status = "missing";
  } else if (providerIdentityChanged(file, document)) {
    registry_status = "changed";
  } else if (!cached || !document.providerFileId || !document.providerEtag ||
    !cached.providerFileId || !cached.providerEtag) {
    // A new upload may be linked to a stakeholder before Nextcloud's
    // authoritative ID + ETag have been indexed. Never call that verified.
    registry_status = "unverified";
  } else {
    registry_status = document.stakeholders.length || document.activities.length
      ? "linked" : "unlinked";
  }

  return {
    ...file,
    registry_status,
    registry: document ? {
      ...summarizeRegistry(document),
      ...(agreements ? { nda_agreements: agreements.map(nda => {
        const validity = resolveNdaValidity(nda);
        return { id: nda.id, stakeholder_id: nda.stakeholderId, nda_number: nda.ndaNumber,
          bssn_number: nda.bssnNumber, stakeholder_number: nda.stakeholderNumber,
          bssn_signer_name: nda.bssnSignerName, bssn_signer_title: nda.bssnSignerTitle,
          stakeholder_signer_name: nda.stakeholderSignerName, stakeholder_signer_title: nda.stakeholderSignerTitle,
          signed_at: nda.signedAt?.toISOString() ?? null, effective_at: nda.effectiveAt?.toISOString() ?? null,
          expires_at: nda.expiresAt?.toISOString() ?? null, validity_type: validity.type,
          validity_status: validity.status, validity_days: validity.days, classification: nda.classification, notes: nda.notes ?? null,
          agreement_stage: normalizeNdaStage(nda.agreementStage), selection_status: normalizeNdaSelection(nda.selectionStatus) };
      }) } : {}),
      version_history: document.versions.map(item => ({
        version_number: item.versionNumber, file_id: item.providerFileId ?? null,
        observed_at: item.observedAt?.toISOString() ?? null,
        size: item.sizeBytes !== null && item.sizeBytes >= 0n && item.sizeBytes <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(item.sizeBytes) : null,
      })),
    } : null,
  };
}
