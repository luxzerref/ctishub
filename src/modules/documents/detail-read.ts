import { prisma } from "@/lib/prisma";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import type { DocumentFile } from "@/modules/documents/catalog";
import { providerIdentityChanged, registryInclude, summarizeRegistry } from "@/modules/documents/registry";
import type { DocumentManagedFile, DocumentRegistryStatus } from "@/modules/documents/registry-types";

/**
 * Single-file profile lookup. PostgreSQL ONLY, with no PROPFIND, HEAD or GET.
 * A registered document is returned even if the inventory has not yet synced
 * or Nextcloud is currently unavailable. This must never be used to assert
 * the current physical availability of a file.
 */
export async function getDocumentDetailFromDatabase(
  folderKey: string,
  fileName: string,
  options: { includeMetadata: boolean; useIndex: boolean },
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
          versions: { orderBy: { versionNumber: "desc" }, take: 1 },
        },
      })
      : Promise.resolve(null),
    options.useIndex
      ? prisma.nextcloudFileIndex.findUnique({
        where: { folderKey_fileName: { folderKey, fileName } },
      })
      : Promise.resolve(null),
  ]);
  if (document?.archivedAt) return null;
  if (!document && (!cached || cached.kind !== "file")) return null;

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
    registry: document ? summarizeRegistry(document) : null,
  };
}
