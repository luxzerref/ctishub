import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { resolveFileActionTarget, readRemoteDocumentProperties } from "@/modules/documents/nextcloud-file-actions";

export type DocumentVerifyErrorCode =
  "NOT_REGISTERED" | "IDENTITY_UNAVAILABLE" | "IDENTITY_CHANGED" | "REVISION_CONFLICT";

export class DocumentVerifyError extends Error {
  constructor(readonly code: DocumentVerifyErrorCode) {
    super(code);
    this.name = "DocumentVerifyError";
  }
}

export type DocumentVerifyTarget = {
  folderKey: string;
  fileName: string;
  documentId: string;
  expectedRevision: number;
};

/**
 * One-file verification, not full-folder synchronization. The historical
 * provider file ID AND ETag must match; filename similarity and readable PDF
 * bytes alone are never accepted as evidence of document identity.
 *
 * Only nextcloud_file_index and audit_log are written. The document title,
 * reference, version, linked stakeholders and activities remain unchanged.
 */
export async function verifyRegisteredDocumentFile(
  target: DocumentVerifyTarget,
  actorId: string,
  stat: typeof readRemoteDocumentProperties = readRemoteDocumentProperties,
): Promise<{ verified: true; verified_at: string }> {
  resolveFileActionTarget(target.folderKey, target.fileName);
  const key = { folderKey: target.folderKey, fileName: target.fileName };
  const original = await prisma.document.findUnique({
    where: { folderKey_fileName: key },
    select: {
      id: true, revision: true, providerFileId: true, providerEtag: true,
      archivedAt: true, archivePendingAt: true,
    },
  });
  if (!original || original.id !== target.documentId || original.archivedAt ||
      original.archivePendingAt) {
    throw new DocumentVerifyError("NOT_REGISTERED");
  }
  if (original.revision !== target.expectedRevision) {
    throw new DocumentVerifyError("REVISION_CONFLICT");
  }
  if (!original.providerFileId || !original.providerEtag) {
    throw new DocumentVerifyError("IDENTITY_UNAVAILABLE");
  }

  // Depth:0 WebDAV PROPFIND on this exact file; no parent-folder listing.
  const remote = await stat(target.folderKey, target.fileName);
  if (!remote.fileId || !remote.etag ||
      remote.fileId !== original.providerFileId ||
      remote.etag !== original.providerEtag) {
    throw new DocumentVerifyError("IDENTITY_CHANGED");
  }

  const verifiedAt = new Date();
  await prisma.$transaction(async tx => {
    // Revalidate the record in this transaction. A concurrent metadata edit,
    // rename or archive must not be confirmed from stale state.
    const current = await tx.document.findUnique({
      where: { folderKey_fileName: key },
      select: {
        id: true, revision: true, providerFileId: true, providerEtag: true,
        archivedAt: true, archivePendingAt: true,
      },
    });
    if (!current || current.id !== original.id ||
        current.revision !== original.revision ||
        current.archivedAt || current.archivePendingAt ||
        current.providerFileId !== remote.fileId ||
        current.providerEtag !== remote.etag) {
      throw new DocumentVerifyError("REVISION_CONFLICT");
    }
    await tx.nextcloudFileIndex.upsert({
      where: { folderKey_fileName: key },
      create: {
        ...key, kind: "file", providerFileId: remote.fileId,
        providerEtag: remote.etag,
        sizeBytes: remote.size !== null ? BigInt(remote.size) : null,
        mimeType: remote.mimeType,
        modifiedAt: remote.modifiedAt ? new Date(remote.modifiedAt) : null,
        lastSeenAt: verifiedAt,
      },
      update: {
        kind: "file", providerFileId: remote.fileId,
        providerEtag: remote.etag,
        sizeBytes: remote.size !== null ? BigInt(remote.size) : null,
        mimeType: remote.mimeType,
        modifiedAt: remote.modifiedAt ? new Date(remote.modifiedAt) : null,
        lastSeenAt: verifiedAt,
      },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "document.index.single_file_verified",
        entityType: "document",
        entityId: original.id,
        details: {
          folder_key: target.folderKey,
          file_name: target.fileName,
          method: "dav_propfind_depth_0",
          document_revision: original.revision,
          provider_file_id: remote.fileId,
          verified_at: verifiedAt.toISOString(),
        },
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return { verified: true, verified_at: verifiedAt.toISOString() };
}
